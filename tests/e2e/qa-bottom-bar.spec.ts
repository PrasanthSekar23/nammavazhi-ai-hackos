import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { translator, type Locale } from "../../src/core/i18n";
import { pudhumaiPenn as pack } from "../../src/content/pudhumai-penn";
import { SYNTHETIC_TONE_WAV } from "./audio-fixtures";
import { openAt } from "./helpers/seed";
import { expectVoiceState, instrumentVoice, mic, resetLevel, waitForSound } from "./helpers/voice";

/*
 * Final bottom-bar gate (30 Nov 2026): BUG-01 (the topic screen's decision buttons under the
 * bar) and BUG-02 (the typing bar: label touching the field, bulky voice and Send buttons).
 * Real scrollbars, as in the owner's Chrome on Windows. DEMO mode only.
 */

test.use({
  screenshot: "on",
  trace: process.env.NV_QA_EVIDENCE ? "on" : "retain-on-failure",
  // Real scrollbars, and keep the project's simulated microphone (setting launchOptions here
  // replaces the project's, so its fake-device flags are repeated).
  launchOptions: {
    ignoreDefaultArgs: ["--hide-scrollbars"],
    args: ["--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${SYNTHETIC_TONE_WAV}`],
  },
});

const BAR = "[data-nv-fixed='voice-bar']";
const GAP = 12; // the comfortable clearance required above the bar

async function shot(page: Page, testInfo: TestInfo, name: string) {
  await testInfo.attach(name, { body: await page.screenshot(), contentType: "image/png" });
}

/** Asks a question by typing, as the owner did, and waits for the topic screen. */
async function askByTyping(page: Page, locale: Locale, text: string) {
  const t = translator(locale);
  await page.goto(`/?lang=${locale}`);
  await page.locator("html[data-nv-hydrated]").waitFor({ state: "attached" });
  await page.evaluate(() => document.fonts.ready);
  await page.getByRole("button", { name: t("welcome.typeInstead") }).click();
  await page.getByRole("textbox", { name: t("composer.label") }).fill(text);
  await page.keyboard.press("Enter");
  await expect(page.locator("main [data-scope]")).toBeVisible();
}

/** Each decision button: fully visible, clear of the bar by GAP, below the top bar, clickable at its centre. */
async function decisionProblems(page: Page, names: string[]): Promise<string[]> {
  return page.evaluate(
    ([labels, barSelector, gap]) => {
      const bar = document.querySelector(barSelector as string)!.getBoundingClientRect();
      const top = document.querySelector("[data-nv-fixed='top-bar']")!.getBoundingClientRect().bottom;
      const problems: string[] = [];
      for (const label of labels as string[]) {
        const button = [...document.querySelectorAll("main button")].find((el) => el.textContent?.trim() === label);
        if (!button) {
          problems.push(`"${label}" missing`);
          continue;
        }
        const r = button.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (r.bottom > bar.top - (gap as number)) problems.push(`"${label}" bottom ${Math.round(r.bottom)} vs bar top ${Math.round(bar.top)}`);
        if (r.top < top) problems.push(`"${label}" top ${Math.round(r.top)} under the top bar (${Math.round(top)})`);
        if (!hit || !(hit === button || button.contains(hit))) problems.push(`"${label}" not clickable at its centre`);
      }
      return problems;
    },
    [names, BAR, GAP] as const,
  );
}

const VIEWPORTS = [
  { width: 1366, height: 657 },
  { width: 1536, height: 730 },
  { width: 1280, height: 720 },
  { width: 1440, height: 789 },
  { width: 1920, height: 969 },
  { width: 768, height: 1024 },
  { width: 390, height: 740 },
  { width: 360, height: 640 },
] as const;

// ---------------------------------------------------------------------------------------
// BUG-01
// ---------------------------------------------------------------------------------------
test.describe("BUG-01 the topic screen's decision buttons are never under the bar", () => {
  for (const locale of ["ta", "hi", "en"] as const) {
    test(`${locale}: both buttons fully visible above the bar when the screen opens`, async ({ browser }, testInfo) => {
      const t = translator(locale);
      const failures: string[] = [];
      for (const size of VIEWPORTS) {
        // A fresh context per size: a clean session, exactly as a new visitor arrives.
        const context = await browser.newContext({ viewport: size });
        const page = await context.newPage();
        await askByTyping(page, locale, pack.demoTranscripts.intake[locale]);
        const problems = await decisionProblems(page, [t("journey.topic.continue"), t("journey.topic.askAgain")]);
        if (problems.length) failures.push(`${size.width}×${size.height}: ${problems.join("; ")}`);
        await shot(page, testInfo, `topic-${locale}-${size.width}x${size.height}`);
        await context.close();
      }
      expect(failures).toEqual([]);
    });
  }

  test("after a spoken question (voice bar showing), at the owner's laptop sizes (ta)", async ({ browser }, testInfo) => {
    const t = translator("ta");
    for (const size of [VIEWPORTS[0], VIEWPORTS[1]]) {
      const context = await browser.newContext({ viewport: size, permissions: ["microphone"] });
      const page = await context.newPage();
      await instrumentVoice(page);
      await page.goto("/?lang=ta");
      await page.locator("html[data-nv-hydrated]").waitFor({ state: "attached" });
      await page.getByRole("button", { name: t("welcome.start") }).click();
      await expectVoiceState(page, "recording");
      await resetLevel(page);
      await waitForSound(page);
      await page.waitForTimeout(1_000);
      await mic(page).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByRole("button", { name: t("review.confirm") }).click();
      await expect(page.locator("main [data-scope]")).toBeVisible();
      expect(await decisionProblems(page, [t("journey.topic.continue"), t("journey.topic.askAgain")])).toEqual([]);
      await shot(page, testInfo, `topic-voice-ta-${size.width}x${size.height}`);
      await context.close();
    }
  });

  test("the out-of-scope answer's button is also clear of the bar (ta, 1366×657 and 390×740)", async ({ browser }) => {
    const t = translator("ta");
    for (const size of [VIEWPORTS[0], VIEWPORTS[6]]) {
      const context = await browser.newContext({ viewport: size });
      const page = await context.newPage();
      await askByTyping(page, "ta", "என் பொண்ணு கர்நாடகாவுல காலேஜ் சேரப்போறா. ஏதாவது உதவித்தொகை கிடைக்குமா?");
      expect(await decisionProblems(page, [t("journey.topic.askAgain")])).toEqual([]);
      await context.close();
    }
  });

  test("mouse click and touch tap work at the opening position", async ({ page, browser }) => {
    const t = translator("ta");
    await page.setViewportSize(VIEWPORTS[0]);
    await askByTyping(page, "ta", pack.demoTranscripts.intake.ta);
    const box = (await page.getByRole("button", { name: t("journey.topic.continue") }).boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page.getByRole("heading", { level: 1, name: t("journey.details.title") })).toBeVisible();

    const context = await browser.newContext({ viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true });
    const phone = await context.newPage();
    await askByTyping(phone, "ta", pack.demoTranscripts.intake.ta);
    const tap = (await phone.getByRole("button", { name: t("journey.topic.continue") }).boundingBox())!;
    await phone.touchscreen.tap(tap.x + tap.width / 2, tap.y + tap.height / 2);
    await expect(phone.getByRole("heading", { level: 1, name: t("journey.details.title") })).toBeVisible();
    await context.close();
  });

  test("keyboard: the buttons are reachable by Tab and never covered when focused", async ({ page }) => {
    const t = translator("ta");
    await page.setViewportSize(VIEWPORTS[0]);
    await askByTyping(page, "ta", pack.demoTranscripts.intake.ta);
    const target = page.getByRole("button", { name: t("journey.topic.continue") });
    for (let i = 0; i < 40 && !(await target.evaluate((el) => el === document.activeElement)); i += 1) await page.keyboard.press("Tab");
    await expect(target).toBeFocused();
    expect(await decisionProblems(page, [t("journey.topic.continue")])).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------
// BUG-02
// ---------------------------------------------------------------------------------------
test.describe("BUG-02 the typing bar: label clear of the field, proportionate controls", () => {
  for (const locale of ["ta", "hi", "en"] as const) {
    for (const size of [
      { width: 1366, height: 657 },
      { width: 390, height: 740 },
      { width: 360, height: 640 },
    ]) {
      test(`${locale} at ${size.width}×${size.height}`, async ({ page }, testInfo) => {
        const t = translator(locale);
        await page.setViewportSize(size);
        await openAt(page, locale, "teach");
        await page.getByRole("button", { name: t("voice.type"), exact: true }).click();
        const field = page.getByRole("textbox", { name: t("composer.labelAnswer") });
        await expect(field).toBeFocused();
        const g = await page.evaluate((s) => {
          const bar = document.querySelector(s)!;
          const box = (el: Element) => el.getBoundingClientRect();
          const label = box(bar.querySelector("label")!);
          const input = box(bar.querySelector("input")!);
          const [voice, send] = [...bar.querySelectorAll("button")].map((el) => {
            const r = box(el);
            const cs = getComputedStyle(el);
            // The visible disc: the background area (content box when the background is clipped).
            const clip = cs.backgroundClip === "content-box";
            const disc = clip ? r.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) : r.width;
            return { left: r.left, right: r.right, width: r.width, height: r.height, disc };
          });
          return { bar: box(bar), label, input, voice: voice!, send: send! };
        }, BAR);
        // The label is inside the bar and clearly separate from the field.
        expect(g.label.top - g.bar.top, "label clear of the bar's top edge").toBeGreaterThanOrEqual(6);
        expect(g.input.top - g.label.bottom, "label clear of the field").toBeGreaterThanOrEqual(4);
        // Targets stay comfortable; the visible discs are smaller than the field is tall.
        for (const control of [g.voice, g.send]) {
          expect(control.width).toBeGreaterThanOrEqual(44);
          expect(control.height).toBeGreaterThanOrEqual(44);
          expect(control.disc).toBeLessThanOrEqual(42);
        }
        // No overlap; the field gets most of the width.
        expect(g.input.left - g.voice.right).toBeGreaterThanOrEqual(4);
        expect(g.send.left - g.input.right).toBeGreaterThanOrEqual(4);
        expect(g.input.width / g.bar.width).toBeGreaterThanOrEqual(size.width < 800 ? 0.6 : 0.75);
        await page.locator(BAR).screenshot().then((body) => testInfo.attach(`compose-${locale}-${size.width}`, { body, contentType: "image/png" }));
      });
    }
  }

  test("a long typed answer stays readable, the caret follows, and Send submits exactly once", async ({ page }) => {
    const t = translator("en");
    await page.setViewportSize({ width: 390, height: 740 });
    let requests = 0;
    page.on("request", (request) => {
      if (request.url().endsWith("/api/teach-back")) requests += 1;
    });
    await openAt(page, "en", "teach");
    await page.getByRole("button", { name: t("voice.type"), exact: true }).click();
    const field = page.getByRole("textbox", { name: t("composer.labelAnswer") });
    const long = `${pack.demoTranscripts.teachBack[1]!.en} ${pack.demoTranscripts.teachBack[1]!.en}`;
    await field.pressSequentially(long, { delay: 0 });
    await expect(field).toHaveValue(long);
    await expect(field).toBeFocused();
    // The caret is at the end and scrolled into view inside the field.
    const caret = await field.evaluate((el: HTMLInputElement) => ({ at: el.selectionStart, end: el.value.length, scrolled: el.scrollLeft > 0 }));
    expect(caret).toEqual({ at: long.length, end: long.length, scrolled: true });
    await page.getByRole("button", { name: t("composer.send") }).click();
    await expect(page.locator("[data-verdict-result]")).toBeVisible();
    await page.waitForTimeout(500);
    expect(requests).toBe(1);
  });
});
