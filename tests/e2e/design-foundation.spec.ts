import { expect, test, type Page } from "@playwright/test";
import { loadedScripts, runDesignChecks, type DesignReport } from "./helpers/design-checks";

/*
 * Phase 1b-A design foundation. Every prototype screen, in every language, at every
 * target width, must have no horizontal overflow, no clipped or overlapping text or
 * controls, correct language tagging, readable Indic line heights, WCAG contrast, and
 * no requests leaving the local app. Voice is simulated; no microphone is used.
 */

const LOCALES = ["ta", "hi", "en"] as const;
const SCREENS = ["welcome", "conversation", "teach-back", "summary"] as const;
const VIEWPORTS = [
  { name: "320", width: 320, height: 640 },
  { name: "360", width: 360, height: 740 },
  { name: "390", width: 390, height: 844 },
  { name: "430", width: 430, height: 932 },
  { name: "768", width: 768, height: 1024 },
  { name: "1280", width: 1280, height: 800 },
] as const;

interface Guard {
  readonly blocked: string[];
  readonly errors: string[];
}

/** Blocks and records any request leaving the app, and records browser errors. */
async function guard(page: Page, baseURL: string | undefined): Promise<Guard> {
  const origin = new URL(baseURL ?? "").origin;
  const result: Guard = { blocked: [], errors: [] };
  await page.route("**/*", async (route) => {
    const url = route.request().url();
    if (url.startsWith("data:") || new URL(url).origin === origin) {
      await route.continue();
      return;
    }
    result.blocked.push(url);
    await route.abort();
  });
  page.on("console", (message) => {
    if (message.type() === "error") result.errors.push(message.text());
  });
  page.on("pageerror", (error) => result.errors.push(error.message));
  return result;
}

/**
 * Waits until the fake microphone's synthetic audio reaches the ring (Chrome delivers about
 * 0.6 s of silence first while its audio processing starts), then lets it record a little.
 */
async function recordSomeSound(page: Page): Promise<void> {
  await expect
    .poll(
      () =>
        page.evaluate(() =>
          Number.parseFloat(document.querySelector<HTMLElement>("[data-voice-level-host]")?.style.getPropertyValue("--nv-level") || "0"),
        ),
      { timeout: 15_000, intervals: [50] },
    )
    .toBeGreaterThan(0.2);
  await page.waitForTimeout(800);
}

/** Opens a page and waits until fonts are loaded and (for prototype screens) React is interactive. */
async function open(page: Page, path: string): Promise<void> {
  await page.goto(path);
  if (path.startsWith("/design/screens")) {
    await page.locator("html[data-nv-hydrated]").waitFor({ state: "attached" });
  }
  await page.evaluate(() => document.fonts.ready);
}

function expectClean(report: DesignReport, context: string): void {
  expect.soft(report.horizontalOverflow, `${context}: horizontal overflow`).toEqual([]);
  expect.soft(report.controlsOutsideViewport, `${context}: controls outside the viewport`).toEqual([]);
  expect.soft(report.smallTargets, `${context}: touch targets below minimum`).toEqual([]);
  expect.soft(report.overlappingControls, `${context}: overlapping controls`).toEqual([]);
  expect.soft(report.overlappingText, `${context}: overlapping text`).toEqual([]);
  expect.soft(report.clippedText, `${context}: clipped text`).toEqual([]);
  expect.soft(report.clipRiskForIndic, `${context}: Indic text inside clipping containers`).toEqual([]);
  expect.soft(report.langMismatches, `${context}: text tagged with the wrong language`).toEqual([]);
  expect.soft(report.tightIndicLeading, `${context}: Indic line height below 1.3`).toEqual([]);
  expect.soft(report.lowContrast, `${context}: text below WCAG contrast`).toEqual([]);
  expect(report.contrastChecked, `${context}: contrast was measured`).toBeGreaterThan(0);
}

test.describe("design foundation: every screen, language and width", () => {
  for (const screen of SCREENS) {
    for (const locale of LOCALES) {
      for (const viewport of VIEWPORTS) {
        test(`${screen} ${locale} @${viewport.name}px`, async ({ page, baseURL }) => {
          const g = await guard(page, baseURL);
          await page.setViewportSize({ width: viewport.width, height: viewport.height });
          await open(page, `/design/screens/${screen}?lang=${locale}&freeze=1`);

          await expect(page.locator("[lang]").first()).toBeAttached();
          await expect(page.locator("html")).toHaveAttribute("lang", locale);
          await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
          expectClean(await runDesignChecks(page), `${screen}/${locale}/${viewport.name}`);
          expect(g.blocked, "requests to external origins").toEqual([]);
          expect(g.errors, "browser errors").toEqual([]);
        });
      }
    }
  }
});

test.describe("design foundation: microphone states and verdicts", () => {
  const states = [
    "state=recording",
    "state=tooQuiet",
    "state=processing",
    "state=review",
    "state=speaking",
    "state=error&error=micDenied",
    "state=error&error=offline",
    "mode=compose",
  ];
  for (const locale of LOCALES) {
    for (const width of [320, 1280]) {
      for (const state of states) {
        test(`conversation ${state} ${locale} @${width}px`, async ({ page, baseURL }) => {
          const g = await guard(page, baseURL);
          await page.setViewportSize({ width, height: width === 320 ? 640 : 800 });
          await open(page, `/design/screens/conversation?lang=${locale}&${state}&freeze=1`);
          expectClean(await runDesignChecks(page), `conversation/${state}/${locale}/${width}`);
          expect(g.blocked).toEqual([]);
          expect(g.errors).toEqual([]);
        });
      }
      for (const verdict of ["UNDERSTOOD", "PARTIAL", "MISUNDERSTOOD", "UNCLEAR"]) {
        test(`teach-back ${verdict} ${locale} @${width}px`, async ({ page, baseURL }) => {
          const g = await guard(page, baseURL);
          await page.setViewportSize({ width, height: width === 320 ? 640 : 800 });
          await open(page, `/design/screens/teach-back?lang=${locale}&verdict=${verdict}&freeze=1`);
          await expect(page.locator(`[data-verdict="${verdict}"]`)).toBeVisible();
          expectClean(await runDesignChecks(page), `teach-back/${verdict}/${locale}/${width}`);
          expect(g.blocked).toEqual([]);
          expect(g.errors).toEqual([]);
        });
      }
    }
  }
});

test.describe("multilingual typography", () => {
  for (const screen of ["welcome", "conversation"] as const) {
    test(`${screen}: each language downloads only its own script's fonts`, async ({ page }) => {
      await open(page, `/design/screens/${screen}?lang=ta&freeze=1`);
      expect(await loadedScripts(page)).toMatchObject({ tamil: true, devanagari: false, latin: true });

      await open(page, `/design/screens/${screen}?lang=hi&freeze=1`);
      expect(await loadedScripts(page)).toMatchObject({ tamil: false, devanagari: true, latin: true });

      await open(page, `/design/screens/${screen}?lang=en&freeze=1`);
      expect(await loadedScripts(page)).toMatchObject({ tamil: false, devanagari: false, latin: true });
    });
  }

  test("Tamil and Hindi render in the bundled fonts, not system fallbacks", async ({ page }) => {
    for (const [locale, family] of [
      ["ta", "--nv-font-mukta-malar-tamil"],
      ["hi", "--nv-font-mukta-devanagari"],
    ] as const) {
      await open(page, `/design/screens/conversation?lang=${locale}&freeze=1`);
      const result = await page.evaluate((variable) => {
        const unquote = (value: string | undefined) => (value ?? "").trim().replace(/^["']|["']$/g, "");
        const expected = unquote(getComputedStyle(document.documentElement).getPropertyValue(variable).split(",")[0]);
        const sample = document.querySelector("main blockquote");
        const actual = sample ? unquote(getComputedStyle(sample).fontFamily.split(",")[0]) : "";
        return { expected, actual, check: document.fonts.check(`18px "${expected}"`, sample?.textContent ?? "") };
      }, family);
      expect(result.expected, `${locale}: font variable is defined`).not.toBe("");
      expect(result.actual, `${locale}: first family in the stack`).toBe(result.expected);
      expect(result.check, `${locale}: glyphs available from the loaded face`).toBe(true);
    }
  });
});

test.describe("keyboard access", () => {
  for (const screen of SCREENS) {
    for (const width of [390, 1280]) {
      test(`${screen} @${width}px: every control is reachable with a visible, unobscured focus indicator`, async ({ page }) => {
        await page.setViewportSize({ width, height: width === 390 ? 844 : 800 });
        await open(page, `/design/screens/${screen}?lang=ta&freeze=1`);

        const visited: string[] = [];
        const problems: string[] = [];
        for (let i = 0; i < 60; i += 1) {
          await page.keyboard.press("Tab");
          const info = await page.evaluate(() => {
            const el = document.activeElement as HTMLElement | null;
            if (!el || el === document.body) return null;
            const style = getComputedStyle(el);
            const rect = el.getBoundingClientRect();
            const x = Math.min(Math.max(rect.left + rect.width / 2, 0), innerWidth - 1);
            const y = Math.min(Math.max(rect.top + rect.height / 2, 0), innerHeight - 1);
            const top = document.elementFromPoint(x, y);
            const obscured = top !== null && !el.contains(top) && !top.contains(el);
            return {
              key: `${el.tagName}:${el.getAttribute("aria-label") ?? (el.textContent ?? "").trim().slice(0, 30)}:${Math.round(rect.top + scrollY)}`,
              outline: style.outlineStyle !== "none" && parseFloat(style.outlineWidth) >= 2,
              inView: rect.bottom > 0 && rect.top < innerHeight,
              obscured,
              mic: el.hasAttribute("data-nv-mic"),
            };
          });
          if (!info) continue;
          if (visited.includes(info.key)) break; // wrapped around
          visited.push(info.key);
          if (!info.outline) problems.push(`no visible focus outline: ${info.key}`);
          if (!info.inView) problems.push(`focused element out of view: ${info.key}`);
          if (info.obscured) problems.push(`focused element hidden behind another element: ${info.key}`);
        }
        expect(problems).toEqual([]);
        expect(visited.length, "number of focusable controls").toBeGreaterThan(4);
        expect(visited[0], "skip link comes first").toContain("A:");
      });
    }
  }

  test("the language menu opens, is navigable and closes with Escape", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, "/design/screens/conversation?lang=en&freeze=1");
    const button = page.getByRole("button", { name: /Change language/ });
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator('a[lang="ta"][hreflang="ta-IN"]').last()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await expect(button).toBeFocused();
  });

  // Phase 1b-B: real capture (Chrome's fake microphone, synthetic audio) and the mock speech API.
  test("the mic can be operated from the keyboard, and focus returns to it after the check", async ({ page }) => {
    await open(page, "/design/screens/conversation?lang=en");
    const mic = page.locator("[data-nv-mic]");
    await mic.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator('[data-voice-state="recording"]')).toBeVisible();
    await expect(mic).toHaveAccessibleName("Stop recording");
    await expect(mic).toHaveAccessibleDescription(
      "Tap to start and tap again to stop, or press and hold to talk. Recordings stop after 25 seconds.",
    );
    await recordSomeSound(page);
    await page.keyboard.press("Enter");
    // The transcript is simulated (mock speech service), and the dialog says so.
    await expect(page.getByRole("dialog", { name: "Check the simulated transcript" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(mic).toBeFocused();
  });

  test("switching between voice and typing moves focus to the new control", async ({ page }) => {
    await open(page, "/design/screens/conversation?lang=en");
    await page.getByRole("button", { name: "Type", exact: true }).click();
    await expect(page.getByRole("textbox", { name: "Type your question" })).toBeFocused();
    await page.getByRole("button", { name: "Use voice" }).click();
    await expect(page.locator("[data-nv-mic]")).toBeFocused();
    // The status announcer survives the mode switch (one live region for the bar's life).
    await expect(page.locator("[data-nv-fixed='voice-bar'] [role='status']")).toHaveCount(1);
  });

  test("speaking works on the teach-back screen too: check, confirm, then focus returns to the mic", async ({ page }) => {
    await open(page, "/design/screens/teach-back?lang=ta&verdict=PARTIAL");
    await page.getByRole("button", { name: "குரலில் பதில் சொல்லுங்கள்" }).click();
    const mic = page.locator("[data-nv-mic]");
    await expect(page.locator('[data-voice-state="recording"]')).toBeVisible();
    await expect(mic).toBeFocused();
    await recordSomeSound(page);
    await mic.click();
    const dialog = page.getByRole("dialog", { name: "உருவக எழுத்துப்படியைச் சரிபாருங்கள்" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "உறுதிசெய்யுங்கள்" }).click();
    // Phase 1b-B: the confirmed answer is saved (no AI reply yet), and focus returns to the mic.
    await expect(page.locator("[data-nv-answer]")).toHaveCount(1);
    await expect(mic).toBeFocused();
  });

  test("errors are announced once: the bar stays brief and the notice carries the detail", async ({ page }) => {
    await open(page, "/design/screens/conversation?lang=en&state=error&error=micDenied&freeze=1");
    // (Next.js also renders an empty route announcer with role="alert".)
    await expect(page.getByRole("alert").filter({ hasText: "Microphone access is blocked" })).toBeVisible();
    await expect(page.locator("[data-nv-fixed='voice-bar'] [role='status']")).toHaveText("The microphone stopped");
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.locator("[data-nv-mic]")).toBeFocused();
  });
});

test.describe("reduced motion", () => {
  test("no animation runs when the user asks for reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const path of ["/design/screens/welcome?lang=ta", "/design/screens/conversation?lang=en&state=processing"]) {
      await open(page, path);
      const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length);
      expect(running, `${path}: running animations`).toBe(0);
    }
  });

  test("the processing trace does animate without that preference (control)", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await open(page, "/design/screens/conversation?lang=en&state=processing&freeze=1");
    const infinite = await page.evaluate(
      () => document.getAnimations().filter((a) => a.effect?.getTiming().iterations === Infinity).length,
    );
    expect(infinite).toBeGreaterThan(0);
  });
});

test.describe("on-screen keyboard (simulated by a short viewport)", () => {
  for (const viewport of [
    { width: 390, height: 420 },
    { width: 360, height: 320 },
  ]) {
    test(`composer, mic and language menu stay usable @${viewport.width}×${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await open(page, "/design/screens/conversation?lang=ta&mode=compose&freeze=1");
      const bar = page.locator("[data-nv-fixed='voice-bar']");
      const box = await bar.boundingBox();
      expect(box, "voice bar is rendered").not.toBeNull();
      // Phase 1b-B: the text field has a visible label above it (WCAG 3.3.2), adding one line.
      expect(box!.height, "compact bar height with the field label").toBeLessThanOrEqual(88);
      expect(box!.y + box!.height, "bar sits inside the viewport").toBeLessThanOrEqual(viewport.height + 1);
      await expect(page.getByRole("textbox", { name: "உங்கள் கேள்வியைத் தட்டச்சு செய்யுங்கள்" })).toBeInViewport();
      await expect(page.getByRole("button", { name: "அனுப்புங்கள்" })).toBeInViewport();
      await expect(page.getByRole("button", { name: "குரலில் பேசுங்கள்" })).toBeInViewport();
      await expect(page.getByRole("button", { name: /மொழியை மாற்றவும்/ })).toBeInViewport();

      await page.getByRole("button", { name: "குரலில் பேசுங்கள்" }).click();
      const micBox = await page.locator("[data-nv-mic]").boundingBox();
      expect(micBox!.height, "compact mic target").toBeGreaterThanOrEqual(48);
      expect((await bar.boundingBox())!.height, "compact voice bar").toBeLessThanOrEqual(72);
      expectClean(await runDesignChecks(page), `keyboard-open ${viewport.width}×${viewport.height}`);
    });
  }
});

test.describe("no dead ends", () => {
  for (const width of [320, 1280]) {
    test(`welcome leads into the conversation at ${width}px (voice or typing)`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 320 ? 640 : 800 });
      await open(page, "/design/screens/welcome?lang=hi&freeze=1");
      const start = page.getByRole("link", { name: "बोलना शुरू करें" });
      await expect(start).toBeVisible();
      await expect(page.getByRole("link", { name: "टाइप करें" })).toBeVisible();
      await start.click();
      // Phase 1b-B: the tap is the explicit action; the URL alone never starts the microphone.
      await expect(page).toHaveURL(/\/design\/screens\/conversation\?lang=hi&start=voice/);
      await expect(page.locator('[data-voice-state="recording"]')).toBeVisible();
    });
  }

  test("summary actions respond: copy and clear report their result", async ({ page }) => {
    await open(page, "/design/screens/summary?lang=en&freeze=1");
    await page.getByRole("button", { name: "Copy the steps" }).click();
    await expect(page.getByText(/Steps copied\.|Could not copy/)).toBeVisible();
    await page.getByRole("button", { name: "Clear this session from this device" }).click();
    await expect(page.getByText("Nothing is saved on this device, so there is nothing to clear.")).toBeVisible();
    // Each "Done" checkbox has a unique name that includes its step.
    await expect(page.getByRole("checkbox", { name: "Done Check that you are eligible" })).toBeVisible();
  });
});

test.describe("font budget per language (first view of the welcome screen)", () => {
  for (const [locale, budget] of [
    ["en", 60_000],
    ["ta", 120_000],
    ["hi", 260_000],
  ] as const) {
    test(`${locale}: web fonts stay within ${budget / 1000} KB`, async ({ page }) => {
      await open(page, `/design/screens/welcome?lang=${locale}&freeze=1`);
      const bytes = await page.evaluate(() =>
        performance
          .getEntriesByType("resource")
          .filter((entry) => entry.name.includes(".woff2"))
          .reduce((sum, entry) => sum + (entry as PerformanceResourceTiming).encodedBodySize, 0),
      );
      expect(bytes, `${locale} font bytes`).toBeGreaterThan(0);
      expect(bytes, `${locale} font bytes`).toBeLessThanOrEqual(budget);
    });
  }
});

test.describe("design preview index", () => {
  for (const width of [390, 1280]) {
    test(`/design renders with passing contrast table @${width}px`, async ({ page, baseURL }) => {
      const g = await guard(page, baseURL);
      await page.setViewportSize({ width, height: 900 });
      await open(page, "/design");
      await expect(page.getByRole("heading", { level: 1, name: "Design preview" })).toBeVisible();
      await expect(page.getByText(/FAILS/)).toHaveCount(0);
      const report = await runDesignChecks(page);
      expect.soft(report.horizontalOverflow).toEqual([]);
      expect.soft(report.langMismatches).toEqual([]);
      expect.soft(report.lowContrast).toEqual([]);
      expect(g.blocked).toEqual([]);
      expect(g.errors).toEqual([]);
    });
  }
});
