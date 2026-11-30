import { describe, expect, it } from "vitest";
import {
  format,
  formatDate,
  getMessages,
  LOCALES,
  placeholders,
  SCRIPT_PATTERNS,
  TRANSLATION_REVIEW,
  translator,
  type MessageKey,
} from "@/core/i18n";
import { en } from "@/core/i18n/messages/en";

const KEYS = Object.keys(en) as MessageKey[];
/** Values that are legitimately Latin in every language (the brand name). */
const LATIN_EVERYWHERE = new Set<MessageKey>(["brand.name", "turn.assistant"]);
const ALLOWED_CAPITALS = new Set(["OTP", "PIN", "AI"]);

describe("message catalogues", () => {
  it("Tamil, Hindi and English define exactly the same keys, none empty", () => {
    for (const locale of LOCALES) {
      const messages = getMessages(locale);
      expect(Object.keys(messages).sort(), locale).toEqual([...KEYS].sort());
      for (const key of KEYS) expect(messages[key].trim(), `${locale}:${key}`).not.toBe("");
    }
  });

  it("every translation uses the same placeholders as English", () => {
    for (const locale of LOCALES) {
      const messages = getMessages(locale);
      for (const key of KEYS) expect(placeholders(messages[key]), `${locale}:${key}`).toEqual(placeholders(en[key]));
    }
  });

  it("Tamil text is written in Tamil script and Hindi text in Devanagari", () => {
    const check = (locale: "ta" | "hi", pattern: RegExp) => {
      const messages = getMessages(locale);
      return KEYS.filter((key) => !LATIN_EVERYWHERE.has(key))
        .map((key) => ({ key, text: messages[key].replace(/\{\w+\}/g, "") }))
        .filter(({ text }) => /\p{L}/u.test(text) && !pattern.test(text))
        .map(({ key }) => `${locale}:${key}`);
    };
    expect(check("ta", SCRIPT_PATTERNS.tamil)).toEqual([]);
    expect(check("hi", SCRIPT_PATTERNS.devanagari)).toEqual([]);
  });

  it("follows the writing rules: no exclamation marks, no arrows, no all-caps words", () => {
    const problems: string[] = [];
    for (const locale of LOCALES) {
      const messages = getMessages(locale);
      for (const key of KEYS) {
        const text = messages[key];
        if (/[!！]/.test(text)) problems.push(`${locale}:${key} has "!"`);
        if (/[→⟶➜]/.test(text)) problems.push(`${locale}:${key} has an arrow`);
        for (const word of text.match(/\b[A-Z]{2,}\b/g) ?? []) {
          if (!ALLOWED_CAPITALS.has(word)) problems.push(`${locale}:${key} has all-caps "${word}"`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it("Hindi avoids gendered first-person verbs for the assistant", () => {
    const hindi = getMessages("hi");
    const gendered = KEYS.filter((key) => /रहा हूँ|रही हूँ|गया हूँ|गई हूँ|सकता हूँ|सकती हूँ/.test(hindi[key]));
    expect(gendered).toEqual([]);
  });

  it("records that every catalogue is a draft until a reviewer signs it off", () => {
    for (const locale of LOCALES) {
      const review = TRANSLATION_REVIEW[locale];
      expect(["draft", "reviewed"]).toContain(review.status);
      if (review.status === "reviewed") {
        expect(review.reviewer, locale).toBeTruthy();
        expect(review.reviewedOn, locale).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
    }
  });
});

describe("formatting", () => {
  it("fills placeholders and leaves unknown ones visible", () => {
    expect(format("Fact {n}", { n: 2 })).toBe("Fact 2");
    expect(format("{a} and {b}", { a: "x" })).toBe("x and {b}");
    expect(translator("ta")("summary.step", { n: 3 })).toBe("படி 3");
  });

  it("formats dates with each language's own month names", () => {
    expect(formatDate("en", "2026-11-20")).toBe("20 November 2026");
    expect(formatDate("ta", "2026-11-20")).toMatch(SCRIPT_PATTERNS.tamil);
    expect(formatDate("hi", "2026-11-20")).toMatch(SCRIPT_PATTERNS.devanagari);
  });
});
