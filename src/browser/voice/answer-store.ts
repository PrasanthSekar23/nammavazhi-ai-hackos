import { z } from "zod";
import { LOCALES } from "@/core/i18n/locales";
import type { ConfirmedAnswer } from "@/core/voice/machine";
import type { AnswerStore } from "./controller";

/*
 * Confirmed answers are kept in sessionStorage, on this device only, so they survive a
 * language switch or moving between screens. The browser deletes them when the tab is
 * closed, and "Clear this session" deletes them at once. Audio is never stored.
 */

export const ANSWER_STORE_PREFIX = "nammavazhi.voiceLab.answers.";
const MAX_ANSWERS = 50;

const storedAnswersSchema = z
  .array(
    z
      .object({
        id: z.string().min(1).max(80),
        text: z.string().min(1).max(2_500),
        language: z.enum(LOCALES),
        origin: z.enum(["voice", "typed"]),
        simulated: z.boolean(),
        edited: z.boolean(),
        confirmedAt: z.number().int().nonnegative(),
      })
      .strict(),
  )
  .max(MAX_ANSWERS);

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null; // storage disabled by the browser
  }
}

export class SessionAnswerStore implements AnswerStore {
  constructor(private readonly key: string) {}

  load(): ConfirmedAnswer[] {
    try {
      const raw = storage()?.getItem(ANSWER_STORE_PREFIX + this.key);
      if (!raw) return [];
      const parsed = storedAnswersSchema.safeParse(JSON.parse(raw));
      return parsed.success ? parsed.data : [];
    } catch {
      return [];
    }
  }

  save(answers: readonly ConfirmedAnswer[]): void {
    try {
      storage()?.setItem(ANSWER_STORE_PREFIX + this.key, JSON.stringify(answers.slice(-MAX_ANSWERS)));
    } catch {
      // Storage full or disabled: answers stay in memory for this page.
    }
  }

  clear(): void {
    try {
      storage()?.removeItem(ANSWER_STORE_PREFIX + this.key);
    } catch {
      // Nothing to clear.
    }
  }
}

/** Deletes every saved answer on this device. Returns how many answers were deleted. */
export function clearAllSavedAnswers(): number {
  const store = storage();
  if (!store) return 0;
  let removed = 0;
  for (const key of Object.keys(store)) {
    if (!key.startsWith(ANSWER_STORE_PREFIX)) continue;
    removed += new SessionAnswerStore(key.slice(ANSWER_STORE_PREFIX.length)).load().length;
    store.removeItem(key);
  }
  return removed;
}

// ---- One-shot "start speaking" intent from the welcome screen ----

const INTENT_KEY = "nammavazhi.voiceLab.startIntent";
const INTENT_MAX_AGE_MS = 15_000;

/** Records that the user just pressed "Start speaking" (an explicit action) for the screen at `href`. */
export function recordStartIntent(href: string): void {
  try {
    const path = new URL(href, window.location.href).pathname;
    storage()?.setItem(INTENT_KEY, JSON.stringify({ at: Date.now(), path }));
  } catch {
    // Without storage the user simply taps the microphone on the next screen.
  }
}

/**
 * True once, shortly after "Start speaking" was pressed for this screen, and only while
 * the page is visible. Reloading, sharing the link, a duplicated tab opened later or a
 * page loaded in the background never starts the microphone by itself.
 */
export function consumeStartIntent(): boolean {
  const store = storage();
  if (!store) return false;
  try {
    const raw = store.getItem(INTENT_KEY);
    store.removeItem(INTENT_KEY);
    if (!raw || document.visibilityState !== "visible") return false;
    const intent: unknown = JSON.parse(raw);
    if (typeof intent !== "object" || intent === null) return false;
    const { at, path } = intent as { at?: unknown; path?: unknown };
    const age = Date.now() - Number(at);
    return (
      typeof at === "number" &&
      Number.isFinite(at) &&
      age >= 0 &&
      age < INTENT_MAX_AGE_MS &&
      path === window.location.pathname
    );
  } catch {
    return false;
  }
}
