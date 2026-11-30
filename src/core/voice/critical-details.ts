/**
 * Finds details in a transcript that must be checked by the user before it is used:
 * amounts, dates, phone numbers and other numbers. Speech recognition often gets these
 * wrong, and a wrong digit can change an answer (an income, an age, a class).
 *
 * Works on digits in Latin, Tamil (௦–௯) and Devanagari (०–९) script. Numbers spoken as
 * words ("two lakh") are not detected; real speech providers usually return digits, and
 * this is listed as a limitation to check in Phase 1c.
 */

export const CRITICAL_DETAIL_KINDS = ["amount", "date", "phone", "number"] as const;
export type CriticalDetailKind = (typeof CRITICAL_DETAIL_KINDS)[number];

export interface CriticalDetail {
  readonly kind: CriticalDetailKind;
  /** The detail exactly as written in the transcript. */
  readonly text: string;
  readonly start: number;
}

/** Replaces Tamil and Devanagari digits with ASCII digits (one code unit each, so indexes are kept). */
export function normaliseDigits(text: string): string {
  return text
    .replace(/[௦-௯]/g, (digit) => String(digit.charCodeAt(0) - 0x0be6))
    .replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x0966));
}

/**
 * A digit run. It may only start where a run starts (lookbehind) and is capped in length,
 * so matching stays linear even for thousands of digits typed into the transcript field.
 */
const NUMBER = String.raw`(?<![\d,.])\d[\d,]{0,24}(?:\.\d{1,6})?`;
const AMOUNT_WORDS = [
  "rupees?",
  "rs\\.?",
  "inr",
  "lakhs?",
  "crores?",
  "thousand",
  "ரூபாய்",
  "ரூ\\.?",
  "ஆயிரம்",
  "லட்சம்",
  "கோடி",
  "रुपये",
  "रुपए",
  "रु\\.?",
  "हज़ार",
  "हजार",
  "लाख",
  "करोड़",
].join("|");

const PATTERNS: readonly { kind: CriticalDetailKind; pattern: RegExp }[] = [
  {
    kind: "amount",
    pattern: new RegExp(
      String.raw`(?:₹|(?<![\p{L}])(?:rs\.?|inr)\s?)\s?${NUMBER}(?:\s?(?:${AMOUNT_WORDS}))?|${NUMBER}\s?(?:${AMOUNT_WORDS})(?![\p{L}])`,
      "giu",
    ),
  },
  { kind: "date", pattern: /(?<!\d)\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}(?!\d)/g },
  { kind: "phone", pattern: /(?:\+91[\s-]?)?(?<!\d)[6-9]\d{4}[\s-]?\d{5}(?!\d)/g },
  { kind: "number", pattern: new RegExp(NUMBER, "g") },
];

/** Critical details in order of appearance. Overlapping matches keep the most specific kind. */
export function findCriticalDetails(text: string): CriticalDetail[] {
  const normalised = normaliseDigits(text);
  const taken: { start: number; end: number }[] = [];
  const found: CriticalDetail[] = [];
  for (const { kind, pattern } of PATTERNS) {
    for (const match of normalised.matchAll(pattern)) {
      const start = match.index ?? 0;
      const raw = match[0];
      // Trim separators the number pattern may have swallowed at the end ("2,40,000,").
      let length = raw.length;
      while (length > 0 && " \t\n,.-".includes(raw.charAt(length - 1))) length -= 1;
      const trimmed = raw.slice(0, length);
      const end = start + trimmed.length;
      if (trimmed === "" || taken.some((span) => start < span.end && end > span.start)) continue;
      taken.push({ start, end });
      found.push({ kind, text: text.slice(start, end), start });
    }
  }
  return found.sort((a, b) => a.start - b.start);
}

/** Stable key for a set of details, so a confirmation can be invalidated when they change. */
export function criticalDetailsKey(details: readonly CriticalDetail[]): string {
  return details.map((detail) => `${detail.kind}:${normaliseDigits(detail.text)}`).join("|");
}
