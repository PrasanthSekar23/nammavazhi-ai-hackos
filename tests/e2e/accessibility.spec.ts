import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { instrumentVoice, mic, openScreen, recordByTap } from "./helpers/voice";

/*
 * Automated accessibility checks with axe-core (WCAG 2.0, 2.1 and 2.2 A/AA rules), in
 * every language, including the Voice Lab's dialog, errors and typing mode, and in
 * forced-colours mode (Windows High Contrast). Automated rules find only part of the
 * problems: manual screen-reader passes are still required (see the manual test guide).
 */

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"];

// An axe scan of a long page takes several seconds; allow for a busy machine.
test.describe.configure({ timeout: 120_000 });

async function axeViolations(page: Page, disabledRules: readonly string[] = []) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).disableRules([...disabledRules]).analyze();
  return results.violations.map(
    (violation) =>
      `${violation.id} (${violation.impact}): ${violation.help} — ${violation.nodes
        .slice(0, 3)
        .map((node) => node.target.join(" "))
        .join(" | ")}`,
  );
}

const LOCALES = ["ta", "hi", "en"] as const;
const SCREENS = ["welcome", "conversation", "teach-back", "summary"] as const;

test.describe("axe: every screen in every language", () => {
  for (const screen of SCREENS) {
    for (const locale of LOCALES) {
      test(`${screen} (${locale})`, async ({ page }) => {
        await openScreen(page, `/design/screens/${screen}?lang=${locale}&freeze=1`);
        expect(await axeViolations(page)).toEqual([]);
      });
    }
  }

  // Round 2: the home page is the journey (welcome screen in each language).
  for (const locale of LOCALES) {
    test(`journey welcome (${locale})`, async ({ page }) => {
      await page.goto(`/?lang=${locale}`);
      await page.locator("html[data-nv-hydrated]").waitFor({ state: "attached" });
      expect(await axeViolations(page)).toEqual([]);
    });
  }
});

test.describe("axe: Voice Lab states", () => {
  for (const [name, query] of [
    ["mic denied", "state=error&error=micDenied"],
    ["upload rejected", "state=error&error=uploadFailed"],
    ["too quiet", "state=tooQuiet"],
    ["recording", "state=recording"],
    ["processing", "state=processing"],
    ["demo playback", "state=speaking"],
    ["typing", "mode=compose"],
  ] as const) {
    for (const locale of ["ta", "en"] as const) {
      test(`${name} (${locale})`, async ({ page }) => {
        await openScreen(page, `/design/screens/conversation?lang=${locale}&${query}&freeze=1`);
        expect(await axeViolations(page)).toEqual([]);
      });
    }
  }

  for (const locale of LOCALES) {
    test(`transcript check dialog with critical details (${locale})`, async ({ page }) => {
      await instrumentVoice(page);
      await openScreen(page, `/design/screens/conversation?lang=${locale}`);
      await recordByTap(page, 800);
      await expect(page.getByRole("dialog")).toBeVisible();
      expect(await axeViolations(page)).toEqual([]);
      // With the editing field open and a validation message shown.
      await page.getByRole("dialog").locator("[data-nv-confirm]").click();
      await page.getByRole("dialog").locator("textarea, button").first().focus();
      expect(await axeViolations(page)).toEqual([]);
    });
  }

  test("confirmed answers list (hi)", async ({ page }) => {
    await instrumentVoice(page);
    await openScreen(page, "/design/screens/teach-back?lang=hi&verdict=UNCLEAR");
    await recordByTap(page, 800);
    await page.getByRole("dialog").getByRole("button", { name: "पुष्टि करें" }).click();
    await expect(page.locator("[data-nv-answer]")).toHaveCount(1);
    expect(await axeViolations(page)).toEqual([]);
  });
});

test.describe("forced colours (Windows High Contrast)", () => {
  test.use({ colorScheme: "dark" });

  for (const query of ["", "&mode=compose", "&state=recording"]) {
    test(`controls keep visible boundaries${query || " (idle)"}`, async ({ page }) => {
      await page.emulateMedia({ forcedColors: "active" });
      await openScreen(page, `/design/screens/conversation?lang=ta${query}&freeze=1`);
      const borderless = await page.evaluate(() => {
        const selectors = ["[data-nv-fixed='voice-bar'] button", "[data-nv-fixed='voice-bar'] input", "main a[class], main button"];
        const problems: string[] = [];
        for (const selector of selectors) {
          for (const element of document.querySelectorAll<HTMLElement>(selector)) {
            const style = getComputedStyle(element);
            const rect = element.getBoundingClientRect();
            if (rect.width === 0 || style.visibility === "hidden") continue;
            // The mic's visible boundary is its disc; the ring is decoration.
            const target = element.matches("[data-nv-mic]") ? element.querySelector<HTMLElement>("[data-disc-state]") ?? element : element;
            const own = getComputedStyle(target);
            const hasBorder = parseFloat(own.borderTopWidth) > 0 && own.borderTopStyle !== "none";
            const hasOutline = own.outlineStyle !== "none" && parseFloat(own.outlineWidth) > 0;
            // Links styled as text are recognisable by their text colour (LinkText) and need no border.
            const textLink = element.tagName === "A" && own.backgroundColor === "rgba(0, 0, 0, 0)";
            if (!hasBorder && !hasOutline && !textLink) {
              problems.push(`${element.tagName.toLowerCase()} "${(element.getAttribute("aria-label") ?? element.textContent ?? "").trim().slice(0, 30)}"`);
            }
          }
        }
        return problems;
      });
      expect(borderless).toEqual([]);
      // axe-core does not model forced colours: it pairs the author's text colour with the
      // forced background (e.g. #161A33 on black) although the browser renders the user's
      // system colours. Contrast there is the user's chosen palette, so only that rule is off.
      expect(await axeViolations(page, ["color-contrast"])).toEqual([]);
    });
  }

  test("the focus indicator stays visible on the mic", async ({ page }) => {
    await page.emulateMedia({ forcedColors: "active" });
    await openScreen(page, "/design/screens/conversation?lang=en&freeze=1");
    await mic(page).focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    const outline = await mic(page).evaluate((element) => {
      const style = getComputedStyle(element);
      return { style: style.outlineStyle, width: parseFloat(style.outlineWidth) };
    });
    expect(outline.style).not.toBe("none");
    expect(outline.width).toBeGreaterThanOrEqual(2);
  });
});

test.describe("axe: the journey (Round 2, demo mode)", () => {
  test("ask, topic, intake questions and explanation (ta)", async ({ page }) => {
    await instrumentVoice(page);
    await page.goto("/?lang=ta");
    await page.locator("html[data-nv-hydrated]").waitFor({ state: "attached" });
    await page.getByRole("button", { name: "தட்டச்சு செய்யுங்கள்" }).click();
    await page.getByRole("textbox").fill("என் மகளின் காலேஜ் படிப்புக்கு உதவி கிடைக்குமா?");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "ஆம், தொடருங்கள்" })).toBeVisible();
    expect(await axeViolations(page)).toEqual([]);
    await page.getByRole("button", { name: "ஆம், தொடருங்கள்" }).click();
    for (const group of await page.getByRole("group").all()) await group.getByRole("radio").first().check();
    expect(await axeViolations(page)).toEqual([]);
    await page.getByRole("button", { name: "திட்டத்தை விளக்குங்கள்" }).click();
    expect(await axeViolations(page)).toEqual([]);
  });
});
