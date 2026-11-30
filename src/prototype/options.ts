import { LOCALES, type Locale } from "@/core/i18n";
import { isLocale } from "@/core/i18n/locales";
import { VERDICTS, type Verdict } from "@/core/teachback/types";
import { isVoiceError, isVoiceState, type VoiceError, type VoiceState } from "@/core/voice/states";

/** Prototype screens and URL options (pure: no React), shared by routes, screens and tests. */
export const SCREENS = ["welcome", "conversation", "teach-back", "summary"] as const;
export type ScreenId = (typeof SCREENS)[number];

export function isScreen(value: unknown): value is ScreenId {
  return typeof value === "string" && (SCREENS as readonly string[]).includes(value);
}

export type SearchParams = Readonly<Record<string, string | string[] | undefined>>;

/** Prototype options, parsed defensively from the query string. Unknown values fall back. */
export interface PrototypeOptions {
  readonly locale: Locale;
  readonly state: VoiceState;
  readonly error: VoiceError | null;
  readonly mode: "voice" | "compose";
  readonly verdict: Verdict;
  readonly frozen: boolean;
  readonly compact: boolean;
  /**
   * Arrived from "Start speaking" on the welcome screen. Recording starts only if that tap
   * just happened (a one-shot intent in sessionStorage); the URL alone never starts the mic.
   */
  readonly startVoice: boolean;
}

const first = (value: string | string[] | undefined): string | undefined => (Array.isArray(value) ? value[0] : value);

export function parseOptions(params: SearchParams): PrototypeOptions {
  const lang = first(params.lang);
  const state = first(params.state);
  const error = first(params.error);
  const verdict = first(params.verdict);
  return {
    locale: isLocale(lang) ? lang : "en",
    state: isVoiceState(state) ? state : "idle",
    error: state === "error" ? (isVoiceError(error) ? error : "micDenied") : null,
    mode: first(params.mode) === "compose" ? "compose" : "voice",
    verdict: (VERDICTS as readonly string[]).includes(verdict ?? "") ? (verdict as Verdict) : "PARTIAL",
    frozen: first(params.freeze) === "1",
    compact: first(params.compact) === "1",
    startVoice: first(params.start) === "voice",
  };
}

/** URL of a prototype screen, keeping only the options that differ from the defaults. */
export function screenHref(screen: ScreenId, options: Partial<PrototypeOptions>): string {
  const query = new URLSearchParams();
  if (options.locale) query.set("lang", options.locale);
  if (options.state && options.state !== "idle") query.set("state", options.state);
  if (options.state === "error" && options.error) query.set("error", options.error);
  if (options.mode === "compose") query.set("mode", "compose");
  if (screen === "teach-back" && options.verdict) query.set("verdict", options.verdict);
  if (options.frozen) query.set("freeze", "1");
  if (options.compact) query.set("compact", "1");
  if (options.startVoice) query.set("start", "voice");
  const text = query.toString();
  return `/design/screens/${screen}${text ? `?${text}` : ""}`;
}

export function languageHrefs(screen: ScreenId, options: PrototypeOptions): Record<Locale, string> {
  return Object.fromEntries(
    LOCALES.map((locale) => [locale, screenHref(screen, { ...options, locale, startVoice: false })]),
  ) as Record<
    Locale,
    string
  >;
}
