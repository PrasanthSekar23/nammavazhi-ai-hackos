import type { Page } from "@playwright/test";
import type { Locale } from "../../../src/core/i18n";
import { pudhumaiPenn as pack } from "../../../src/content/pudhumai-penn";

/*
 * Opens the journey at a given stage by seeding the tab's saved journey (the refresh
 * feature), so no provider is called and no earlier screen has to be clicked through.
 */

export type SeedStage = "topic" | "details" | "explain" | "teach" | "act";

const answer = (text: string, language: Locale) => ({
  id: `seed-${language}-${text.length}`,
  text,
  language,
  origin: "typed" as const,
  simulated: false,
  edited: false,
  confirmedAt: 1,
});

const understood = {
  verdict: "UNDERSTOOD",
  results: pack.teachBack.checkpoints.map((checkpoint) => ({
    checkpointId: checkpoint.id,
    factId: checkpoint.factId,
    status: "supported",
    quote: "x",
  })),
  correctionFactIds: [],
  method: "rules",
  source: "mock",
  providerId: "rules-v1",
  model: null,
  fallback: false,
  rejectedClaims: 0,
  disagreements: 0,
  modelAdded: 0,
};

export async function openAt(
  page: Page,
  locale: Locale,
  stage: SeedStage,
  options: { details?: Record<string, string>; attempts?: boolean } = {},
): Promise<void> {
  const details = options.details ?? (stage === "details" ? {} : { school: "government", course: "yes", bank: "yes" });
  const withAttempt = options.attempts ?? (stage === "act");
  const saved = {
    stage,
    question: answer(pack.demoTranscripts.intake[locale], locale),
    details,
    attempts: withAttempt ? [{ answer: answer(pack.demoTranscripts.teachBack[1]![locale], locale), result: understood, failed: false }] : [],
  };
  await page.addInitScript((value) => {
    if (!sessionStorage.getItem("nammavazhi.seeded")) {
      sessionStorage.setItem("nammavazhi.journey.v1", value);
      sessionStorage.setItem("nammavazhi.seeded", "1");
    }
  }, JSON.stringify(saved));
  await page.goto(`/?lang=${locale}`);
  await page.locator("html[data-nv-hydrated]").waitFor({ state: "attached" });
  await page.evaluate(() => document.fonts.ready);
}
