import type { Locale } from "@/core/i18n/locales";

/*
 * Text-to-speech reads symbols literally and often in English: "₹1,000" in a Tamil sentence
 * was spoken as "one thousand rupees". Before text is sent to the speech provider, amounts
 * in rupees are rewritten the way a speaker of that language says them ("ஆயிரம் ரூபாய்",
 * "एक हज़ार रुपये"). The displayed text, the allow-list check and the cache key all keep
 * the original text; only what is spoken changes.
 *
 * Known amounts are written out in words. Any other amount keeps its digits (without
 * separators) followed by the local word for rupees, which the provider reads in the
 * sentence's language. Whether this sounds natural still needs a native listener.
 */

const RUPEES: Readonly<Record<Locale, string>> = { ta: "ரூபாய்", hi: "रुपये", en: "rupees" };

/** Amounts spelled out in words (round numbers the content packs use). */
const AMOUNT_WORDS: Readonly<Record<Locale, Readonly<Record<number, string>>>> = {
  ta: { 100: "நூறு", 500: "ஐநூறு", 1000: "ஆயிரம்", 2000: "இரண்டாயிரம்", 5000: "ஐயாயிரம்", 10000: "பத்தாயிரம்", 12000: "பன்னிரண்டாயிரம்" },
  hi: { 100: "सौ", 500: "पाँच सौ", 1000: "एक हज़ार", 2000: "दो हज़ार", 5000: "पाँच हज़ार", 10000: "दस हज़ार", 12000: "बारह हज़ार" },
  en: { 100: "one hundred", 500: "five hundred", 1000: "one thousand", 2000: "two thousand", 5000: "five thousand", 10000: "ten thousand", 12000: "twelve thousand" },
};

// "₹1,000", "₹ 1000", "Rs. 1,000", "Rs 1000" (Indian or Western digit grouping, no decimals).
const AMOUNT = /(?:₹|\bRs\.?)\s?(\d{1,3}(?:,\d{2,3})+|\d+)(?![\d.,]*\d)/gu;

export function toSpeechText(text: string, locale: Locale): string {
  return text.replace(AMOUNT, (_match, digits: string) => {
    const value = Number(digits.replace(/,/g, ""));
    const words = AMOUNT_WORDS[locale][value] ?? String(value);
    return `${words} ${RUPEES[locale]}`;
  });
}
