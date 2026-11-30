import "server-only";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

/*
 * Guards every LIVE provider call (Round 2). Before a request is sent, its estimated cost
 * is reserved against a hard credit limit (NAMMAVAZHI_LIVE_CREDIT_LIMIT, default 20, i.e.
 * the owner-approved verification budget). If the reservation does not fit, the request is
 * refused and nothing is sent. Spend is kept in a small local ledger file (gitignored) so a
 * server restart does not reset it. Estimates use Sarvam's published prices; the provider
 * bills the actual usage, which the owner can check in the Sarvam dashboard.
 *
 * Per-client request quotas (a sliding window per client address) stop one page or script
 * from draining the budget in a burst.
 */

/** Sarvam's published prices in INR; 1 credit = ₹1 (https://sarvam.ai/api-pricing). */
export const SARVAM_RATES = {
  /** Speech-to-text: ₹30 per hour of audio, billed per second. */
  sttPerSecond: 30 / 3600,
  /** Text-to-speech (Bulbul v3): ₹30 per 10,000 characters. */
  ttsPerCharacter: 30 / 10_000,
} as const;

export interface BudgetStatus {
  readonly limitCredits: number;
  readonly usedCredits: number;
  readonly remainingCredits: number;
  readonly calls: number;
}

interface LedgerFile {
  readonly usedCredits: number;
  readonly calls: number;
}

const LEDGER_DIR = ".nammavazhi-usage";
const LEDGER_FILE = "ledger.json";

export class LiveBudget {
  #used = 0;
  #calls = 0;
  readonly #limit: number;
  readonly #file: string | null;

  constructor(limitCredits: number, ledgerPath: string | null) {
    this.#limit = limitCredits;
    this.#file = ledgerPath;
    if (ledgerPath) {
      try {
        const saved = JSON.parse(readFileSync(ledgerPath, "utf8")) as Partial<LedgerFile>;
        if (typeof saved.usedCredits === "number" && saved.usedCredits >= 0) this.#used = saved.usedCredits;
        if (typeof saved.calls === "number" && saved.calls >= 0) this.#calls = saved.calls;
      } catch {
        // No ledger yet (or unreadable): start from zero.
      }
    }
  }

  status(): BudgetStatus {
    return {
      limitCredits: this.#limit,
      usedCredits: round(this.#used),
      remainingCredits: round(Math.max(0, this.#limit - this.#used)),
      calls: this.#calls,
    };
  }

  /** Reserves `credits` if they fit in the remaining budget. Returns false (nothing reserved) otherwise. */
  reserve(credits: number): boolean {
    if (!(credits >= 0) || this.#used + credits > this.#limit) return false;
    this.#used += credits;
    this.#calls += 1;
    this.#save();
    return true;
  }

  /** Returns a reservation when the provider was never reached (e.g. a network error before sending). */
  release(credits: number): void {
    this.#used = Math.max(0, this.#used - credits);
    this.#calls = Math.max(0, this.#calls - 1);
    this.#save();
  }

  #save(): void {
    if (!this.#file) return;
    try {
      mkdirSync(path.dirname(this.#file), { recursive: true });
      writeFileSync(this.#file, JSON.stringify({ usedCredits: this.#used, calls: this.#calls } satisfies LedgerFile));
    } catch {
      // Read-only file system (e.g. a locked-down container): the in-memory limit still applies.
    }
  }
}

const round = (value: number) => Math.round(value * 1000) / 1000;

/** Sliding-window request counter per client key. */
export class RequestQuota {
  readonly #hits = new Map<string, number[]>();

  constructor(
    readonly maxRequests: number,
    readonly windowMs: number,
  ) {}

  /** Records a request; false when the client has used its quota for the window. */
  take(key: string, now = Date.now()): boolean {
    const recent = (this.#hits.get(key) ?? []).filter((at) => now - at < this.windowMs);
    if (recent.length >= this.maxRequests) {
      this.#hits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.#hits.set(key, recent);
    if (this.#hits.size > 1_000) {
      // Bound memory by dropping expired entries only (never resetting active counters).
      for (const [other, times] of this.#hits) {
        if (times.every((at) => now - at >= this.windowMs)) this.#hits.delete(other);
      }
    }
    return true;
  }
}

/**
 * The quota key. Headers such as X-Forwarded-For are chosen by the caller and could be
 * rotated to dodge a per-client quota, so this local, single-user build uses ONE shared
 * quota for the whole server. A deployment behind a trusted proxy would key by the
 * proxy-verified client address instead.
 */
export function clientKey(request: Request): string {
  void request; // kept in the signature for a future trusted-proxy implementation
  return "app";
}

let shared: { budget: LiveBudget; stt: RequestQuota; tts: RequestQuota; reasoning: RequestQuota } | null = null;

/** Process-wide guards (one ledger per server). */
export function liveGuards(limitCredits: number) {
  shared ??= {
    budget: new LiveBudget(limitCredits, path.join(process.cwd(), LEDGER_DIR, LEDGER_FILE)),
    // Generous for one person rehearsing; small enough to stop a runaway loop.
    stt: new RequestQuota(20, 10 * 60_000),
    tts: new RequestQuota(40, 10 * 60_000),
    reasoning: new RequestQuota(30, 10 * 60_000),
  };
  return shared;
}
