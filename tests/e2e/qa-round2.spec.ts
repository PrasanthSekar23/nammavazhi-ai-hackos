import { writeFileSync } from "node:fs";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { translator, type Locale } from "../../src/core/i18n";
import { pudhumaiPenn as pack } from "../../src/content/pudhumai-penn";
import { runDesignChecks } from "./helpers/design-checks";
import { instrumentVoice, probe } from "./helpers/voice";

/*
 * Round 2 QA gate: one test per reported defect (BUG-01 … BUG-10, privacy). Every journey
 * stage is reached instantly by seeding the tab's saved journey (the refresh feature), so
 * no provider is called. DEMO mode only: transcripts simulated, playback a demo tone.
 */

// NV_QA_EVIDENCE=1 keeps a trace for every test (the headed evidence run); otherwise only failures.
test.use({ screenshot: "on", trace: process.env.NV_QA_EVIDENCE ? "on" : "retain-on-failure" });

type Stage = "topic" | "details" | "explain" | "teach" | "act";

const answer = (text: string, language: Locale) => ({
  id: `qa-${language}-${text.length}`,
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

/** Seeds the tab's saved journey so the page opens at `stage` (no provider calls). */
async function openAt(page: Page, locale: Locale, stage: Stage, details: Record<string, string> = { school: "government", course: "yes", bank: "yes" }) {
  const saved = {
    stage,
    question: answer(pack.demoTranscripts.intake[locale], locale),
    details,
    attempts: stage === "teach" || stage === "act" ? [{ answer: answer(pack.demoTranscripts.teachBack[1]![locale], locale), result: understood, failed: false }] : [],
  };
  await page.addInitScript((value) => {
    if (!sessionStorage.getItem("nammavazhi.qa.seeded")) {
      sessionStorage.setItem("nammavazhi.journey.v1", value);
      sessionStorage.setItem("nammavazhi.qa.seeded", "1");
    }
  }, JSON.stringify(saved));
  await page.goto(`/?lang=${locale}`);
  await page.locator("html[data-nv-hydrated]").waitFor({ state: "attached" });
  await page.evaluate(() => document.fonts.ready);
}

/** Outlines the elements named in `problems` (by data-qa ids) and attaches an annotated screenshot. */
async function annotate(page: Page, testInfo: TestInfo, name: string, selectors: string[]) {
  if (selectors.length === 0) return;
  await page.evaluate((list) => {
    for (const selector of list) {
      document.querySelectorAll<HTMLElement>(selector).forEach((el) => {
        el.style.outline = "4px solid #FF00AA";
        el.style.outlineOffset = "2px";
      });
    }
  }, selectors);
  await testInfo.attach(`DEFECT-${name}`, { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
}

// ---------------------------------------------------------------------------------------
// BUG-01: bank-account personalisation
// ---------------------------------------------------------------------------------------
test.describe("BUG-01 bank-account guidance follows the answer", () => {
  for (const locale of ["ta", "hi", "en"] as const) {
    test(`has an account → verify it, never "open one" (${locale})`, async ({ page }) => {
      await openAt(page, locale, "act", { school: "government", course: "yes", bank: "yes" });
      const steps = page.locator("main ol").first();
      const open = pack.steps.find((step) => step.id === "bank-account")!.title[locale];
      await expect(steps).not.toContainText(open);
      await expect(steps).toContainText(pack.steps.find((step) => step.id === "bank-verify")!.title[locale]);
    });

    test(`no account → account-preparation guidance (${locale})`, async ({ page }) => {
      await openAt(page, locale, "act", { school: "government", course: "yes", bank: "no" });
      await expect(page.locator("main ol").first()).toContainText(pack.steps.find((step) => step.id === "bank-account")!.title[locale]);
    });

    test(`unknown → asks instead of assuming (${locale})`, async ({ page }) => {
      await openAt(page, locale, "act", { school: "government", course: "yes", bank: "not-sure" });
      const steps = page.locator("main ol").first();
      await expect(steps).not.toContainText(pack.steps.find((step) => step.id === "bank-account")!.title[locale]);
      await expect(steps).not.toContainText(pack.steps.find((step) => step.id === "bank-verify")!.title[locale]);
      const bankQuestion = pack.intake.find((question) => question.id === "bank")!;
      const ask = page.getByRole("group", { name: bankQuestion.question[locale] });
      await expect(ask).toBeVisible();
      await ask.getByLabel(bankQuestion.options.find((option) => option.id === "yes")!.label[locale], { exact: true }).check();
      await expect(steps).toContainText(pack.steps.find((step) => step.id === "bank-verify")!.title[locale]);
    });
  }

  test("the intake offers 'not sure' for the bank question", async ({ page }) => {
    await openAt(page, "ta", "details", {});
    const bankQuestion = pack.intake.find((question) => question.id === "bank")!;
    await expect(page.getByRole("group", { name: bankQuestion.question.ta }).getByRole("radio")).toHaveCount(3);
  });
});

// ---------------------------------------------------------------------------------------
// BUG-02: the teach-back is judged only on what she said (API contract)
// ---------------------------------------------------------------------------------------
test("BUG-02 the teach-back request carries only her words, never the intake answers", async ({ page }) => {
  await openAt(page, "en", "teach", { school: "government", course: "yes", bank: "yes" });
  await page.evaluate(() => sessionStorage.removeItem("nammavazhi.journey.v1"));
  const t = translator("en");
  // Start a fresh teach-back by typing an incomplete answer.
  await page.getByRole("button", { name: t("voice.type"), exact: true }).click();
  const request = page.waitForRequest((r) => r.url().endsWith("/api/teach-back"));
  await page.getByRole("textbox", { name: t("composer.labelAnswer") }).fill("Girls from government schools can apply.");
  await page.keyboard.press("Enter");
  const body = JSON.parse((await request).postData() ?? "{}");
  expect(Object.keys(body).sort()).toEqual(["answer", "language"]);
  await expect(page.locator("[data-verdict-result]").last()).toHaveAttribute("data-verdict-result", "PARTIAL");
});

// ---------------------------------------------------------------------------------------
// BUG-03: refresh, checklists, clearing the session
// ---------------------------------------------------------------------------------------
test.describe("BUG-03 session recovery and clearing", () => {
  test("ticked steps and documents survive a refresh", async ({ page }) => {
    await openAt(page, "ta", "act");
    const t = translator("ta");
    const firstStep = page.getByRole("checkbox", { name: new RegExp(`^${t("summary.markDone")}`) }).first();
    await firstStep.check();
    const firstDocument = page.locator("section[aria-labelledby='documents-title'] input[type=checkbox]").first();
    await firstDocument.check();
    await page.reload();
    await page.locator("html[data-nv-hydrated]").waitFor({ state: "attached" });
    await expect(page.getByRole("checkbox", { name: new RegExp(`^${t("summary.markDone")}`) }).first()).toBeChecked();
    await expect(page.locator("section[aria-labelledby='documents-title'] input[type=checkbox]").first()).toBeChecked();
  });

  test("clearing the session removes saved data and says provider data is not deleted", async ({ page }) => {
    await openAt(page, "en", "act");
    const t = translator("en");
    await expect(page.getByText(t("summary.clearNote"))).toBeVisible();
    await page.getByRole("button", { name: t("summary.clear") }).click();
    expect(await page.evaluate(() => sessionStorage.getItem("nammavazhi.journey.v1"))).toBeNull();
    await page.reload();
    await expect(page.getByRole("button", { name: t("welcome.start") })).toBeVisible();
  });
});

// ---------------------------------------------------------------------------------------
// BUG-05 / BUG-06: listen labels, loading and cancelling
// ---------------------------------------------------------------------------------------
test.describe("BUG-05/06 listen button: first-play wording, loading, cancel", () => {
  const firstLabel = (locale: Locale) => translator(locale)("explain.listenFirst");
  const againLabel = (locale: Locale) => translator(locale)("explain.listen");

  for (const locale of ["ta", "hi", "en"] as const) {
    test(`initial → playing → completed (${locale})`, async ({ page }) => {
      await instrumentVoice(page);
      await openAt(page, locale, "explain");
      const listen = page.getByRole("button", { name: firstLabel(locale) });
      await expect(listen).toBeVisible();
      await listen.click();
      await expect(page.locator("[data-nv-fixed='voice-bar']")).toHaveAttribute("data-voice-state", "speaking");
      await expect(page.locator("[data-nv-fixed='voice-bar']")).toHaveAttribute("data-voice-state", "idle", { timeout: 20_000 });
      await expect(page.getByRole("button", { name: againLabel(locale) }).first()).toBeVisible();
    });
  }

  test("loading shows progress and can be cancelled; a cancelled or failed play keeps the first wording", async ({ page }, testInfo) => {
    await instrumentVoice(page);
    let call = 0;
    await page.route("**/api/tts", async (route) => {
      call += 1;
      if (call === 1) {
        await new Promise((resolve) => setTimeout(resolve, 3_000)); // injected latency
        await route.fallback().catch(() => undefined);
      } else await route.fulfill({ status: 503, json: { error: { code: "PROVIDER_UNAVAILABLE", message: "x" } } });
    });
    await openAt(page, "ta", "explain");
    await page.getByRole("button", { name: firstLabel("ta") }).click();
    const button = page.locator("[data-nv-listen]").first();
    await expect(button).toHaveAttribute("data-listen-state", "loading");
    await testInfo.attach("loading-state", { body: await page.screenshot(), contentType: "image/png" });
    await button.click(); // cancel while loading
    await expect(page.locator("[data-nv-fixed='voice-bar']")).toHaveAttribute("data-voice-state", "idle");
    await expect(page.getByRole("button", { name: firstLabel("ta") })).toBeVisible();
    await page.getByRole("button", { name: firstLabel("ta") }).click(); // fails (503)
    await expect(page.getByRole("alert").filter({ hasText: translator("ta")("playback.failed.title") })).toBeVisible();
    await expect(page.getByRole("button", { name: firstLabel("ta") })).toBeVisible();
  });

  test("timing is measured: request, server, transfer and playback start (mock, first vs replay)", async ({ page }, testInfo) => {
    await instrumentVoice(page);
    await openAt(page, "en", "explain");
    const measure = async () => {
      const started = Date.now();
      const response = page.waitForResponse((r) => r.url().endsWith("/api/tts"));
      await page.locator("[data-nv-listen]").first().click();
      const r = await response;
      const timing = r.headers()["server-timing"] ?? "";
      await expect(page.locator("[data-nv-fixed='voice-bar']")).toHaveAttribute("data-voice-state", "speaking");
      await expect.poll(async () => (await probe(page)).playingClips).toBe(1);
      const total = Date.now() - started;
      await page.keyboard.press("Escape");
      return { serverTiming: timing, clickToPlaybackMs: total };
    };
    const first = await measure();
    const replay = await measure();
    const timing = JSON.stringify({ mode: "mock (demo tone)", first, replay }, null, 2);
    await testInfo.attach("tts-timing.json", { body: timing, contentType: "application/json" });
    writeFileSync(testInfo.outputPath("tts-timing.json"), timing);
    expect(first.serverTiming).toMatch(/total;dur=/);
    expect(first.serverTiming).toMatch(/provider;dur=|cache;desc=/);
  });
});

// ---------------------------------------------------------------------------------------
// BUG-07 / BUG-09: nothing hidden behind the voice bar; Tamil panels intact
// ---------------------------------------------------------------------------------------
const STAGES: readonly Stage[] = ["topic", "details", "explain", "teach", "act"];
const WIDTHS = [320, 360, 390, 430, 768, 1280] as const;

async function hiddenBehindBar(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const bar = document.querySelector("[data-nv-fixed='voice-bar']");
    if (!bar) return [];
    const problems: string[] = [];
    // Scroll to the very bottom: the last content must be fully above the bar.
    window.scrollTo(0, document.documentElement.scrollHeight);
    const barTop = bar.getBoundingClientRect().top;
    const main = document.querySelector("main");
    const items = main ? [...main.querySelectorAll<HTMLElement>("button, a, input, label, h1, h2, h3, p, li")] : [];
    for (const el of items) {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0 || getComputedStyle(el).visibility === "hidden") continue;
      if (el.closest(".nv-visually-hidden")) continue;
      if (rect.bottom > barTop + 1 && rect.top < window.innerHeight) {
        el.setAttribute("data-qa-hidden", "true");
        problems.push(`${el.tagName.toLowerCase()} "${(el.textContent ?? "").trim().slice(0, 30)}" bottom ${Math.round(rect.bottom)} > bar top ${Math.round(barTop)}`);
      }
    }
    return problems;
  });
}

test.describe("BUG-07 the voice bar never hides content (scroll to bottom)", () => {
  for (const stage of STAGES) {
    for (const locale of ["ta", "hi", "en"] as const) {
      test(`${stage} ${locale} at every width`, async ({ page }, testInfo) => {
        const failures: string[] = [];
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: width >= 768 ? 900 : 740 });
          if (width === WIDTHS[0]) await openAt(page, locale, stage);
          else await page.reload();
          await page.locator("html[data-nv-hydrated]").waitFor({ state: "attached" });
          const hidden = await hiddenBehindBar(page);
          if (hidden.length) {
            failures.push(`@${width}: ${hidden.join("; ")}`);
            await annotate(page, testInfo, `${stage}-${locale}-${width}`, ["[data-qa-hidden]"]);
          }
          const report = await runDesignChecks(page);
          for (const [key, list] of Object.entries(report)) {
            if (Array.isArray(list) && list.length && key !== "lowContrast") failures.push(`@${width} ${key}: ${list.slice(0, 3).join("; ")}`);
          }
        }
        expect(failures).toEqual([]);
      });
    }
  }

  test("every control can be focused without being hidden behind the bar (ta, 390, act)", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 740 });
    await openAt(page, "ta", "act");
    const problems: string[] = [];
    for (let i = 0; i < 80; i += 1) {
      await page.keyboard.press("Tab");
      const info = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body) return null;
        const rect = el.getBoundingClientRect();
        const x = Math.min(Math.max(rect.left + rect.width / 2, 0), innerWidth - 1);
        const y = Math.min(Math.max(rect.top + rect.height / 2, 0), innerHeight - 1);
        const top = document.elementFromPoint(x, y);
        return { name: `${el.tagName}:${(el.textContent ?? "").trim().slice(0, 24)}`, obscured: top !== null && !el.contains(top) && !top.contains(el) };
      });
      if (info?.obscured) problems.push(info.name);
    }
    expect(problems).toEqual([]);
  });

  test("short viewport (keyboard open) and 200% text keep the act screen usable (ta, 390×420)", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 420 });
    await openAt(page, "ta", "act");
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    expect(await hiddenBehindBar(page)).toEqual([]);
    const report = await runDesignChecks(page);
    expect(report.horizontalOverflow).toEqual([]);
  });
});

test.describe("BUG-09 Tamil confirmation and outcome panels", () => {
  for (const width of [320, 360, 390]) {
    test(`topic confirmation and eligibility outcome at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 740 });
      await openAt(page, "ta", "topic");
      let report = await runDesignChecks(page);
      expect([...report.clippedText, ...report.clipRiskForIndic, ...report.tightIndicLeading, ...report.overlappingText, ...report.horizontalOverflow]).toEqual([]);
      await page.getByRole("button", { name: translator("ta")("journey.topic.continue") }).click();
      for (const question of pack.intake) {
        await page.getByRole("group", { name: question.question.ta }).getByRole("radio").first().check();
      }
      report = await runDesignChecks(page);
      expect([...report.clippedText, ...report.clipRiskForIndic, ...report.tightIndicLeading, ...report.overlappingText, ...report.horizontalOverflow]).toEqual([]);
    });
  }
});

// ---------------------------------------------------------------------------------------
// BUG-10: print
// ---------------------------------------------------------------------------------------
test.describe("BUG-10 print layout", () => {
  for (const locale of ["ta", "hi", "en"] as const) {
    test(`at most two A4 pages with every step, source line, contact and document (${locale})`, async ({ page }, testInfo) => {
      await openAt(page, locale, "act");
      await page.emulateMedia({ media: "print" });
      const main = page.locator("main");
      for (const step of pack.steps.filter((item) => item.id !== "bank-account")) {
        if (step.id === "bank-verify" || step.id === "bank-clarify") continue;
        await expect(main).toContainText(step.title[locale]);
      }
      await expect(main).toContainText(pack.sources[0]!.title[locale]);
      await expect(main).toContainText(pack.contacts[0]!.name[locale]);
      await expect(main).toContainText(pack.documents[0]!.text[locale]);
      const pdf = await page.pdf({ format: "A4" });
      await testInfo.attach(`print-${locale}.pdf`, { body: pdf, contentType: "application/pdf" });
      const pages = (pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length;
      expect(pages).toBeLessThanOrEqual(2);
    });
  }
});

// ---------------------------------------------------------------------------------------
// Privacy: leaving the page while recording (simulated microphone)
// ---------------------------------------------------------------------------------------
test("PRIVACY hiding the page stops recording once, uploads nothing, never resumes, keeps answers", async ({ page }) => {
  await instrumentVoice(page);
  let uploads = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/api/stt")) uploads += 1;
  });
  await openAt(page, "ta", "teach");
  const t = translator("ta");
  await page.locator("[data-nv-mic]").click();
  await expect(page.locator("[data-nv-fixed='voice-bar']")).toHaveAttribute("data-voice-state", "recording");
  await page.waitForTimeout(800);
  const hide = (state: "hidden" | "visible") =>
    page.evaluate((value) => {
      Object.defineProperty(document, "visibilityState", { value, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    }, state);
  await hide("hidden");
  await hide("visible");
  await hide("hidden");
  await hide("visible");
  await expect(page.locator("[data-nv-fixed='voice-bar']")).toHaveAttribute("data-voice-state", "idle");
  await page.waitForTimeout(1_500);
  await expect(page.locator("[data-nv-fixed='voice-bar']")).toHaveAttribute("data-voice-state", "idle"); // never resumes
  expect((await probe(page)).liveTracks).toBe(0);
  expect(uploads).toBe(0);
  await expect(page.getByRole("heading", { name: t("voice.status.interrupted") })).toHaveCount(1);
  // Earlier answers are kept, and recording can start again.
  await expect(page.locator("[data-verdict-result]")).toHaveAttribute("data-verdict-result", "UNDERSTOOD");
  await page.locator("[data-nv-mic]").click();
  await expect(page.locator("[data-nv-fixed='voice-bar']")).toHaveAttribute("data-voice-state", "recording");
});
