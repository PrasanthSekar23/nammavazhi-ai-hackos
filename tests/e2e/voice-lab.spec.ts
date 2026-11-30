import { expect, test, type Page, type Route } from "@playwright/test";
import { runDesignChecks } from "./helpers/design-checks";
import {
  barStatus,
  blockExternal,
  evidence,
  expectVoiceState,
  instrumentVoice,
  mic,
  openScreen,
  probe,
  recordByTap,
  resetLevel,
  waitForSound,
} from "./helpers/voice";

/*
 * Phase 1b-B Voice Lab: real browser capture with Chrome's fake microphone fed SYNTHETIC
 * audio (a speech-like tone, no human voice), against the MOCK speech API. Transcripts
 * are simulated and playback is a demonstration sound; these tests check that the UI
 * says so. They do not replace testing with a physical microphone.
 */

// Visual evidence for the gate review: keep a screenshot of every test's final state.
test.use({ screenshot: "on" });

const dialog = (page: Page) => page.getByRole("dialog");

test.describe("recording", () => {
  test("tap to start and stop: live level, timer, simulated transcript, microphone released", async ({ page, baseURL }, testInfo) => {
    const blocked = await blockExternal(page, baseURL);
    await instrumentVoice(page);
    await openScreen(page, "/design/screens/conversation?lang=en");
    expect((await probe(page)).microphoneRequests, "no microphone request before a tap").toBe(0);

    await mic(page).click();
    await expectVoiceState(page, "recording");
    await expect(barStatus(page)).toHaveText("Listening…");
    await expect(mic(page)).toHaveAccessibleName("Stop recording");
    await expect(page.locator("[data-nv-timer]")).toHaveText(/^0:0[1-9] of 0:25$/);
    expect((await probe(page)).liveTracks).toBe(1);
    await expect.poll(async () => (await probe(page)).maxLevel, { message: "the ring follows the microphone level" }).toBeGreaterThan(0.2);
    await evidence(page, testInfo, "recording");

    const upload = page.waitForRequest((request) => request.url().endsWith("/api/stt"));
    await mic(page).click();
    const body = (await upload).postDataBuffer()?.toString("latin1") ?? "";
    expect(body).toContain('name="language"\r\n\r\nen-IN');
    expect(body).toMatch(/Content-Type: audio\/(webm|ogg|mp4)/);

    await expect(dialog(page)).toBeVisible();
    await expect(dialog(page)).toHaveAccessibleName("Check the simulated transcript");
    await expect(dialog(page).getByText("Simulated transcript", { exact: true }).first()).toBeVisible();
    await expect(dialog(page)).toContainText("This text was not recognised from your voice.");
    await expect(dialog(page)).toHaveAttribute("data-transcript-simulated", "true");
    expect((await probe(page)).liveTracks, "microphone released after recording").toBe(0);
    await evidence(page, testInfo, "simulated-transcript-check");
    expect(blocked).toEqual([]);
  });

  test("press and hold to talk: releasing sends the recording", async ({ page }) => {
    await instrumentVoice(page);
    await openScreen(page, "/design/screens/conversation?lang=en");
    const box = (await mic(page).boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await expectVoiceState(page, "recording");
    await waitForSound(page);
    await page.waitForTimeout(1_000);
    await page.mouse.up();
    await expect(dialog(page)).toBeVisible();
    expect((await probe(page)).liveTracks).toBe(0);
  });

  test("keyboard: holding Space is push-to-talk, Enter toggles, focus returns to the mic", async ({ page }) => {
    await instrumentVoice(page);
    await openScreen(page, "/design/screens/conversation?lang=en");
    await mic(page).focus();
    await page.keyboard.down(" ");
    await expectVoiceState(page, "recording");
    await waitForSound(page);
    await page.waitForTimeout(1_000);
    await page.keyboard.up(" ");
    await expect(dialog(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    await expect(mic(page)).toBeFocused();

    await resetLevel(page);
    await page.keyboard.press("Enter");
    await expectVoiceState(page, "recording");
    await waitForSound(page);
    await page.waitForTimeout(800);
    await page.keyboard.press("Enter");
    await expect(dialog(page)).toBeVisible();
  });

  test("Escape cancels a recording: nothing is sent and the microphone is released", async ({ page }) => {
    await instrumentVoice(page);
    let uploads = 0;
    page.on("request", (request) => {
      if (request.url().endsWith("/api/stt")) uploads += 1;
    });
    await openScreen(page, "/design/screens/conversation?lang=en");
    await mic(page).click();
    await expectVoiceState(page, "recording");
    await page.waitForTimeout(600);
    await page.keyboard.press("Escape");
    await expectVoiceState(page, "idle");
    await expect(barStatus(page)).toHaveText("Recording cancelled. Nothing was sent.");
    expect((await probe(page)).liveTracks).toBe(0);
    expect(uploads).toBe(0);
  });

  test("stops at the 25-second limit, warns 5 seconds before, and releases the microphone", async ({ page }, testInfo) => {
    await instrumentVoice(page);
    // Time runs normally while the (synthetic) audio is heard, then jumps ahead.
    await page.clock.install();
    await openScreen(page, "/design/screens/conversation?lang=en");
    await mic(page).click();
    await expectVoiceState(page, "recording");
    await waitForSound(page);
    await page.waitForTimeout(500);
    await page.clock.fastForward(19_000);
    await expect(barStatus(page)).toHaveText("Recording stops in 5 seconds");
    await evidence(page, testInfo, "limit-warning");
    const reply = page.waitForResponse((response) => response.url().endsWith("/api/stt"));
    await page.clock.fastForward(5_000);
    expect((await (await reply).json()).audio.durationMs, "duration sent with the recording").toBe(25_000);
    await expect(dialog(page)).toBeVisible();
    await expect(dialog(page)).toContainText("Recording stopped at the 25-second limit.");
    expect((await probe(page)).liveTracks).toBe(0);
  });

  test("repeated taps make one microphone request; recording again keeps confirmed answers", async ({ page }) => {
    await instrumentVoice(page);
    await openScreen(page, "/design/screens/teach-back?lang=en&verdict=PARTIAL");
    // A double tap is "start, then stop": never two microphone requests or two recordings.
    await mic(page).dblclick();
    await page.waitForTimeout(500);
    expect((await probe(page)).microphoneRequests).toBe(1);
    expect((await probe(page)).liveTracks).toBeLessThanOrEqual(1);
    await page.keyboard.press("Escape");
    await expect(page.locator("[data-nv-fixed='voice-bar']")).not.toHaveAttribute("data-voice-state", /recording|processing/);
    if (await dialog(page).isVisible()) await page.keyboard.press("Escape");

    for (const round of [1, 2]) {
      await recordByTap(page, 900);
      await expect(dialog(page)).toBeVisible();
      await dialog(page).getByRole("button", { name: "Confirm" }).click();
      await expect(page.locator("[data-nv-answer]")).toHaveCount(round);
    }
    // "Record again" inside the check discards only that transcript.
    await recordByTap(page, 900);
    await dialog(page).getByRole("button", { name: "Record again" }).click();
    await expectVoiceState(page, "recording");
    await page.keyboard.press("Escape");
    await expect(page.locator("[data-nv-answer]")).toHaveCount(2);
    const state = await probe(page);
    // Double tap (1) + two confirmed rounds (2) + a round ended by "Record again" (2).
    expect(state.microphoneRequests).toBe(5);
    expect(state.liveTracks).toBe(0);
  });
});

test.describe("transcript confirmation", () => {
  test("edit, confirm critical details, and save; Tamil text and language tags are kept", async ({ page }, testInfo) => {
    await instrumentVoice(page);
    await openScreen(page, "/design/screens/conversation?lang=ta");
    await recordByTap(page);
    const check = dialog(page);
    await expect(check).toHaveAccessibleName("உருவக எழுத்துப்படியைச் சரிபாருங்கள்");
    await expect(check.locator("[data-nv-transcript]")).toHaveAttribute("lang", "ta");
    await expect(check.getByRole("group", { name: "இந்த விவரங்களைச் சரிபாருங்கள்" })).toContainText("₹2,40,000");
    await expect(check.getByRole("button", { name: "திருத்துங்கள்" })).toBeFocused();
    await evidence(page, testInfo, "critical-details");

    // Confirming before ticking the details is refused, with the reason announced.
    await check.getByRole("button", { name: "உறுதிசெய்யுங்கள்" }).click();
    await expect(check.getByRole("alert")).toHaveText(/பெட்டியைத் தேர்வுசெய்யுங்கள்/);
    await expect(check.getByRole("checkbox")).toBeFocused();

    // Edit: change the amount; the earlier tick (if any) would no longer count.
    await check.getByRole("button", { name: "திருத்துங்கள்" }).click();
    const field = check.getByRole("textbox");
    await expect(field).toBeFocused();
    await field.fill("எங்க வருஷ income ₹1,80,000 தான். நான் apply பண்ணலாமா?");
    await expect(check.getByRole("group")).toContainText("₹1,80,000");
    await check.getByRole("checkbox").check();
    await evidence(page, testInfo, "edited-transcript");
    await check.getByRole("button", { name: "உறுதிசெய்யுங்கள்" }).click();

    await expect(dialog(page)).toHaveCount(0);
    await expect(mic(page)).toBeFocused();
    const answer = page.locator("[data-nv-answer]");
    await expect(answer).toHaveCount(1);
    await expect(answer).toContainText("₹1,80,000");
    await expect(answer).toContainText("உருவக எழுத்துப்படி");
    await expect(answer).toContainText("திருத்தி உறுதிசெய்தது");
    await expect(answer.locator("blockquote")).toHaveAttribute("lang", "ta");
    await expect(barStatus(page)).toHaveText("பதில் 1 சேமிக்கப்பட்டது");
    await evidence(page, testInfo, "confirmed-answer");
  });

  test("an empty transcript cannot be confirmed, and Ctrl+Enter during IME composition does not confirm", async ({ page }) => {
    await instrumentVoice(page);
    await openScreen(page, "/design/screens/teach-back?lang=hi&verdict=PARTIAL");
    await recordByTap(page);
    const check = dialog(page);
    await check.getByRole("button", { name: "बदलें" }).click();
    const field = check.getByRole("textbox");
    await field.fill("");
    await check.getByRole("button", { name: "पुष्टि करें" }).click();
    await expect(check.getByRole("alert")).toHaveText("जो आपने कहा, वह लिखें, या फिर से रिकॉर्ड करें।");

    // An input method (IME) is composing: Ctrl+Enter must not confirm.
    const cdp = await page.context().newCDPSession(page);
    await field.focus();
    await cdp.send("Input.imeSetComposition", { text: "न", selectionStart: 1, selectionEnd: 1 });
    await page.keyboard.press("Control+Enter");
    await expect(check).toBeVisible();
    await cdp.send("Input.insertText", { text: "नमस्ते" });
    await page.waitForTimeout(150);
    await page.keyboard.press("Control+Enter");
    await expect(dialog(page)).toHaveCount(0);
    await expect(page.locator("[data-nv-answer]")).toContainText("नमस्ते");
  });

  test("typing: the field has a visible label, IME Enter does not send, and typed answers are saved", async ({ page }) => {
    await instrumentVoice(page);
    await openScreen(page, "/design/screens/conversation?lang=ta");
    await page.getByRole("button", { name: "தட்டச்சு", exact: true }).click();
    const field = page.getByRole("textbox", { name: "உங்கள் கேள்வியைத் தட்டச்சு செய்யுங்கள்" });
    await expect(field).toBeFocused();
    await expect(page.locator("label", { hasText: "உங்கள் கேள்வியைத் தட்டச்சு செய்யுங்கள்" })).toBeVisible();

    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.imeSetComposition", { text: "த", selectionStart: 1, selectionEnd: 1 });
    await page.keyboard.press("Enter");
    await expect(page.locator("[data-nv-answer]")).toHaveCount(0);
    await cdp.send("Input.insertText", { text: "தமிழில் கேள்வி" });
    await page.waitForTimeout(150);
    await page.keyboard.press("Enter");
    await expect(page.locator("[data-nv-answer]")).toHaveCount(1);
    await expect(page.locator("[data-nv-answer]")).toContainText("நீங்கள் தட்டச்சு செய்தது");
    await expect(field).toHaveValue("");
    await expect(field).toBeFocused();
  });
});

test.describe("errors and recovery (every error offers a typed alternative)", () => {
  test.describe("microphone permission denied", () => {
    test.use({ permissions: [] });
    test("explains the block, offers retry and typing", async ({ page }, testInfo) => {
      await instrumentVoice(page);
      await openScreen(page, "/design/screens/conversation?lang=en");
      await mic(page).click();
      await expectVoiceState(page, "error");
      const alert = page.getByRole("alert").filter({ hasText: "Microphone access is blocked" });
      await expect(alert).toBeVisible();
      await expect(barStatus(page)).toHaveText("The microphone stopped");
      await evidence(page, testInfo, "mic-denied");
      await alert.getByRole("button", { name: "Type instead" }).click();
      await expect(page.getByRole("textbox", { name: "Type your question" })).toBeFocused();
    });
  });

  for (const [name, faults, title] of [
    ["no microphone", { microphoneError: "NotFoundError" }, "No microphone found"],
    ["microphone in use", { microphoneError: "NotReadableError" }, "Another app is using the microphone"],
    ["unsupported browser", { noMediaRecorder: true }, "This browser can't record audio"],
  ] as const) {
    test(`${name}: clear message and a way forward`, async ({ page }) => {
      await instrumentVoice(page, faults);
      await openScreen(page, "/design/screens/conversation?lang=en");
      await mic(page).click();
      const alert = page.getByRole("alert").filter({ hasText: title });
      await expect(alert).toBeVisible();
      await expect(alert.getByRole("button", { name: "Type instead" })).toBeVisible();
      if (name !== "unsupported browser") await expect(alert.getByRole("button", { name: "Try again" })).toBeVisible();
      expect((await probe(page)).liveTracks).toBe(0);
    });
  }

  const failures: readonly [string, (route: Route) => Promise<void>, string, string][] = [
    ["upload rejected (413)", (route) => route.fulfill({ status: 413, json: { error: { code: "AUDIO_TOO_LARGE", message: "x" } } }), "Your recording couldn't be used", "Record again"],
    ["provider unavailable (503)", (route) => route.fulfill({ status: 503, json: { error: { code: "PROVIDER_UNAVAILABLE", message: "x" } } }), "The speech service isn't available", "Send again"],
    ["invalid response", (route) => route.fulfill({ status: 200, json: { transcript: 42, source: "real" } }), "We got a reply we couldn't read", "Send again"],
    ["not JSON", (route) => route.fulfill({ status: 200, body: "<html>oops</html>", contentType: "text/html" }), "We got a reply we couldn't read", "Send again"],
    ["rate limited (429)", (route) => route.fulfill({ status: 429, json: { error: { code: "INVALID_REQUEST", message: "x" } } }), "Too many requests right now", "Send again"],
    ["gateway timeout (504)", (route) => route.fulfill({ status: 504, body: "" }), "This is taking too long", "Send again"],
    ["connection dropped", (route) => route.abort("connectionreset"), "You're offline", "Send again"],
  ];
  for (const [name, fail, title, recovery] of failures) {
    test(`speech request fails, ${name}: explains it and recovers`, async ({ page }) => {
      await instrumentVoice(page);
      let calls = 0;
      await page.route("**/api/stt", async (route) => {
        calls += 1;
        if (calls === 1) await fail(route);
        else await route.fallback();
      });
      await openScreen(page, "/design/screens/conversation?lang=en");
      await recordByTap(page);
      const alert = page.getByRole("alert").filter({ hasText: title });
      await expect(alert).toBeVisible();
      await expect(barStatus(page)).toHaveText("Your recording wasn't processed");
      await expect(alert.getByRole("button", { name: "Type instead" })).toBeVisible();
      await resetLevel(page);
      await alert.getByRole("button", { name: recovery }).click();
      if (recovery === "Record again") {
        await expectVoiceState(page, "recording");
        await waitForSound(page);
        await page.waitForTimeout(700);
        await mic(page).click();
      }
      await expect(dialog(page)).toBeVisible();
      expect(calls).toBe(2);
    });
  }

  test("network interruption: the recording is kept and sent once the connection is back", async ({ page, context }, testInfo) => {
    await instrumentVoice(page);
    await openScreen(page, "/design/screens/conversation?lang=hi");
    await mic(page).click();
    await expectVoiceState(page, "recording");
    await waitForSound(page);
    await page.waitForTimeout(800);
    await context.setOffline(true);
    await mic(page).click();
    const alert = page.getByRole("alert").filter({ hasText: "इंटरनेट कनेक्शन नहीं है" });
    await expect(alert).toBeVisible();
    await evidence(page, testInfo, "offline-hindi");
    await context.setOffline(false);
    await alert.getByRole("button", { name: "दोबारा भेजें" }).click();
    await expect(dialog(page)).toBeVisible();
    await expect(dialog(page)).toHaveAccessibleName("सिम्युलेटेड ट्रांसक्रिप्ट जाँचें");
  });

  test("errors are announced once, and focus never gets lost", async ({ page }) => {
    await instrumentVoice(page, { microphoneError: "NotFoundError" });
    await openScreen(page, "/design/screens/conversation?lang=en");
    await mic(page).click();
    await expect(page.getByRole("alert").filter({ hasText: "No microphone found" })).toHaveCount(1);
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(mic(page)).toBeFocused();
  });
});

test.describe("playback (demonstration sound, not speech)", () => {
  test("Listen plays a labelled demo sound; Stop, Escape and a second Listen never overlap", async ({ page }, testInfo) => {
    await instrumentVoice(page);
    await openScreen(page, "/design/screens/conversation?lang=en");
    await expect(page.locator("[data-nv-demo-caption]")).toHaveText(
      "Listening plays a demo sound for now. Real speech is not connected yet.",
    );
    const listen = page.getByRole("button", { name: "Listen again" });
    await listen.click();
    await expect(barStatus(page)).toHaveText("Playing a demo sound, not speech");
    await expect.poll(async () => (await probe(page)).playingClips).toBe(1);
    await evidence(page, testInfo, "demo-playback");

    await listen.click(); // restart: still exactly one clip playing
    await expect.poll(async () => (await probe(page)).clipPlays).toBe(2);
    expect((await probe(page)).playingClips).toBe(1);

    await page.keyboard.press("Escape");
    await expectVoiceState(page, "idle");
    expect((await probe(page)).playingClips).toBe(0);

    await listen.click();
    await expectVoiceState(page, "speaking");
    await page.getByRole("button", { name: "Stop", exact: true }).click();
    await expectVoiceState(page, "idle");
    expect((await probe(page)).playingClips).toBe(0);
  });

  test("the clip plays to the end and returns to idle", async ({ page }) => {
    await instrumentVoice(page);
    await openScreen(page, "/design/screens/summary?lang=ta");
    await page.getByRole("button", { name: "படிகளைக் கேளுங்கள்" }).click();
    await expectVoiceState(page, "speaking");
    await expectVoiceState(page, "idle");
    expect((await probe(page)).clipPlays).toBe(1);
  });

  test("stopping while the audio is still being prepared cancels the request", async ({ page }) => {
    await instrumentVoice(page);
    await page.route("**/api/tts", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1_500));
      await route.fallback().catch(() => undefined);
    });
    await openScreen(page, "/design/screens/conversation?lang=en");
    await page.getByRole("button", { name: "Listen again" }).click();
    await expect(barStatus(page)).toHaveText("Preparing audio…");
    await page.getByRole("button", { name: "Stop", exact: true }).click();
    await expectVoiceState(page, "idle");
    await page.waitForTimeout(2_000);
    await expectVoiceState(page, "idle");
    expect((await probe(page)).clipPlays).toBe(0);
  });

  test("a blocked autoplay asks for a tap, then plays", async ({ page }) => {
    await instrumentVoice(page, { blockFirstPlay: true });
    await openScreen(page, "/design/screens/conversation?lang=en");
    await page.getByRole("button", { name: "Listen again" }).click();
    const notice = page.getByRole("heading", { name: "Your browser paused the sound" });
    await expect(notice).toBeVisible();
    await page.getByRole("button", { name: "Play", exact: true }).click();
    await expect(barStatus(page)).toHaveText("Playing a demo sound, not speech");
  });

  test("a failed audio request is explained and can be retried", async ({ page }) => {
    await instrumentVoice(page);
    let calls = 0;
    await page.route("**/api/tts", async (route) => {
      calls += 1;
      if (calls === 1) await route.fulfill({ status: 503, json: { error: { code: "PROVIDER_UNAVAILABLE", message: "x" } } });
      else await route.fallback();
    });
    await openScreen(page, "/design/screens/conversation?lang=en");
    await page.getByRole("button", { name: "Listen again" }).click();
    const alert = page.getByRole("alert").filter({ hasText: "The demo sound didn't play" });
    await expect(alert).toBeVisible();
    await alert.getByRole("button", { name: "Try again" }).click();
    await expect(barStatus(page)).toHaveText("Playing a demo sound, not speech");
  });

  test("recording interrupts playback", async ({ page }) => {
    await instrumentVoice(page);
    await openScreen(page, "/design/screens/conversation?lang=en");
    await page.getByRole("button", { name: "Listen again" }).click();
    await expect.poll(async () => (await probe(page)).playingClips).toBe(1);
    await mic(page).click();
    await expectVoiceState(page, "recording");
    expect((await probe(page)).playingClips).toBe(0);
  });
});

test.describe("clean-up, language and session", () => {
  test("leaving the screen releases the microphone and stops audio", async ({ page }) => {
    await instrumentVoice(page);
    await openScreen(page, "/design/screens/conversation?lang=en");
    await page.getByRole("button", { name: "Listen again" }).click();
    await expect.poll(async () => (await probe(page)).playingClips).toBe(1);
    await mic(page).click();
    await expectVoiceState(page, "recording");
    await page.getByRole("link", { name: "I'm ready to say it back" }).click();
    await expect(page).toHaveURL(/teach-back/);
    await expect.poll(async () => (await probe(page)).liveTracks).toBe(0);
    expect((await probe(page)).playingClips).toBe(0);
  });

  test("a hidden page never keeps recording", async ({ page }) => {
    await instrumentVoice(page);
    await openScreen(page, "/design/screens/conversation?lang=en");
    await mic(page).click();
    await expectVoiceState(page, "recording");
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expectVoiceState(page, "idle");
    await expect(page.getByRole("heading", { name: "Recording stopped when you left the page. Nothing was sent." })).toBeVisible();
    expect((await probe(page)).liveTracks).toBe(0);
  });

  test("switching language keeps confirmed answers and changes the speech language", async ({ page }) => {
    await instrumentVoice(page);
    await page.setViewportSize({ width: 1280, height: 900 });
    await openScreen(page, "/design/screens/teach-back?lang=ta&verdict=PARTIAL");
    await recordByTap(page);
    await dialog(page).getByRole("button", { name: "உறுதிசெய்யுங்கள்" }).click();
    await expect(page.locator("[data-nv-answer]")).toHaveCount(1);

    await page.locator('a[lang="hi"][hreflang="hi-IN"]').first().click();
    await expect(page.locator("html")).toHaveAttribute("lang", "hi");
    await page.locator("html[data-nv-hydrated]").waitFor({ state: "attached" });
    await expect(page.locator("[data-nv-answer]")).toHaveCount(1);
    await expect(page.locator("[data-nv-answer] blockquote")).toHaveAttribute("lang", "ta");

    const reply = page.waitForResponse((response) => response.url().endsWith("/api/stt"));
    await recordByTap(page);
    expect(await (await reply).json()).toMatchObject({ language: "hi-IN", source: "mock", simulated: true });
    await expect(dialog(page).locator("[data-nv-transcript]")).toHaveAttribute("lang", "hi");
    await expect(dialog(page)).toHaveAccessibleName("सिम्युलेटेड ट्रांसक्रिप्ट जाँचें");
  });

  test("Start speaking on the welcome screen records once; reloading does not start the microphone", async ({ page }) => {
    await instrumentVoice(page);
    await openScreen(page, "/design/screens/welcome?lang=en");
    await page.getByRole("link", { name: "Start speaking" }).click();
    await expect(page).toHaveURL(/\/design\/screens\/conversation\?lang=en&start=voice/);
    await expectVoiceState(page, "recording");
    await page.reload();
    await page.locator("html[data-nv-hydrated]").waitFor({ state: "attached" });
    await page.waitForTimeout(800);
    await expectVoiceState(page, "idle");
    expect((await probe(page)).microphoneRequests).toBe(0);
  });

  test("Clear this session deletes saved answers from this device", async ({ page }) => {
    await instrumentVoice(page);
    await openScreen(page, "/design/screens/conversation?lang=en");
    await page.getByRole("button", { name: "Type", exact: true }).click();
    await page.getByRole("textbox", { name: "Type your question" }).fill("A typed question");
    await page.keyboard.press("Enter");
    await expect(page.locator("[data-nv-answer]")).toHaveCount(1);
    await openScreen(page, "/design/screens/summary?lang=en");
    await page.getByRole("button", { name: "Clear this session from this device" }).click();
    await expect(page.getByText("Saved answers were deleted from this device.")).toBeVisible();
    await openScreen(page, "/design/screens/conversation?lang=en");
    await expect(page.locator("[data-nv-answer]")).toHaveCount(0);
  });
});

test.describe("keyboard-only and screen-reader announcements", () => {
  test("the whole voice flow works from the keyboard, with each step announced", async ({ page }) => {
    await instrumentVoice(page);
    await openScreen(page, "/design/screens/conversation?lang=en");
    // Tab from the top of the page to the mic.
    for (let i = 0; i < 40; i += 1) {
      await page.keyboard.press("Tab");
      if (await mic(page).evaluate((el) => el === document.activeElement)) break;
    }
    await expect(mic(page)).toBeFocused();
    await page.keyboard.press("Enter");
    await expectVoiceState(page, "recording");
    await waitForSound(page);
    await page.waitForTimeout(800);
    await page.keyboard.press("Enter");
    await expect(dialog(page)).toBeVisible();
    // Edit is focused; Tab to the details checkbox and tick it, then Tab to Confirm.
    await expect(dialog(page).getByRole("button", { name: "Edit" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(dialog(page).getByRole("checkbox")).toBeFocused();
    await page.keyboard.press("Space");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(dialog(page).getByRole("button", { name: "Confirm" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(mic(page)).toBeFocused();
    await expect(page.locator("[data-nv-answer]")).toHaveCount(1);

    const { announcements } = await probe(page);
    expect(announcements).toEqual(
      expect.arrayContaining(["Listening…", "Making a simulated transcript…", "Check the simulated transcript", "Answer 1 saved"]),
    );
    expect(announcements.indexOf("Listening…")).toBeLessThan(announcements.indexOf("Answer 1 saved"));
  });
});

test.describe("review fixes (Phase 1b-B QA)", () => {
  test("Escape closes the open language menu without cancelling the recording", async ({ page }) => {
    await instrumentVoice(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await openScreen(page, "/design/screens/conversation?lang=en");
    await mic(page).click();
    await expectVoiceState(page, "recording");
    const menu = page.getByRole("button", { name: /Change language/ });
    await menu.click();
    await expect(menu).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Escape");
    await expect(menu).toHaveAttribute("aria-expanded", "false");
    await expectVoiceState(page, "recording");
    await page.keyboard.press("Escape"); // now it cancels
    await expectVoiceState(page, "idle");
  });

  test("Cancel and Stop never drop focus to the page (screens without Replay)", async ({ page }) => {
    await instrumentVoice(page);
    await openScreen(page, "/design/screens/teach-back?lang=en&verdict=MISUNDERSTOOD");
    await mic(page).click();
    await expectVoiceState(page, "recording");
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await expectVoiceState(page, "idle");
    await expect(mic(page)).toBeFocused();

    await page.getByRole("button", { name: "Hear the correct version" }).click();
    await expectVoiceState(page, "speaking");
    await page.getByRole("button", { name: "Stop", exact: true }).click();
    await expectVoiceState(page, "idle");
    await expect(mic(page)).toBeFocused();
  });

  for (const width of [360, 390]) {
    for (const locale of ["ta", "hi", "en"] as const) {
      test(`the transcript check fits a ${width} px phone in ${locale} (no overflow or clipped buttons)`, async ({ page }) => {
        await instrumentVoice(page);
        await page.setViewportSize({ width, height: 800 });
        await openScreen(page, `/design/screens/conversation?lang=${locale}`);
        await recordByTap(page);
        await expect(page.getByRole("dialog")).toBeVisible();
        const report = await runDesignChecks(page);
        expect.soft(report.horizontalOverflow).toEqual([]);
        expect.soft(report.controlsOutsideViewport).toEqual([]);
        expect.soft(report.clippedText).toEqual([]);
        expect.soft(report.overlappingText).toEqual([]);
        expect.soft(report.smallTargets).toEqual([]);
        // Every dialog button's text fits inside the button.
        const overflowing = await page.getByRole("dialog").locator("button").evaluateAll((buttons) =>
          buttons.filter((button) => button.scrollWidth > button.clientWidth + 1).map((button) => button.textContent),
        );
        expect(overflowing).toEqual([]);
      });
    }
  }

  test("an error notice scrolls into view when the mic was tapped further down the page", async ({ page }) => {
    await instrumentVoice(page, { microphoneError: "NotFoundError" });
    await page.setViewportSize({ width: 390, height: 844 });
    await openScreen(page, "/design/screens/conversation?lang=ta");
    await page.mouse.wheel(0, 2_000);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(300);
    await mic(page).click();
    await expect(page.getByRole("alert").filter({ hasText: "மைக்ரோஃபோன் கிடைக்கவில்லை" })).toBeInViewport();
    await expect(mic(page)).toBeFocused();
  });
});
