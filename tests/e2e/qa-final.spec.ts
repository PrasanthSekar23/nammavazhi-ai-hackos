import { expect, test, type Browser, type Page, type TestInfo } from "@playwright/test";
import { translator, type Locale } from "../../src/core/i18n";
import { pudhumaiPenn as pack } from "../../src/content/pudhumai-penn";
import { runDesignChecks } from "./helpers/design-checks";
import { openAt, type SeedStage } from "./helpers/seed";
import { expectVoiceState, instrumentVoice, mic, probe } from "./helpers/voice";

/*
 * Final UI correction gate (30 Nov 2026): BUG-11 … BUG-15 and the out-of-scope safeguard.
 * DEMO mode only (no provider is called). NV_QA_EVIDENCE=1 keeps a trace for every test.
 */

test.use({ screenshot: "on", trace: process.env.NV_QA_EVIDENCE ? "on" : "retain-on-failure" });

const LOCALES = ["ta", "hi", "en"] as const;

async function shot(page: Page, testInfo: TestInfo, name: string, fullPage = false) {
  await testInfo.attach(name, { body: await page.screenshot({ fullPage }), contentType: "image/png" });
}

/** Number of rendered text lines in an element (distinct line boxes of its text). */
async function lineCount(page: Page, selector: string): Promise<number[]> {
  return page.$$eval(selector, (elements) =>
    elements.map((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const tops = new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top / 4)));
      return tops.size;
    }),
  );
}

// ---------------------------------------------------------------------------------------
// BUG-11: browser zoom (67 %–200 %) on common screens, plus phone and tablet
// ---------------------------------------------------------------------------------------
const SCREENS = [
  { name: "laptop 1366×768", width: 1366, height: 657 },
  { name: "desktop 1920×1080", width: 1920, height: 969 },
] as const;
const ZOOMS = [0.67, 0.8, 1, 1.25, 2] as const;

async function welcomeAtZoom(browser: Browser, locale: Locale, width: number, height: number, zoom: number) {
  // Chrome zoom = a CSS viewport of (screen / zoom) at a device pixel ratio of zoom.
  const context = await browser.newContext({
    viewport: { width: Math.round(width / zoom), height: Math.round(height / zoom) },
    deviceScaleFactor: zoom,
  });
  const page = await context.newPage();
  await page.goto(`/?lang=${locale}`);
  await page.locator("html[data-nv-hydrated]").waitFor({ state: "attached" });
  await page.evaluate(() => document.fonts.ready);
  return { context, page };
}

test.describe("BUG-11 the Welcome choices keep a usable width at every zoom", () => {
  for (const locale of ["ta", "hi"] as const) {
    for (const screen of SCREENS) {
      test(`${locale} on ${screen.name} at 67–200 % zoom`, async ({ browser }, testInfo) => {
        const t = translator(locale);
        const failures: string[] = [];
        for (const zoom of ZOOMS) {
          const { context, page } = await welcomeAtZoom(browser, locale, screen.width, screen.height, zoom);
          const languages = page.locator("section[aria-labelledby='choose-language']");
          const width = (await languages.boundingBox())!.width;
          // The layout width (a classic scrollbar, as in headed Chrome on Windows, takes ~14 px).
          const viewport = await page.evaluate(() => document.documentElement.clientWidth);
          // At least 22 rem (or nearly the whole screen on a narrow one).
          const minimum = Math.min(352, viewport - 48);
          if (width < minimum) failures.push(`${zoom * 100}%: language list ${Math.round(width)}px wide (< ${minimum})`);
          const start = page.getByRole("button", { name: t("welcome.start") });
          const type = page.getByRole("button", { name: t("welcome.typeInstead") });
          for (const [name, button] of [["start", start], ["type", type]] as const) {
            const box = (await button.boundingBox())!;
            // Short labels (Hindi) make legitimately narrow buttons; wrapping is checked below.
            if (box.width < 120) failures.push(`${zoom * 100}%: ${name} button ${Math.round(box.width)}px wide`);
          }
          const lines = await lineCount(page, "main button span, main a[lang] span");
          if (lines.some((count) => count > 2)) failures.push(`${zoom * 100}%: a label wraps onto ${Math.max(...lines)} lines`);
          const report = await runDesignChecks(page);
          for (const key of ["horizontalOverflow", "clippedText", "overlappingText", "overlappingControls"] as const) {
            if (report[key].length) failures.push(`${zoom * 100}% ${key}: ${report[key].slice(0, 2).join("; ")}`);
          }
          await shot(page, testInfo, `welcome-${locale}-${screen.width}-zoom-${Math.round(zoom * 100)}`);
          await context.close();
        }
        expect(failures).toEqual([]);
      });
    }
  }

  for (const size of [
    { name: "phone", width: 360, height: 740 },
    { name: "tablet", width: 768, height: 1024 },
  ]) {
    test(`ta on a ${size.name} (${size.width}px) keeps one usable column`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto("/?lang=ta");
      await page.locator("html[data-nv-hydrated]").waitFor({ state: "attached" });
      const width = (await page.locator("section[aria-labelledby='choose-language']").boundingBox())!.width;
      const layoutWidth = await page.evaluate(() => document.documentElement.clientWidth);
      expect(width).toBeGreaterThanOrEqual(Math.min(352, layoutWidth - 48));
      const report = await runDesignChecks(page);
      expect([...report.horizontalOverflow, ...report.clippedText, ...report.overlappingText]).toEqual([]);
      await shot(page, testInfo, `welcome-ta-${size.name}`, true);
    });
  }
});

// ---------------------------------------------------------------------------------------
// BUG-12: the whole introduction fits a standard desktop viewport (100 % zoom)
// ---------------------------------------------------------------------------------------
const DESKTOPS = [
  { width: 1280, height: 720 },
  { width: 1366, height: 657 },
  { width: 1536, height: 730 },
  { width: 1920, height: 969 },
] as const;

test.describe("BUG-12 the Welcome introduction is visible without scrolling on desktop", () => {
  for (const locale of LOCALES) {
    test(`${locale}: headline, description, languages and actions above the fold`, async ({ page }, testInfo) => {
      const t = translator(locale);
      const failures: string[] = [];
      for (const size of DESKTOPS) {
        await page.setViewportSize(size);
        await page.goto(`/?lang=${locale}`);
        await page.locator("html[data-nv-hydrated]").waitFor({ state: "attached" });
        await page.evaluate(() => document.fonts.ready);
        const targets = {
          headline: page.locator("h1#promise"),
          description: page.locator("main p", { hasText: pack.topic[locale] }).first(),
          languages: page.locator("section[aria-labelledby='choose-language']"),
          start: page.getByRole("button", { name: t("welcome.start") }),
          type: page.getByRole("button", { name: t("welcome.typeInstead") }),
        };
        for (const [name, locator] of Object.entries(targets)) {
          const box = await locator.boundingBox();
          if (!box || box.y < 0 || box.y + box.height > size.height + 1) {
            failures.push(`${size.width}×${size.height}: ${name} bottom ${box ? Math.round(box.y + box.height) : "?"} > ${size.height}`);
          }
        }
        await shot(page, testInfo, `welcome-${locale}-${size.width}x${size.height}`);
      }
      expect(failures).toEqual([]);
    });
  }

  test("the Tamil description is kept word for word", async ({ page }) => {
    await page.goto("/?lang=ta");
    await expect(page.locator("main")).toContainText(
      "புதுமைப் பெண் திட்டம் பற்றித் தமிழ், இந்தி அல்லது ஆங்கிலத்தில் கேளுங்கள். NammaVazhi அதிகாரப்பூர்வ ஆதாரங்களிலிருந்து விளக்கி, உங்களுக்குப் புரிந்ததா என்று சரிபார்த்து, அடுத்த படிகளைச் சொல்லும்.",
    );
  });
});

// ---------------------------------------------------------------------------------------
// BUG-13: the microphone bar never covers a focused control or newly shown information
// ---------------------------------------------------------------------------------------
const BAR_VIEWPORTS = [
  { width: 390, height: 740 },
  { width: 390, height: 420 }, // keyboard open
  { width: 768, height: 1024 },
  { width: 1366, height: 657 },
] as const;

/** Tabs through the page; returns every focused control that the bar covers. */
async function coveredWhileTabbing(page: Page, presses = 70): Promise<string[]> {
  const covered: string[] = [];
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.locator("body").click({ position: { x: 1, y: 1 } }).catch(() => undefined);
  for (let i = 0; i < presses; i += 1) {
    await page.keyboard.press("Tab");
    const problem = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      const bar = document.querySelector("[data-nv-fixed='voice-bar']");
      if (!el || !bar || el === document.body || bar.contains(el) || !document.querySelector("main")?.contains(el)) return null;
      // A radio or checkbox is operated through its whole label row.
      const target = (el.closest("label") as HTMLElement | null) ?? el;
      const rect = target.getBoundingClientRect();
      const barRect = bar.getBoundingClientRect();
      const overlap = rect.bottom > barRect.top + 1 && rect.top < barRect.bottom - 1;
      const outside = rect.top < 0 || rect.bottom > window.innerHeight + 1;
      return overlap || outside ? `${el.tagName}:${(target.textContent ?? "").trim().slice(0, 24)} (${Math.round(rect.top)}–${Math.round(rect.bottom)}, bar ${Math.round(barRect.top)})` : null;
    });
    if (problem) covered.push(problem);
  }
  return [...new Set(covered)];
}

test.describe("BUG-13 the microphone bar never covers focused controls", () => {
  for (const stage of ["details", "explain", "teach", "act"] as const satisfies readonly SeedStage[]) {
    test(`${stage} (ta) at phone, keyboard-open, tablet and laptop sizes`, async ({ page }, testInfo) => {
      const failures: string[] = [];
      for (const size of BAR_VIEWPORTS) {
        await page.setViewportSize(size);
        if (size === BAR_VIEWPORTS[0]) await openAt(page, "ta", stage);
        else await page.reload();
        await page.locator("html[data-nv-hydrated]").waitFor({ state: "attached" });
        const covered = await coveredWhileTabbing(page);
        if (covered.length) {
          failures.push(`${size.width}×${size.height}: ${covered.slice(0, 4).join("; ")}`);
          await shot(page, testInfo, `DEFECT-${stage}-${size.width}x${size.height}`);
        }
      }
      expect(failures).toEqual([]);
    });
  }

  for (const size of [BAR_VIEWPORTS[0], BAR_VIEWPORTS[1]]) {
    test(`the intake result and its button come into view when the last answer is chosen (${size.width}×${size.height})`, async ({ page }, testInfo) => {
      await page.setViewportSize(size);
      await openAt(page, "ta", "details");
      const t = translator("ta");
      for (const question of pack.intake) {
        await page.getByRole("group", { name: question.question.ta }).getByText(question.options[0]!.label.ta, { exact: true }).click();
      }
      const button = page.getByRole("button", { name: t("journey.details.explain") });
      await expect(button).toBeVisible();
      await expect
        .poll(async () =>
          page.evaluate(() => {
            const bar = document.querySelector("[data-nv-fixed='voice-bar']")!.getBoundingClientRect();
            const target = [...document.querySelectorAll("main button")].find((b) => b.textContent?.includes("விளக்குங்கள்"));
            const rect = target!.getBoundingClientRect();
            return rect.top >= 0 && rect.bottom <= bar.top + 1;
          }),
        )
        .toBe(true);
      await shot(page, testInfo, `details-result-${size.width}x${size.height}`);
    });
  }
});

// ---------------------------------------------------------------------------------------
// BUG-14: forward navigation starts at the top of the new screen, with focus on its heading
// ---------------------------------------------------------------------------------------
test.describe("BUG-14 each new stage opens at its top", () => {
  for (const size of [
    { width: 390, height: 740 },
    { width: 1366, height: 657 },
  ]) {
    test(`Welcome → Ask → Topic → Intake → Explain → Teach-back → Act (en, ${size.width}px)`, async ({ page }, testInfo) => {
      await page.setViewportSize(size);
      const t = translator("en");
      await page.goto("/?lang=en");
      await page.locator("html[data-nv-hydrated]").waitFor({ state: "attached" });
      const atTop = async (label: string, headingName: string | RegExp) => {
        const h1 = page.getByRole("heading", { level: 1, name: headingName });
        await expect(h1, label).toBeVisible();
        await expect.poll(() => page.evaluate(() => window.scrollY), { message: `${label}: scrollY` }).toBeLessThanOrEqual(1);
        const box = (await h1.boundingBox())!;
        expect(box.y, `${label}: heading below the top bar`).toBeGreaterThanOrEqual(0);
        await shot(page, testInfo, `stage-${label}-${size.width}`);
      };
      const toBottom = () => page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const headingFocused = (label: string) =>
        expect.poll(() => page.evaluate(() => document.activeElement?.tagName), { message: `${label}: focus on the heading` }).toBe("H1");

      await toBottom();
      await page.getByRole("button", { name: t("welcome.typeInstead") }).click();
      await atTop("ask", t("journey.ask.title"));
      // Typing: focus stays in the text field on purpose.
      await expect(page.getByRole("textbox", { name: t("composer.label") })).toBeFocused();
      await page.getByRole("textbox", { name: t("composer.label") }).fill(pack.demoTranscripts.intake.en);
      await page.keyboard.press("Enter");
      // Topic (a decision screen): opens at its top, then (owner's BUG-01, 30 Nov) only as far
      // as needed for both decision buttons to clear the voice bar.
      await expect(page.locator("main [data-scope]")).toBeVisible();
      await expect
        .poll(() =>
          page.evaluate(() => {
            const bar = document.querySelector("[data-nv-fixed='voice-bar']")!.getBoundingClientRect().top;
            const top = document.querySelector("[data-nv-fixed='top-bar']")!.getBoundingClientRect().bottom;
            const buttons = [...document.querySelectorAll("main [data-stage-actions] button")].map((b) => b.getBoundingClientRect());
            const needed = Math.max(...buttons.map((r) => r.bottom)) - (bar - 16);
            return buttons.length === 2 && buttons.every((r) => r.top >= top && r.bottom <= bar - 12) && needed <= 1;
          }),
        )
        .toBe(true);
      await shot(page, testInfo, `stage-topic-${size.width}`);

      await toBottom();
      await page.getByRole("button", { name: t("journey.topic.continue") }).click();
      await atTop("details", t("journey.details.title"));
      await headingFocused("details");
      for (const question of pack.intake) {
        await page.getByRole("group", { name: question.question.en }).getByText(question.options[0]!.label.en, { exact: true }).click();
      }
      await toBottom();
      await page.getByRole("button", { name: t("journey.details.explain") }).click();
      await atTop("explain", t("journey.explain.title", { topic: pack.topic.en }));
      await headingFocused("explain");

      await toBottom();
      await page.getByRole("button", { name: t("explain.ready") }).click();
      await atTop("teach", pack.teachBack.question.en);
      await headingFocused("teach");
      await page.getByRole("button", { name: t("voice.type"), exact: true }).click();
      await page.getByRole("textbox", { name: t("composer.labelAnswer") }).fill(pack.demoTranscripts.teachBack[1]!.en);
      await page.keyboard.press("Enter");
      await expect(page.locator("[data-verdict-result]")).toHaveAttribute("data-verdict-result", "UNDERSTOOD");
      await toBottom();
      await page.getByRole("button", { name: t("teach.goToSteps") }).click();
      await atTop("act", t("summary.title"));
      await headingFocused("act");

      // A refresh restores the same stage (and does not force focus anywhere).
      await page.reload();
      await page.locator("html[data-nv-hydrated]").waitFor({ state: "attached" });
      await expect(page.getByRole("heading", { level: 1, name: t("summary.title") })).toBeVisible();
    });
  }
});

// ---------------------------------------------------------------------------------------
// BUG-15: the Tamil transcript check and its yellow details panel
// ---------------------------------------------------------------------------------------
test.describe("BUG-15 Tamil transcript confirmation panel", () => {
  for (const width of [320, 390, 1280]) {
    test(`the details heading sits inside its border, nothing clipped (${width}px)`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: width >= 1024 ? 800 : 740 });
      await instrumentVoice(page);
      await openAt(page, "ta", "teach");
      await mic(page).click();
      await expectVoiceState(page, "recording");
      await expect.poll(async () => (await probe(page)).maxLevel, { timeout: 15_000 }).toBeGreaterThan(0.2);
      await page.waitForTimeout(800);
      await mic(page).click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      // The live transcript wrote the amount as digits ("₹1000"); the simulated one uses words,
      // so correct it the way a user would, which brings up the yellow details panel.
      await dialog.getByRole("button", { name: translator("ta")("review.edit") }).click();
      await dialog.getByRole("textbox").fill("பிரைவேட் ஸ்கூல்ல படிச்ச பொண்ணுங்களுக்கும் மாசம் ₹1000 கிடைக்கும்.");
      const panel = dialog.locator("fieldset");
      await expect(panel).toBeVisible();
      const geometry = await panel.evaluate((fieldset) => {
        const legend = fieldset.querySelector("legend")!;
        const f = fieldset.getBoundingClientRect();
        const l = legend.getBoundingClientRect();
        const border = parseFloat(getComputedStyle(fieldset).borderTopWidth);
        return { legendTop: l.top, borderBottom: f.top + border, legendLeft: l.left, fieldsetLeft: f.left };
      });
      // The heading (with its vowel marks) starts below the top border, not on it.
      expect(geometry.legendTop).toBeGreaterThanOrEqual(geometry.borderBottom + 2);
      const report = await runDesignChecks(page);
      expect([...report.clippedText, ...report.clipRiskForIndic, ...report.tightIndicLeading, ...report.overlappingText, ...report.horizontalOverflow]).toEqual([]);
      await shot(page, testInfo, `review-ta-${width}`);
    });
  }
});

// ---------------------------------------------------------------------------------------
// Out-of-scope questions never receive Tamil Nadu eligibility advice
// ---------------------------------------------------------------------------------------
const OUT_OF_SCOPE: ReadonlyArray<{ locale: Locale; text: string; kind: "otherRegion" | "otherScheme" }> = [
  { locale: "en", text: "My daughter is joining college in Karnataka. Is there any scholarship for her?", kind: "otherRegion" },
  { locale: "en", text: "We live in Kerala. Can my daughter get help for college fees?", kind: "otherRegion" },
  { locale: "hi", text: "मेरी बेटी महाराष्ट्र में कॉलेज जा रही है। क्या उसे कोई छात्रवृत्ति मिलेगी?", kind: "otherRegion" },
  { locale: "ta", text: "என் பொண்ணு கர்நாடகாவுல காலேஜ் சேரப்போறா. ஏதாவது உதவித்தொகை கிடைக்குமா?", kind: "otherRegion" },
  { locale: "en", text: "Can my daughter get the Kanyashree scholarship for college?", kind: "otherScheme" },
];

test.describe("OUT-OF-SCOPE states and schemes", () => {
  for (const item of OUT_OF_SCOPE) {
    test(`${item.kind} (${item.locale}): "${item.text.slice(0, 40)}…"`, async ({ page }, testInfo) => {
      const t = translator(item.locale);
      await page.goto(`/?lang=${item.locale}`);
      await page.locator("html[data-nv-hydrated]").waitFor({ state: "attached" });
      await page.getByRole("button", { name: t("welcome.typeInstead") }).click();
      await page.getByRole("textbox", { name: t("composer.label") }).fill(item.text);
      await page.keyboard.press("Enter");
      const main = page.locator("main");
      await expect(main.locator("[data-scope]")).toHaveAttribute("data-scope", item.kind);
      await expect(main).toContainText(t(item.kind === "otherRegion" ? "journey.scope.otherRegion" : "journey.scope.otherScheme"));
      await expect(main).toContainText(t("journey.scope.where"));
      // No path into the Tamil Nadu eligibility questions, and no Tamil Nadu advice shown.
      await expect(page.getByRole("button", { name: t("journey.topic.continue") })).toHaveCount(0);
      await expect(main).not.toContainText(t("journey.topic.matched", { topic: pack.topic[item.locale] }));
      await expect(main).not.toContainText(pack.summary[item.locale]);
      // The user can ask again.
      await page.getByRole("button", { name: t("journey.topic.askAgain") }).click();
      await expect(page.getByRole("heading", { level: 1, name: t("journey.ask.title") })).toBeVisible();
      await shot(page, testInfo, `scope-${item.kind}-${item.locale}`);
    });
  }

  test("an in-scope Tamil Nadu question still reaches the eligibility questions", async ({ page }) => {
    const t = translator("ta");
    await page.goto("/?lang=ta");
    await page.locator("html[data-nv-hydrated]").waitFor({ state: "attached" });
    await page.getByRole("button", { name: t("welcome.typeInstead") }).click();
    await page.getByRole("textbox", { name: t("composer.label") }).fill(pack.demoTranscripts.intake.ta);
    await page.keyboard.press("Enter");
    await expect(page.locator("main [data-scope]")).toHaveAttribute("data-scope", "inScope");
    await page.getByRole("button", { name: t("journey.topic.continue") }).click();
    await expect(page.getByRole("heading", { level: 1, name: t("journey.details.title") })).toBeVisible();
  });
});
