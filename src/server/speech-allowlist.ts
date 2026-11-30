import "server-only";
import { allStepVariants, type JourneyPack } from "@/core/content/journey-pack";
import { LOCALES } from "@/core/i18n/locales";

/*
 * In LIVE mode, text-to-speech only speaks reviewed app text: the request must EXACTLY
 * match (after whitespace normalisation) one of the texts the journey plays: a single
 * reviewed string from the content pack, the whole explanation, or the spoken steps.
 * Fragments, re-orderings and combinations are refused, so nobody can spend the credit
 * budget on their own text or defeat the cache by varying it.
 */

const normalise = (text: string) => text.replace(/\s+/gu, " ").trim();

function collect(value: unknown, out: Set<string>): void {
  if (typeof value === "string") out.add(normalise(value));
  else if (Array.isArray(value)) value.forEach((item) => collect(item, out));
  else if (value && typeof value === "object") Object.values(value).forEach((item) => collect(item, out));
}

let allowedFor: { pack: JourneyPack; texts: Set<string> } | null = null;

/** The exact texts the journey may speak (see src/journey/JourneyApp.tsx for how they are built). */
export function reviewedTexts(pack: JourneyPack): Set<string> {
  if (allowedFor?.pack !== pack) {
    const texts = new Set<string>();
    collect([pack.topic, pack.summary, pack.facts, pack.explanation, pack.intake, pack.teachBack.question, pack.steps, pack.documents, pack.contacts, pack.demoTranscripts], texts);
    for (const locale of LOCALES) {
      texts.add(normalise(pack.explanation.map((segment) => segment.text[locale]).join(" ")));
      // The spoken steps depend on the answers (e.g. the bank step), so every variant is allowed.
      for (const steps of allStepVariants(pack)) {
        texts.add(normalise(steps.map((step) => `${step.title[locale]}. ${step.detail[locale]}`).join(" ")));
      }
    }
    allowedFor = { pack, texts };
  }
  return allowedFor.texts;
}

export function isReviewedText(pack: JourneyPack, text: string): boolean {
  return reviewedTexts(pack).has(normalise(text));
}
