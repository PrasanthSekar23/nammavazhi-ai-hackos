import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { translator } from "../../src/core/i18n";
import { pudhumaiPenn as pack } from "../../src/content/pudhumai-penn";
import { SYNTHETIC_TONE_WAV } from "./audio-fixtures";
import { runDesignChecks } from "./helpers/design-checks";
import { openAt, type SeedStage } from "./helpers/seed";

/*
 * Final release-blocking UI gate (30 Nov 2026): UI-01 … UI-07 from the owner's manual test.
 * Real scrollbars are shown (as in the owner's Chrome on Windows): headless Chrome hides
 * them by default, which hid layout problems from earlier tests. DEMO mode only.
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

const LOCALES = ["ta", "hi", "en"] as const;
const BAR = "[data-nv-fixed='voice-bar']";

async function shot(page: Page, testInfo: TestInfo, name: string) {
  await testInfo.attach(name, { body: await page.screenshot(), contentType: "image/png" });
}

async function hydrated(page: Page) {
  await page.locator("html[data-nv-hydrated]").waitFor({ state: "attached" });
  await page.evaluate(() => document.fonts.ready);
}

// ---------------------------------------------------------------------------------------
// UI-01: the Welcome kolam draws slowly enough to be seen; reduced motion shows it complete
// ---------------------------------------------------------------------------------------
test.describe("UI-01 Welcome kolam reveal", () => {
  /** End of the last strand or dot animation, in ms (delay + duration). */
  const revealEnd = (page: Page) =>
    page.evaluate(() => {
      const ms = (value: string) => Math.max(...value.split(",").map((v) => (v.trim().endsWith("ms") ? parseFloat(v) : parseFloat(v) * 1000)));
      const parts = [...document.querySelectorAll("main [data-kolam='lattice'] path, main [data-kolam='lattice'] circle")];
      return Math.max(...parts.map((el) => ms(getComputedStyle(el).animationDelay) + ms(getComputedStyle(el).animationDuration)));
    });

  test("the reveal takes several seconds, and the content is usable at once", async ({ page }, testInfo) => {
    await page.goto("/?lang=ta");
    await hydrated(page);
    const end = await revealEnd(page);
    expect(end).toBeGreaterThanOrEqual(3_000);
    expect(end).toBeLessThanOrEqual(6_000);
    // Nothing waits for the animation: the actions work immediately.
    await expect(page.getByRole("button", { name: translator("ta")("welcome.start") })).toBeEnabled();
    await page.waitForTimeout(1_200);
    await shot(page, testInfo, "kolam-mid-reveal");
    await page.waitForTimeout(end);
    // The completed kolam stays: every strand fully drawn and every dot visible.
    const done = await page.evaluate(() => {
      const strands = [...document.querySelectorAll<SVGPathElement>("main [data-kolam='lattice'] path")];
      const dots = [...document.querySelectorAll<SVGCircleElement>("main [data-kolam='lattice'] circle")];
      return {
        strands: strands.every((s) => Math.abs(parseFloat(getComputedStyle(s).strokeDashoffset)) < 0.01),
        dots: dots.every((d) => parseFloat(getComputedStyle(d).opacity) > 0.99),
      };
    });
    expect(done).toEqual({ strands: true, dots: true });
    await shot(page, testInfo, "kolam-complete");
  });

  test("reduced motion: no animation, the kolam is shown complete", async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: "reduce" });
    const page = await context.newPage();
    await page.goto("/?lang=ta");
    await hydrated(page);
    const state = await page.evaluate(() => {
      const strands = [...document.querySelectorAll<SVGPathElement>("main [data-kolam='lattice'] path")];
      return {
        animated: strands.some((s) => getComputedStyle(s).animationName !== "none"),
        drawn: strands.every((s) => Math.abs(parseFloat(getComputedStyle(s).strokeDashoffset)) < 0.01),
      };
    });
    expect(state).toEqual({ animated: false, drawn: true });
    await context.close();
  });
});

// ---------------------------------------------------------------------------------------
// UI-02: the blue Welcome band reaches the bottom; no horizontal overflow (real scrollbars)
// ---------------------------------------------------------------------------------------
test.describe("UI-02 Welcome band and page width", () => {
  for (const locale of LOCALES) {
    test(`${locale}: desktop band fills to the bottom; no horizontal scroll at any width`, async ({ page }, testInfo) => {
      const failures: string[] = [];
      for (const size of [
        { width: 1280, height: 720 },
        { width: 1366, height: 657 },
        { width: 1536, height: 730 },
        { width: 1920, height: 969 },
        { width: 768, height: 1024 },
        { width: 390, height: 844 },
      ]) {
        await page.setViewportSize(size);
        await page.goto(`/?lang=${locale}`);
        await hydrated(page);
        for (const scrollbar of ["auto", "scroll"] as const) {
          // "scroll" forces a vertical scrollbar, as when the page is 1 px taller than the window.
          const m = await page.evaluate((overflow) => {
            document.documentElement.style.overflowY = overflow;
            const d = document.documentElement;
            const hero = document.querySelector("#promise")!.closest("section")!.getBoundingClientRect();
            const welcome = document.querySelector("#promise")!.closest("section")!.parentElement!.getBoundingClientRect();
            return { sw: d.scrollWidth, cw: d.clientWidth, heroBottom: hero.bottom + scrollY, welcomeBottom: welcome.bottom + scrollY, pageBottom: d.scrollHeight };
          }, scrollbar);
          if (m.sw > m.cw) failures.push(`${size.width}×${size.height} (${scrollbar}): page ${m.sw}px wide in ${m.cw}px`);
          if (size.width >= 1024 && Math.abs(m.heroBottom - m.pageBottom) > 1) {
            failures.push(`${size.width}×${size.height} (${scrollbar}): blue band ends at ${Math.round(m.heroBottom)}, page at ${m.pageBottom}`);
          }
        }
        await page.evaluate(() => (document.documentElement.style.overflowY = ""));
        await testInfo.attach(`welcome-${locale}-${size.width}x${size.height}`, { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
      }
      expect(failures).toEqual([]);
    });
  }
});

// ---------------------------------------------------------------------------------------
// UI-03: the voice bar never hides an action: each one can be scrolled fully above the bar
// and clicked (mouse), tapped (touch) or focused (keyboard); focusing the bar never scrolls
// ---------------------------------------------------------------------------------------
type Screen = { name: string; open: (page: Page) => Promise<void> };
const SCREENS: Screen[] = [
  {
    name: "intake",
    open: async (page) => {
      await openAt(page, "ta", "details");
      for (const question of pack.intake) {
        await page.getByRole("group", { name: question.question.ta }).getByText(question.options[0]!.label.ta, { exact: true }).click();
      }
    },
  },
  { name: "explain", open: (page) => openAt(page, "ta", "explain") },
  { name: "teach-back", open: (page) => openAt(page, "ta", "teach", { attempts: true }) },
  { name: "action", open: (page) => openAt(page, "ta", "act") },
  {
    name: "unsupported scope",
    open: async (page) => {
      const t = translator("ta");
      await page.goto("/?lang=ta");
      await hydrated(page);
      await page.getByRole("button", { name: t("welcome.typeInstead") }).click();
      await page.getByRole("textbox", { name: t("composer.label") }).fill("என் பொண்ணு கர்நாடகாவுல காலேஜ் சேரப்போறா. ஏதாவது உதவித்தொகை கிடைக்குமா?");
      await page.keyboard.press("Enter");
      await expect(page.locator("main [data-scope='otherRegion']")).toBeVisible();
    },
  },
];
const SIZES = [
  { width: 390, height: 740 },
  { width: 390, height: 500 },
  { width: 768, height: 1024 },
  { width: 1366, height: 657 },
] as const;

/** Every action control in main that cannot be brought fully above the bar and clicked. */
async function unreachableActions(page: Page): Promise<string[]> {
  const count = await page.locator("main button:visible, main a[href]:visible, main label:visible").count();
  const problems: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const problem = await page.locator("main button:visible, main a[href]:visible, main label:visible").nth(i).evaluate((el, barSelector) => {
      el.scrollIntoView({ block: "nearest", behavior: "instant" });
      const rect = el.getBoundingClientRect();
      const bar = document.querySelector(barSelector)!.getBoundingClientRect();
      const top = document.querySelector("[data-nv-fixed='top-bar']")!.getBoundingClientRect().bottom;
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const hit = document.elementFromPoint(x, y);
      const name = (el.textContent ?? "").trim().slice(0, 28);
      if (rect.bottom > bar.top + 1) return `"${name}" bottom ${Math.round(rect.bottom)} under bar ${Math.round(bar.top)}`;
      if (rect.top < top - 1) return `"${name}" top ${Math.round(rect.top)} under top bar ${Math.round(top)}`;
      if (!hit || !(el === hit || el.contains(hit))) return `"${name}" not clickable at its centre`;
      return null;
    }, BAR);
    if (problem) problems.push(problem);
  }
  return problems;
}

test.describe("UI-03 the voice bar never hides an action", () => {
  for (const screen of SCREENS) {
    test(`${screen.name}: every action can be scrolled above the bar and clicked`, async ({ page }, testInfo) => {
      const failures: string[] = [];
      for (const size of SIZES) {
        await page.setViewportSize(size);
        if (size === SIZES[0]) await screen.open(page);
        const problems = await unreachableActions(page);
        if (problems.length) {
          failures.push(`${size.width}×${size.height}: ${problems.slice(0, 3).join("; ")}`);
          await shot(page, testInfo, `DEFECT-${screen.name}-${size.width}x${size.height}`);
        }
      }
      expect(failures).toEqual([]);
    });
  }

  test("mouse: scrolling to the end puts the last action above the bar, and a real click works (intake, 1366×657)", async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 657 });
    await SCREENS[0]!.open(page);
    await page.mouse.move(400, 300);
    await page.mouse.wheel(0, 5_000);
    const button = page.getByRole("button", { name: translator("ta")("journey.details.explain") });
    const box = (await button.boundingBox())!;
    const barTop = await page.evaluate((s) => document.querySelector(s)!.getBoundingClientRect().top, BAR);
    expect(box.y + box.height).toBeLessThanOrEqual(barTop);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page.getByRole("heading", { level: 1, name: translator("ta")("journey.explain.title", { topic: pack.topic.ta }) })).toBeVisible();
  });

  test("touch: the last action can be tapped after scrolling (action screen, 390×740)", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    await openAt(page, "en", "act");
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const t = translator("en");
    const restart = page.getByRole("button", { name: t("journey.act.restart") });
    const box = (await restart.boundingBox())!;
    const barTop = await page.evaluate((s) => document.querySelector(s)!.getBoundingClientRect().top, BAR);
    expect(box.y + box.height).toBeLessThanOrEqual(barTop);
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page.getByRole("button", { name: t("welcome.start") })).toBeVisible();
    await context.close();
  });

  for (const size of [
    { width: 390, height: 740 },
    { width: 1366, height: 657 },
  ]) {
    test(`opening the text field does not scroll the page (${size.width}px)`, async ({ page }) => {
      await page.setViewportSize(size);
      await openAt(page, "ta", "details");
      await page.evaluate(() => window.scrollTo(0, 120));
      const before = await page.evaluate(() => window.scrollY);
      await page.getByRole("button", { name: translator("ta")("voice.type"), exact: true }).click();
      await expect(page.getByRole("textbox", { name: translator("ta")("composer.label") })).toBeFocused();
      await page.waitForTimeout(300);
      expect(await page.evaluate(() => window.scrollY)).toBe(before);
    });
  }
});

// ---------------------------------------------------------------------------------------
// UI-04: a new answer or verdict is brought into view; focus and announcements are kept
// ---------------------------------------------------------------------------------------
test.describe("UI-04 new answers come into view", () => {
  for (const size of [
    { width: 390, height: 740 },
    { width: 1366, height: 657 },
  ]) {
    test(`a typed teach-back answer and its verdict are scrolled into view; focus stays in the text field (${size.width}px)`, async ({ page }, testInfo) => {
      await page.setViewportSize(size);
      const t = translator("en");
      await openAt(page, "en", "teach");
      await page.getByRole("button", { name: t("voice.type"), exact: true }).click();
      const field = page.getByRole("textbox", { name: t("composer.labelAnswer") });
      await field.fill(pack.demoTranscripts.teachBack[0]!.en);
      await page.keyboard.press("Enter");
      const verdict = page.locator("[data-verdict-result]");
      await expect(verdict).toHaveAttribute("data-verdict-result", "MISUNDERSTOOD");
      await expect
        .poll(async () =>
          verdict.evaluate((el, barSelector) => {
            const rect = el.getBoundingClientRect();
            const top = document.querySelector("[data-nv-fixed='top-bar']")!.getBoundingClientRect().bottom;
            const bar = document.querySelector(barSelector)!.getBoundingClientRect().top;
            return rect.top >= top - 1 && rect.top < bar - 40;
          }, BAR),
        )
        .toBe(true);
      await expect(field).toBeFocused();
      // Screen readers hear the verdict.
      await expect(page.getByRole("status").filter({ hasText: t("verdict.misunderstood.title") })).toHaveCount(1);
      await shot(page, testInfo, `verdict-in-view-${size.width}`);
    });
  }

  test("a source anchor scrolls to the sources, and browser Back returns to where she was, on the same screen", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 740 });
    const t = translator("en");
    await openAt(page, "en", "explain");
    const link = page.getByRole("link", { name: t("explain.sources") });
    await link.scrollIntoViewIfNeeded();
    const before = await page.evaluate(() => window.scrollY);
    await link.click();
    await expect(page.locator("#facts-title")).toBeInViewport();
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(before + 100);
    await page.goBack();
    await expect(page.getByRole("heading", { level: 1, name: t("journey.explain.title", { topic: pack.topic.en }) })).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThanOrEqual(before - 2);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThanOrEqual(before + 2);
  });
});

// ---------------------------------------------------------------------------------------
// UI-05: a compact voice bar with comfortable targets
// ---------------------------------------------------------------------------------------
test.describe("UI-05 voice bar size", () => {
  for (const size of [
    { width: 390, height: 740, voice: 92, compose: 90, band: 92 },
    { width: 1366, height: 657, voice: 92, compose: 90, band: 108 },
  ]) {
    test(`bar heights and targets at ${size.width}px`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      await openAt(page, "ta", "explain");
      const measure = () =>
        page.evaluate((s) => {
          const bar = document.querySelector(s)!;
          let band: Element | null = bar.parentElement;
          while (band && getComputedStyle(band).display === "contents") band = band.parentElement;
          const sizes = [...bar.querySelectorAll("button, input")].map((el) => {
            const r = el.getBoundingClientRect();
            return { w: r.width, h: r.height };
          });
          return { bar: bar.getBoundingClientRect().height, band: band!.getBoundingClientRect().height, smallest: Math.min(...sizes.map((r) => Math.min(r.w, r.h))) };
        }, BAR);
      const voice = await measure();
      await shot(page, testInfo, `bar-voice-${size.width}`);
      await page.getByRole("button", { name: translator("ta")("voice.type"), exact: true }).click();
      const compose = await measure();
      await shot(page, testInfo, `bar-compose-${size.width}`);
      expect(voice.bar).toBeLessThanOrEqual(size.voice);
      expect(voice.band).toBeLessThanOrEqual(size.band);
      expect(compose.bar).toBeLessThanOrEqual(size.compose);
      // Comfortable targets stay: at least 44 × 44 px for every control in the bar.
      expect(voice.smallest).toBeGreaterThanOrEqual(44);
      expect(compose.smallest).toBeGreaterThanOrEqual(44);
      // The text field's label sits inside the bar, not on its edge.
      const label = await page.evaluate((s) => {
        const bar = document.querySelector(s)!.getBoundingClientRect();
        const text = document.querySelector(`${s} label`)!.getBoundingClientRect();
        return text.top - bar.top;
      }, BAR);
      expect(label).toBeGreaterThanOrEqual(4);
    });
  }
});

// ---------------------------------------------------------------------------------------
// UI-06: "prepared" (her checklist) is separate from "verified" (official source)
// ---------------------------------------------------------------------------------------
test.describe("UI-06 document prepared versus verified", () => {
  for (const locale of LOCALES) {
    test(`ticking a document shows it prepared and never verified (${locale})`, async ({ page }, testInfo) => {
      const t = translator(locale);
      await openAt(page, locale, "act");
      const row = page.locator("section[aria-labelledby='documents-title'] li").first();
      const box = row.getByRole("checkbox");
      await expect(row).toContainText(t("journey.doc.notPrepared"));
      await expect(row).toContainText(t("journey.doc.official"));
      await box.check();
      await expect(row).toContainText(t("journey.doc.prepared"));
      await expect(row).toContainText(t("journey.badge.unverified"));
      const rowText = (await row.innerText()).split(t("journey.badge.unverified")).join("");
      expect(rowText).not.toContain(t("journey.badge.verified"));
      // Screen readers get both statuses with the checkbox.
      await expect(box).toHaveAccessibleDescription(new RegExp(`${t("journey.doc.prepared")}.*${t("journey.badge.unverified")}`));
      await shot(page, testInfo, `documents-${locale}`);
    });
  }
});

// ---------------------------------------------------------------------------------------
// UI-07: eligibility questions have clear space between question and choices
// ---------------------------------------------------------------------------------------
test.describe("UI-07 eligibility question spacing", () => {
  for (const locale of ["ta", "hi"] as const) {
    for (const width of [320, 390, 1366]) {
      test(`${locale} at ${width}px: question, choices and the next question are clearly separated`, async ({ page }, testInfo) => {
        await page.setViewportSize({ width, height: 800 });
        await openAt(page, locale, "details" as SeedStage);
        const gaps = await page.evaluate(() =>
          [...document.querySelectorAll("main fieldset")].map((fieldset) => {
            const legend = fieldset.querySelector("legend")!.getBoundingClientRect();
            const firstOption = fieldset.querySelector("label")!.getBoundingClientRect();
            const next = fieldset.nextElementSibling?.matches("fieldset") ? fieldset.nextElementSibling.getBoundingClientRect() : null;
            return { questionToChoices: firstOption.top - legend.bottom, toNextQuestion: next ? next.top - fieldset.getBoundingClientRect().bottom : null };
          }),
        );
        for (const gap of gaps) {
          expect(gap.questionToChoices).toBeGreaterThanOrEqual(12);
          if (gap.toNextQuestion !== null) expect(gap.toNextQuestion).toBeGreaterThanOrEqual(24);
        }
        const report = await runDesignChecks(page);
        expect([...report.clippedText, ...report.clipRiskForIndic, ...report.overlappingText, ...report.horizontalOverflow]).toEqual([]);
        await shot(page, testInfo, `questions-${locale}-${width}`);
      });
    }
  }
});
