import type { ScriptId } from "@/core/design/tokens";

/** Tamil, Hindi and English are equal first-class languages. Order is display order. */
export const LOCALES = ["ta", "hi", "en"] as const;
export type Locale = (typeof LOCALES)[number];

export interface LocaleInfo {
  /** BCP 47 tag for Intl formatting. */
  readonly tag: string;
  readonly nativeName: string;
  readonly englishName: string;
  readonly script: ScriptId;
}

export const LOCALE_INFO: Readonly<Record<Locale, LocaleInfo>> = {
  ta: { tag: "ta-IN", nativeName: "தமிழ்", englishName: "Tamil", script: "tamil" },
  hi: { tag: "hi-IN", nativeName: "हिन्दी", englishName: "Hindi", script: "devanagari" },
  en: { tag: "en-IN", nativeName: "English", englishName: "English", script: "latin" },
};

/** Unicode blocks used to check that text is tagged with the right language. */
export const SCRIPT_PATTERNS: Readonly<Record<Exclude<ScriptId, "latin">, RegExp>> = {
  tamil: /[஀-௿]/u,
  devanagari: /[ऀ-ॿ]/u,
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/**
 * Review status of each catalogue. Every translation needs human review before release
 * (owner decision 6); a release check must fail while any shipped catalogue is a draft.
 */
export const TRANSLATION_REVIEW: Readonly<
  Record<Locale, { readonly status: "draft" | "reviewed"; readonly reviewer: string | null; readonly reviewedOn: string | null }>
> = {
  ta: { status: "draft", reviewer: null, reviewedOn: null },
  hi: { status: "draft", reviewer: null, reviewedOn: null },
  en: { status: "draft", reviewer: null, reviewedOn: null },
};
