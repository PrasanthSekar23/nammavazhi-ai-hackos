import { expect, test, type Page } from "@playwright/test";
import { translator } from "../../src/core/i18n";
import { pudhumaiPenn as pack } from "../../src/content/pudhumai-penn";
import { blockExternal, expectVoiceState, instrumentVoice, mic, probe, recordByTap } from "./helpers/voice";
import { openAt } from "./helpers/seed";

const t = translator("en");
const stage = (page: Page) => page.locator("[data-stage]");
const choices = (page: Page) => pack.intake.map((q) =>
  page.getByRole("group", { name: q.question.en }).getByLabel(q.options[0]!.label.en, { exact: true }));

async function openJourney(page: Page, origin = "") {
  await page.goto(`${origin}/?lang=en`);
  await expect(stage(page)).toHaveAttribute("data-stage", "welcome");
  await page.getByRole("button", { name: t("welcome.typeInstead") }).click();
  await page.getByRole("textbox", { name: t("composer.label") }).fill(pack.demoTranscripts.intake.en);
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: t("journey.topic.continue") }).click();
}

async function reachResult(page: Page, origin = "") {
  await openJourney(page, origin);
  for (const choice of choices(page)) await choice.check();
  await expect(page.locator("[data-outcome]")).toHaveAttribute("data-outcome", "eligible");
}

async function reachTeach(page: Page) {
  await reachResult(page);
  await page.getByRole("button", { name: t("journey.details.explain") }).click();
  await page.getByRole("button", { name: t("explain.ready") }).click();
}

test.beforeEach(async ({ page, request, baseURL }) => {
  expect((await (await request.get("/api/health")).json()).mode).toBe("mock");
  await instrumentVoice(page);
  await blockExternal(page, baseURL);
});

test("inline eligibility result Back returns to answered questions, Forward restores result", async ({ page }) => {
  let calls = 0;
  page.on("request", (request) => { if (/\/api\/(stt|tts|teach-back)$/.test(request.url())) calls++; });
  await reachResult(page);
  await page.goBack();
  await expect(stage(page)).toHaveAttribute("data-stage", "details");
  for (const choice of choices(page)) await expect(choice).toBeChecked();
  await expect(page.getByRole("heading", { level: 1 })).toBeInViewport();
  await expect(stage(page)).toHaveAttribute("data-details-view", "questions");
  await page.goForward();
  await expect(stage(page)).toHaveAttribute("data-details-view", "result");
  await expect(page.locator("[data-outcome]")).toBeInViewport();
  await expectVoiceState(page, "idle");
  expect(calls).toBe(0);
});

test("explanation Back/Forward and repeated reload preserve the current entry without adding history", async ({ page }) => {
  await reachResult(page);
  await page.getByRole("button", { name: t("journey.details.explain") }).click();
  const length = await page.evaluate(() => history.length);
  await page.reload();
  await expect(stage(page)).toHaveAttribute("data-stage", "explain");
  await page.goBack();
  await expect(stage(page)).toHaveAttribute("data-stage", "details");
  for (const choice of choices(page)) await expect(choice).toBeChecked();
  await page.goBack();
  await expect(stage(page)).toHaveAttribute("data-details-view", "questions");
  await page.reload();
  await page.reload();
  await expect(stage(page)).toHaveAttribute("data-details-view", "questions");
  for (const choice of choices(page)) await expect(choice).toBeChecked();
  expect(await page.evaluate(() => history.length)).toBe(length);
  await page.goForward();
  await page.goForward();
  await expect(stage(page)).toHaveAttribute("data-stage", "explain");
});

test("editing an answer after Back replaces the old forward result", async ({ page }) => {
  await reachResult(page);
  await page.goBack();
  await expect(stage(page)).toHaveAttribute("data-details-view", "questions");
  await page.getByRole("group", { name: pack.intake[0]!.question.en }).getByLabel("Private school", { exact: true }).check();
  await expect(page.locator("[data-outcome]")).toHaveAttribute("data-outcome", "notEligible");
  await page.goBack();
  await expect(page.getByLabel("Private school", { exact: true })).toBeChecked();
  await page.goForward();
  await expect(page.locator("[data-outcome]")).toHaveAttribute("data-outcome", "notEligible");
});

test("editing an answer on the result survives reload and Back to questions", async ({ page }) => {
  await reachResult(page);
  await page.getByRole("group", { name: pack.intake[0]!.question.en }).getByLabel("Private school", { exact: true }).check();
  await page.reload();
  await expect(page.locator("[data-outcome]")).toHaveAttribute("data-outcome", "notEligible");
  await page.goBack();
  await expect(stage(page)).toHaveAttribute("data-details-view", "questions");
  await expect(page.getByLabel("Private school", { exact: true })).toBeChecked();
  await page.goForward();
  await expect(page.locator("[data-outcome]")).toHaveAttribute("data-outcome", "notEligible");
});

test("Back stops microphone capture and Forward does not restart it", async ({ page }) => {
  await reachResult(page);
  await page.getByRole("button", { name: t("composer.useVoice") }).click();
  await mic(page).click();
  await expectVoiceState(page, "recording");
  await page.goBack();
  await expectVoiceState(page, "idle");
  await expect.poll(async () => (await probe(page)).liveTracks).toBe(0);
  await page.goForward();
  await expectVoiceState(page, "idle");
  expect((await probe(page)).microphoneRequests).toBe(1);
});

test("Back stops playback and Forward never calls TTS automatically", async ({ page }) => {
  await reachResult(page);
  await page.getByRole("button", { name: t("journey.details.explain") }).click();
  let calls = 0;
  page.on("request", (request) => { if (request.url().endsWith("/api/tts")) calls++; });
  await page.getByRole("button", { name: t("explain.listenFirst") }).first().click();
  await expectVoiceState(page, "speaking");
  await page.goBack();
  await expectVoiceState(page, "idle");
  await expect.poll(async () => (await probe(page)).playingClips).toBe(0);
  await page.goForward();
  await expectVoiceState(page, "idle");
  expect(calls).toBe(1);
});

test("completed teach-back and checklist restore without duplicate evaluation", async ({ page }) => {
  let calls = 0;
  page.on("request", (request) => { if (request.url().endsWith("/api/teach-back")) calls++; });
  await reachTeach(page);
  await page.getByRole("button", { name: t("voice.type"), exact: true }).click();
  await page.getByRole("textbox", { name: t("composer.labelAnswer") }).fill(pack.demoTranscripts.teachBack[1]!.en);
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-verdict-result]")).toHaveAttribute("data-verdict-result", "UNDERSTOOD");
  await page.getByRole("button", { name: t("teach.goToSteps") }).click();
  const checkbox = page.getByRole("checkbox").first();
  await checkbox.check();
  await page.goBack();
  await expect(page.locator("[data-verdict-result]")).toHaveAttribute("data-verdict-result", "UNDERSTOOD");
  await page.goForward();
  await expect(checkbox).toBeChecked();
  await page.reload();
  await expect(checkbox).toBeChecked();
  expect(calls).toBe(1);
});

test("leaving during teach-back discards a late response and never resubmits on Forward", async ({ page }) => {
  let calls = 0;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/teach-back", async (route) => {
    calls++;
    const response = await route.fetch();
    await gate;
    await route.fulfill({ response }).catch(() => undefined);
  });
  await reachTeach(page);
  await page.getByRole("button", { name: t("voice.type"), exact: true }).click();
  await page.getByRole("textbox", { name: t("composer.labelAnswer") }).fill(pack.demoTranscripts.teachBack[1]!.en);
  await page.keyboard.press("Enter");
  await expect.poll(() => calls).toBe(1);
  await page.goBack();
  await expect(stage(page)).toHaveAttribute("data-stage", "explain");
  release();
  await page.goForward();
  await expect(stage(page)).toHaveAttribute("data-stage", "teach");
  await expect(page.getByText(t("journey.teach.checking"), { exact: true })).toHaveCount(0);
  await expect(page.locator("[data-verdict-result]")).toHaveCount(0);
  await page.reload();
  await expect(stage(page)).toHaveAttribute("data-stage", "teach");
  await expect(page.locator("[data-verdict-result]")).toHaveCount(0);
  expect(calls).toBe(1);
});

test("Back exits naturally beyond welcome, Forward re-enters the app", async ({ page, baseURL }) => {
  await page.route("**/before-journey", (route) => route.fulfill({ contentType: "text/html", body: "<h1>Earlier page</h1>" }));
  await page.goto("/before-journey");
  await reachResult(page);
  for (const expected of ["details", "topic", "ask", "welcome"]) {
    await page.goBack();
    await expect(stage(page)).toHaveAttribute("data-stage", expected);
  }
  await page.goBack();
  await expect(page).toHaveURL(`${baseURL}/before-journey`);
  await page.goForward();
  await expect(stage(page)).toHaveAttribute("data-stage", "welcome");
  await page.goForward();
  await expect(stage(page)).toHaveAttribute("data-stage", "ask");
});

test("fresh direct load and reload do not manufacture Back entries", async ({ page, baseURL }) => {
  await page.route("**/before-journey", (route) => route.fulfill({ contentType: "text/html", body: "Earlier page" }));
  await page.goto("/before-journey");
  await page.goto("/?lang=en");
  await expect(stage(page)).toHaveAttribute("data-stage", "welcome");
  const length = await page.evaluate(() => history.length);
  await page.reload();
  await expect(stage(page)).toHaveAttribute("data-stage", "welcome");
  expect(await page.evaluate(() => history.length)).toBe(length);
  await page.goBack();
  await expect(page).toHaveURL(`${baseURL}/before-journey`);
});

for (const action of ["journey.act.restart", "summary.clear"] as const) {
  test(`${action} prevents Back, Forward and reload from resurrecting cleared answers`, async ({ page }) => {
    await reachTeach(page);
    await page.getByRole("button", { name: t("voice.type"), exact: true }).click();
    await page.getByRole("textbox", { name: t("composer.labelAnswer") }).fill(pack.demoTranscripts.teachBack[1]!.en);
    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: t("teach.goToSteps") }).click();
    await page.getByRole("button", { name: t(action) }).click();
    await expect(stage(page)).toHaveAttribute("data-stage", "welcome");
    await page.goBack();
    await expect(stage(page)).toHaveAttribute("data-stage", "welcome");
    await page.reload();
    await expect(stage(page)).toHaveAttribute("data-stage", "welcome");
    await page.goForward();
    await expect(stage(page)).toHaveAttribute("data-stage", "welcome");
    expect(await page.evaluate(() => JSON.stringify(history.state))).not.toContain(pack.demoTranscripts.intake.en);
    expect(await page.evaluate(() => sessionStorage.getItem("nammavazhi.history.v1"))).not.toContain(pack.demoTranscripts.intake.en);
    expect(await page.evaluate(() => sessionStorage.getItem("nammavazhi.journey.v1"))).toBeNull();
  });
}

test("legacy saved journey migrates on direct load and reload adds no entries", async ({ page }) => {
  await openAt(page, "en", "details", { details: { school: "government", course: "yes" } });
  await expect(choices(page)[0]!).toBeChecked();
  await expect(choices(page)[1]!).toBeChecked();
  const length = await page.evaluate(() => history.length);
  await page.reload();
  await expect(choices(page)[0]!).toBeChecked();
  expect(await page.evaluate(() => history.length)).toBe(length);
  await choices(page)[2]!.check();
  await page.goBack();
  for (const choice of choices(page)) await expect(choice).toBeChecked();
});

test("corrupt saved state recovers to welcome without a reload loop", async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem("nammavazhi.journey.v1", "{broken");
    sessionStorage.setItem("nammavazhi.history.v1", JSON.stringify({ bad: { stage: "unknown" } }));
  });
  await page.goto("/?lang=en");
  await expect(stage(page)).toHaveAttribute("data-stage", "welcome");
  await page.reload();
  await expect(stage(page)).toHaveAttribute("data-stage", "welcome");
  await page.getByRole("button", { name: t("welcome.typeInstead") }).click();
  await expect(stage(page)).toHaveAttribute("data-stage", "ask");
});

test("disabled storage still supports in-document Back and Forward", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "sessionStorage", { get() { throw new DOMException("Disabled", "SecurityError"); } });
  });
  await reachResult(page);
  await page.goBack();
  for (const choice of choices(page)) await expect(choice).toBeChecked();
  await page.goForward();
  await expect(stage(page)).toHaveAttribute("data-details-view", "result");
  await page.reload();
  await expect(stage(page)).toHaveAttribute("data-stage", "welcome");
});

for (const endpoint of ["stt", "tts"] as const) {
  test(`Back cancels pending ${endpoint}; a late reply cannot open review or start playback`, async ({ page }) => {
    let calls = 0;
    let aborted = 0;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    page.on("requestfailed", (request) => { if (request.url().endsWith(`/api/${endpoint}`)) aborted++; });
    await page.route(`**/api/${endpoint}`, async (route) => {
      calls++;
      const response = await route.fetch();
      await gate;
      await route.fulfill({ response }).catch(() => undefined);
    });
    await reachResult(page);
    if (endpoint === "stt") {
      await page.getByRole("button", { name: t("composer.useVoice") }).click();
      await recordByTap(page);
    }
    else await page.getByRole("button", { name: t("journey.listenQuestion") }).first().click();
    await expect.poll(() => calls).toBe(1);
    await page.goBack();
    await expect(stage(page)).toHaveAttribute("data-details-view", "questions");
    await expectVoiceState(page, "idle");
    await expect.poll(() => aborted).toBe(1);
    release();
    await page.goForward();
    await expect(stage(page)).toHaveAttribute("data-details-view", "result");
    await expectVoiceState(page, "idle");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect((await probe(page)).liveTracks).toBe(0);
    expect((await probe(page)).playingClips).toBe(0);
    expect(calls).toBe(1);
  });
}

test("Back closes transcript review; Forward requires a fresh recording", async ({ page }) => {
  let calls = 0;
  page.on("request", (request) => { if (request.url().endsWith("/api/stt")) calls++; });
  await reachResult(page);
  await page.getByRole("button", { name: t("composer.useVoice") }).click();
  await recordByTap(page);
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expectVoiceState(page, "idle");
  await page.goForward();
  await expectVoiceState(page, "idle");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(calls).toBe(1);
});

test("language navigation and Back restore the correct entry and answers", async ({ page }) => {
  await reachResult(page);
  await page.goto("/?lang=ta");
  await expect(stage(page)).toHaveAttribute("data-details-view", "result");
  await expect(page.locator("html")).toHaveAttribute("lang", "ta");
  await page.goBack();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(stage(page)).toHaveAttribute("data-details-view", "result");
  await page.goBack();
  await expect(stage(page)).toHaveAttribute("data-details-view", "questions");
  for (const choice of choices(page)) await expect(choice).toBeChecked();
});

test("the sources anchor and its Back/Forward steps do not reset the journey", async ({ page }) => {
  await reachResult(page);
  await page.getByRole("button", { name: t("journey.details.explain") }).click();
  await page.getByRole("link", { name: t("explain.sources") }).click();
  await expect(stage(page)).toHaveAttribute("data-stage", "explain");
  await expect(page).toHaveURL(/#facts-title$/);
  await page.goBack();
  await expect(stage(page)).toHaveAttribute("data-stage", "explain");
  await page.goForward();
  await expect(stage(page)).toHaveAttribute("data-stage", "explain");
  await expect(page).toHaveURL(/#facts-title$/);
  await page.getByRole("button", { name: t("explain.ready") }).click();
  await page.goBack();
  await expect(stage(page)).toHaveAttribute("data-stage", "explain");
  await page.reload();
  await expect(stage(page)).toHaveAttribute("data-stage", "explain");
  await page.goBack();
  await expect(stage(page)).toHaveAttribute("data-stage", "explain");
  await page.goBack();
  await expect(stage(page)).toHaveAttribute("data-stage", "details");
});

test("clearing after a language change cannot revive answers in the earlier document", async ({ page }) => {
  // Allow Chrome to use its back/forward cache when eligible (routing disables it).
  await page.unrouteAll();
  await openAt(page, "en", "act");
  await expect(stage(page)).toHaveAttribute("data-stage", "act");
  await page.goto("/?lang=ta");
  await expect(stage(page)).toHaveAttribute("data-stage", "act");
  await page.getByRole("button", { name: translator("ta")("summary.clear") }).click();
  await expect(stage(page)).toHaveAttribute("data-stage", "welcome");
  await page.goBack();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(stage(page)).toHaveAttribute("data-stage", "welcome");
  await page.reload();
  await expect(stage(page)).toHaveAttribute("data-stage", "welcome");
});

test("on an ordinary http:// network address the journey, Back, Forward and reload work", async ({ playwright, baseURL }) => {
  // Chrome treats localhost and 127.0.0.1 as secure contexts. A mapped host name is a plain
  // HTTP address (no crypto.randomUUID), as when the app is opened from another device on
  // the network. The mapping lives inside this browser only; nothing leaves this machine.
  const url = new URL(baseURL!);
  url.hostname = "nammavazhi-lan.test";
  const browser = await playwright.chromium.launch({ channel: "chrome", args: [`--host-resolver-rules=MAP ${url.hostname} 127.0.0.1`] });
  try {
    const page = await browser.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await blockExternal(page, url.origin);
    await reachResult(page, url.origin);
    expect(await page.evaluate(() => [window.isSecureContext, typeof crypto.randomUUID])).toEqual([false, "undefined"]);
    await page.goBack();
    await expect(stage(page)).toHaveAttribute("data-details-view", "questions");
    for (const choice of choices(page)) await expect(choice).toBeChecked();
    await page.goForward();
    await expect(stage(page)).toHaveAttribute("data-details-view", "result");
    await page.reload();
    await expect(stage(page)).toHaveAttribute("data-details-view", "result");
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
  }
});
