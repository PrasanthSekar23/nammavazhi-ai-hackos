import { expect, test } from "@playwright/test";
import { barStatus, evidence, expectVoiceState, instrumentVoice, mic, openScreen, probe } from "./helpers/voice";

/*
 * Runs in the "chrome-silent-mic" project: Chrome's fake microphone plays SYNTHETIC
 * near-silence. Checks silence detection, the "too quiet" recovery and the nudge to type
 * after repeated failures. Thresholds are provisional until checked with real microphones.
 */

// Visual evidence for the gate review: keep a screenshot of every test's final state.
test.use({ screenshot: "on" });

test("a silent recording is not sent: 'we can't hear you' with Record again and Type instead", async ({ page }, testInfo) => {
  await instrumentVoice(page);
  let uploads = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/api/stt")) uploads += 1;
  });
  await openScreen(page, "/design/screens/conversation?lang=en");
  await mic(page).click();
  await expectVoiceState(page, "recording");
  await page.waitForTimeout(1_500);
  await mic(page).click();
  await expectVoiceState(page, "tooQuiet");
  const notice = page.getByRole("heading", { name: "We can't hear you" });
  await expect(notice).toBeVisible();
  await evidence(page, testInfo, "too-quiet");
  expect(uploads).toBe(0);
  expect((await probe(page)).liveTracks).toBe(0);

  await page.getByRole("button", { name: "Record again" }).click();
  await expectVoiceState(page, "recording");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Type", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Type your question" })).toBeFocused();
});

test("while recording silence, a hint appears after 3 s and the recording is discarded after 8 s", async ({ page }) => {
  await instrumentVoice(page);
  await page.clock.install();
  await openScreen(page, "/design/screens/conversation?lang=ta");
  await mic(page).click();
  await expectVoiceState(page, "recording");
  await page.clock.runFor(3_400);
  await expect(barStatus(page)).toHaveText("உங்கள் குரல் இன்னும் கேட்கவில்லை");
  await expect(page.locator("[data-nv-fixed='voice-bar']")).toHaveAttribute("data-quiet", "true");
  await page.clock.runFor(5_000);
  await expectVoiceState(page, "tooQuiet");
  expect((await probe(page)).liveTracks).toBe(0);
});

test("after three failed attempts, typing becomes the suggested way forward", async ({ page }, testInfo) => {
  await instrumentVoice(page);
  await openScreen(page, "/design/screens/teach-back?lang=hi&verdict=PARTIAL");
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await mic(page).click();
    await expectVoiceState(page, "recording");
    await page.waitForTimeout(700);
    await mic(page).click();
    await expectVoiceState(page, "tooQuiet");
  }
  await expect(page.getByText("माइक्रोफ़ोन में दिक्कत आ रही है? टाइप करना भी उतना ही अच्छा है।")).toBeVisible();
  await evidence(page, testInfo, "repeated-failures-hindi");
  // Typing is now the first (primary) action in the notice.
  const actions = page.locator("section[data-tone] button");
  await expect(actions.first()).toHaveText("टाइप करें");
});
