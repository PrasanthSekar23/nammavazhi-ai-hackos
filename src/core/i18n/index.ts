import { LOCALE_INFO, type Locale } from "./locales";
import { en, type MessageKey, type Messages } from "./messages/en";
import { hi } from "./messages/hi";
import { ta } from "./messages/ta";

export { LOCALES, LOCALE_INFO, SCRIPT_PATTERNS, TRANSLATION_REVIEW, isLocale, type Locale } from "./locales";
export type { MessageKey, Messages } from "./messages/en";

const CATALOGUES: Readonly<Record<Locale, Messages>> = { en, ta, hi };

export function getMessages(locale: Locale): Messages {
  return CATALOGUES[locale];
}

export type MessageParams = Readonly<Record<string, string | number>>;

/**
 * Replaces `{name}` placeholders. Messages are whole sentences with placeholders, never
 * fragments joined in code, because Tamil and Hindi word order differs from English.
 */
export function format(template: string, params: MessageParams = {}): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match,
  );
}

/** Translator bound to one locale: `t("facts.ref", { n: 2 })`. */
export function translator(locale: Locale): (key: MessageKey, params?: MessageParams) => string {
  const messages = getMessages(locale);
  return (key, params) => format(messages[key], params);
}

/** Long-form date in the locale's own month names, e.g. "20 நவம்பர், 2026". */
export function formatDate(locale: Locale, isoDate: string): string {
  return new Intl.DateTimeFormat(LOCALE_INFO[locale].tag, {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${isoDate}T00:00:00Z`));
}

/** Placeholder names used in a template, e.g. ["topic"]. */
export function placeholders(template: string): string[] {
  return [...template.matchAll(/\{(\w+)\}/g)].map((match) => match[1] ?? "").sort();
}
