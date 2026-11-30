import { expect, test, type Page } from "@playwright/test";
import { translator, type Locale } from "../../src/core/i18n";
import { stepsFor } from "../../src/core/content/journey-pack";
import { pudhumaiPenn as pack } from "../../src/content/pudhumai-penn";
import { blockExternal, evidence, expectVoiceState, instrumentVoice, mic, probe } from "./helpers/voice";

/*
 * Round 2: the end-to-end journey in DEMO (mock) mode: no keys, simulated transcripts from
 * the content pack's demo lines, the demonstration tone, and the rule-based teach-back.
 * Chrome's fake microphone plays SYNTHETIC audio. The live (Sarvam) path is verified
 * separately with the owner; these tests never call a provider.
 */

test.use({ screenshot: "on" });

async function openHome(page: Page, locale?: Locale) {
  await page.goto(locale ? `/?lang=${locale}` : "/");
  await page.locator("html[data-nv-hydrated]").waitFor({ state: "attached" });
  await page.evaluate(() => document.fonts.ready);
}

async function confirmTranscript(page: Page, t: ReturnType<typeof translator>) {
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  const details = dialog.getByRole("checkbox");
  if (await details.count()) await details.check();
  await dialog.getByRole("button", { name: t("review.confirm") }).click();
  await expect(dialog).toHaveCount(0);
}

for (const locale of ["ta", "en", "hi"] as const) {
  test(`the whole journey works by voice (${locale}, demo mode)`, async ({ page, baseURL }, testInfo) => {
    const t = translator(locale);
    const blocked = await blockExternal(page, baseURL);
    await instrumentVoice(page);
    await openHome(page, locale === "ta" ? undefined : locale);
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.getByTestId("provider-mode")).toHaveText(t("journey.mode.demo"));
    await evidence(page, testInfo, `1-welcome-${locale}`);

    // 1. Ask by voice: "Start speaking" opens the ask screen and starts the microphone.
    await page.getByRole("button", { name: t("welcome.start") }).click();
    await expectVoiceState(page, "recording");
    await page.waitForTimeout(400);
    await expect.poll(async () => (await probe(page)).maxLevel).toBeGreaterThan(0.2);
    await page.waitForTimeout(800);
    await mic(page).click();
    await expect(page.getByRole("dialog").locator("[data-nv-transcript]")).toHaveText(pack.demoTranscripts.intake[locale]);
    await evidence(page, testInfo, `2-question-check-${locale}`);
    await confirmTranscript(page, t);

    // 2. The topic is recognised and confirmed.
    await expect(page.getByRole("heading", { level: 1, name: pack.topic[locale] })).toBeVisible();
    await expect(page.getByText(t("journey.topic.matched", { topic: pack.topic[locale] }), { exact: false })).toBeVisible();
    await page.getByRole("button", { name: t("journey.topic.continue") }).click();

    // 3. Three intake questions.
    for (const [questionIndex, optionIndex] of [[0, 0], [1, 0], [2, 0]] as const) {
      const question = pack.intake[questionIndex]!;
      await page.getByRole("group", { name: question.question[locale] }).getByLabel(question.options[optionIndex]!.label[locale], { exact: true }).check();
    }
    await expect(page.getByRole("heading", { name: t("journey.details.eligible") })).toBeVisible();
    await evidence(page, testInfo, `3-details-${locale}`);
    await page.getByRole("button", { name: t("journey.details.explain") }).click();

    // 4. The explanation from reviewed facts, with the demo sound labelled as such.
    await expect(page.getByRole("heading", { level: 1, name: t("journey.explain.title", { topic: pack.topic[locale] }) })).toBeVisible();
    await expect(page.locator("main")).toContainText(pack.explanation[0]!.text[locale]);
    await page.getByRole("button", { name: t("explain.listenFirst") }).first().click();
    await expect(page.locator("[data-nv-fixed='voice-bar'] [role='status']")).toHaveText(t("voice.status.speakingDemo"));
    await evidence(page, testInfo, `4-explain-${locale}`);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: t("explain.ready") }).click();

    // 5. Teach-back, first answer (deliberately wrong: private schools) → correction.
    await expect(page.getByRole("heading", { level: 1, name: pack.teachBack.question[locale] })).toBeVisible();
    await page.getByRole("button", { name: t("teach.answerByVoice") }).click();
    await expectVoiceState(page, "recording");
    await recordAfterStart(page);
    await expect(page.getByRole("dialog").locator("[data-nv-transcript]")).toHaveText(pack.demoTranscripts.teachBack[0]![locale]);
    await confirmTranscript(page, t);
    const result = page.locator("[data-verdict-result]");
    await expect(result).toHaveAttribute("data-verdict-result", "MISUNDERSTOOD");
    await expect(result).toHaveAttribute("data-method", "rules");
    await expect(result).toContainText(pack.facts.find((fact) => fact.id === "private-not-eligible")!.text[locale]);
    await expect(page.locator("[data-teachback-method]")).toHaveText(t("journey.teach.method.rules"));
    await evidence(page, testInfo, `5-misunderstood-${locale}`);
    await page.getByRole("button", { name: t("teach.hearCorrect") }).click();
    await expectVoiceState(page, "speaking");
    await page.keyboard.press("Escape");

    // 6. Second answer (correct) → understood.
    await page.getByRole("button", { name: t("teach.tryAgain") }).click();
    await expectVoiceState(page, "recording");
    await recordAfterStart(page);
    await expect(page.getByRole("dialog").locator("[data-nv-transcript]")).toHaveText(pack.demoTranscripts.teachBack[1]![locale]);
    await confirmTranscript(page, t);
    await expect(result).toHaveAttribute("data-verdict-result", "UNDERSTOOD");
    await evidence(page, testInfo, `6-understood-${locale}`);
    await page.getByRole("button", { name: t("teach.goToSteps") }).click();

    // 7. Next steps, contact and documents.
    await expect(page.getByRole("heading", { level: 1, name: t("summary.title") })).toBeVisible();
    // The steps follow her answers (the first option of each question was chosen above).
    const shown = stepsFor(pack, Object.fromEntries(pack.intake.map((question) => [question.id, question.options[0]!.id])));
    await expect(page.getByRole("heading", { name: shown[2]!.title[locale] })).toBeVisible();
    await expect(page.locator("section[aria-labelledby='contacts-title']")).toContainText(pack.contacts[0]!.name[locale]);
    await expect(page.locator("section[aria-labelledby='documents-title']")).toContainText(pack.documents[0]!.text[locale]);
    await evidence(page, testInfo, `7-act-${locale}`);
    expect((await probe(page)).liveTracks, "microphone released").toBe(0);
    expect(blocked, "no request left the app").toEqual([]);
  });
}

async function recordAfterStart(page: Page) {
  await page.evaluate(() => {
    (window as unknown as { __nv: { maxLevel: number } }).__nv.maxLevel = 0;
  });
  await expect.poll(async () => (await probe(page)).maxLevel, { timeout: 15_000 }).toBeGreaterThan(0.2);
  await page.waitForTimeout(800);
  await mic(page).click();
}

test("typing works for the whole question step, and private-school answers are flagged", async ({ page }) => {
  const t = translator("en");
  await instrumentVoice(page);
  await openHome(page, "en");
  await page.getByRole("button", { name: t("welcome.typeInstead") }).click();
  const field = page.getByRole("textbox", { name: t("composer.label") });
  await expect(field).toBeFocused();
  await field.fill("Is there help for my daughter's college fees?");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: t("journey.topic.continue") }).click();
  await page.getByRole("group", { name: pack.intake[0]!.question.en }).getByLabel("Private school", { exact: true }).check();
  await page.getByRole("group", { name: pack.intake[1]!.question.en }).getByLabel("Yes, regular course", { exact: true }).check();
  await page.getByRole("group", { name: pack.intake[2]!.question.en }).getByLabel("Yes", { exact: true }).check();
  await expect(page.getByRole("heading", { name: t("journey.details.notEligible") })).toBeVisible();
  await expect(page.getByText(pack.intake[0]!.options.find((o) => o.id === "private")!.note!.en)).toBeVisible();
});

test("the teach-back API flags a typed misunderstanding and accepts a correct answer", async ({ request }) => {
  const check = async (answer: string) =>
    (await request.post("/api/teach-back", { data: { answer, language: "en-IN" } })).json();
  expect((await check("Private school girls can also apply and get 1000 rupees a month.")).verdict).toBe("MISUNDERSTOOD");
  expect((await check(pack.demoTranscripts.teachBack[1]!.en)).verdict).toBe("UNDERSTOOD");
  expect((await check("I'm not sure.")).verdict).toBe("UNCLEAR");
});

async function reachNextSteps(page: Page, locale: Locale) {
  const t = translator(locale);
  await openHome(page, locale);
  await page.getByRole("button", { name: t("welcome.typeInstead") }).click();
  await page.getByRole("textbox", { name: t("composer.label") }).fill(pack.demoTranscripts.intake[locale]);
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: t("journey.topic.continue") }).click();
  for (const question of pack.intake) {
    await page.getByRole("group", { name: question.question[locale] }).getByLabel(question.options[0]!.label[locale], { exact: true }).check();
  }
  await page.getByRole("button", { name: t("journey.details.explain") }).click();
  await page.getByRole("button", { name: t("explain.ready") }).click();
  await page.getByRole("button", { name: t("voice.type"), exact: true }).click();
  await page.getByRole("textbox", { name: t("composer.labelAnswer") }).fill(pack.demoTranscripts.teachBack[1]![locale]);
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-verdict-result]")).toHaveAttribute("data-verdict-result", "UNDERSTOOD");
  await page.getByRole("button", { name: t("teach.goToSteps") }).click();
  await expect(page.getByRole("heading", { level: 1, name: t("summary.title") })).toBeVisible();
}

test("a refresh keeps the journey where it was (owner's live test)", async ({ page }) => {
  await instrumentVoice(page);
  await reachNextSteps(page, "ta");
  await page.reload();
  await page.locator("html[data-nv-hydrated]").waitFor({ state: "attached" });
  await expect(page.getByRole("heading", { level: 1, name: translator("ta")("summary.title") })).toBeVisible();
  // "Start again" clears it.
  await page.getByRole("button", { name: translator("ta")("journey.act.restart") }).click();
  await page.reload();
  await expect(page.getByRole("button", { name: translator("ta")("welcome.start") })).toBeVisible();
});

for (const locale of ["ta", "en"] as const) {
  test(`the next steps print on at most two A4 pages (${locale}, owner's live test)`, async ({ page }, testInfo) => {
    await instrumentVoice(page);
    await reachNextSteps(page, locale);
    const pdf = await page.pdf({ format: "A4", printBackground: false });
    const pages = (pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length;
    await testInfo.attach(`next-steps-${locale}.pdf`, { body: pdf, contentType: "application/pdf" });
    expect(pages, `printed pages (${locale})`).toBeLessThanOrEqual(2);
  });
}
