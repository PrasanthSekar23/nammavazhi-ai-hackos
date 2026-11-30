import { expect, type Page, type TestInfo } from "@playwright/test";

/*
 * Instrumentation for Voice Lab tests. Installed before any page script runs, it counts
 * microphone requests and tracks (so tests can prove the microphone was released), audio
 * playback (to prove clips never overlap), and the bar's status announcements. Optional
 * faults simulate failures that Chrome's fake devices cannot produce.
 */

export interface VoiceFaults {
  /** getUserMedia rejects with this DOMException name (e.g. NotFoundError, NotReadableError). */
  readonly microphoneError?: string;
  /** Pretend the browser has no MediaRecorder (an unsupported browser). */
  readonly noMediaRecorder?: boolean;
  /** The first clip's play() is refused as if autoplay were blocked. */
  readonly blockFirstPlay?: boolean;
}

export async function instrumentVoice(page: Page, faults: VoiceFaults = {}): Promise<void> {
  await page.addInitScript((options: VoiceFaults) => {
    const state = {
      microphoneRequests: 0,
      tracks: [] as MediaStreamTrack[],
      clipPlays: 0,
      players: new Set<HTMLMediaElement>(),
      announcements: [] as string[],
      maxLevel: 0,
    };
    (window as unknown as { __nv: typeof state }).__nv = state;

    if (options.noMediaRecorder) {
      Object.defineProperty(window, "MediaRecorder", { value: undefined, configurable: true });
    }
    const devices = navigator.mediaDevices;
    if (devices) {
      const original = devices.getUserMedia.bind(devices);
      devices.getUserMedia = async (constraints) => {
        state.microphoneRequests += 1;
        if (options.microphoneError) throw new DOMException("Simulated failure", options.microphoneError);
        const stream = await original(constraints);
        state.tracks.push(...stream.getTracks());
        return stream;
      };
    }
    const play = HTMLMediaElement.prototype.play;
    let refused = false;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      if (this.src.startsWith("blob:")) {
        state.clipPlays += 1;
        state.players.add(this);
        if (options.blockFirstPlay && !refused) {
          refused = true;
          return Promise.reject(new DOMException("Simulated autoplay block", "NotAllowedError"));
        }
      }
      return play.call(this);
    };

    // Record every status announcement and the highest ring level seen.
    const watch = () => {
      const status = document.querySelector("[data-nv-fixed='voice-bar'] [role='status']");
      if (status) {
        new MutationObserver(() => {
          const text = (status.textContent ?? "").trim();
          if (text && state.announcements.at(-1) !== text) state.announcements.push(text);
        }).observe(status, { childList: true, characterData: true, subtree: true });
      }
      const sample = () => {
        const host = document.querySelector<HTMLElement>("[data-voice-level-host]");
        const level = host ? Number.parseFloat(host.style.getPropertyValue("--nv-level") || "0") : 0;
        if (level > state.maxLevel) state.maxLevel = level;
      };
      window.setInterval(sample, 30);
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watch);
    else watch();
  }, faults);
}

export interface VoiceProbe {
  readonly microphoneRequests: number;
  readonly liveTracks: number;
  readonly totalTracks: number;
  readonly clipPlays: number;
  readonly playingClips: number;
  readonly announcements: string[];
  readonly maxLevel: number;
}

export function probe(page: Page): Promise<VoiceProbe> {
  return page.evaluate(() => {
    const state = (window as unknown as {
      __nv: {
        microphoneRequests: number;
        tracks: MediaStreamTrack[];
        clipPlays: number;
        players: Set<HTMLMediaElement>;
        announcements: string[];
        maxLevel: number;
      };
    }).__nv;
    return {
      microphoneRequests: state.microphoneRequests,
      liveTracks: state.tracks.filter((track) => track.readyState === "live").length,
      totalTracks: state.tracks.length,
      clipPlays: state.clipPlays,
      playingClips: [...state.players].filter((player) => !player.paused).length,
      announcements: [...state.announcements],
      maxLevel: state.maxLevel,
    };
  });
}

/** Opens a prototype screen and waits until it is interactive. */
export async function openScreen(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await page.locator("html[data-nv-hydrated]").waitFor({ state: "attached" });
  await page.evaluate(() => document.fonts.ready);
}

export const mic = (page: Page) => page.locator("[data-nv-mic]");
export const voiceState = (page: Page) => page.locator("[data-nv-fixed='voice-bar']");
export const barStatus = (page: Page) => page.locator("[data-nv-fixed='voice-bar'] [role='status']");

export async function expectVoiceState(page: Page, state: string): Promise<void> {
  await expect(voiceState(page)).toHaveAttribute("data-voice-state", state);
}

/**
 * Waits until the fake microphone's audio actually reaches the page. With the browser's
 * audio processing on (as the app requests), Chrome delivers about 0.6 s of silence before
 * the first samples, and longer when the machine is busy; timing a recording from the tap
 * alone would make "no speech detected" depend on machine load.
 */
export async function waitForSound(page: Page): Promise<void> {
  await expect
    .poll(async () => (await probe(page)).maxLevel, { message: "synthetic audio reaches the level meter", timeout: 15_000 })
    .toBeGreaterThan(0.2);
}

/** Forgets the highest level seen, so the next recording waits for its own audio. */
export async function resetLevel(page: Page): Promise<void> {
  await page.evaluate(() => {
    (window as unknown as { __nv: { maxLevel: number } }).__nv.maxLevel = 0;
  });
}

/** Records about `ms` of audible (synthetic) sound with a tap to start and a tap to stop. */
export async function recordByTap(page: Page, ms = 1_000): Promise<void> {
  await resetLevel(page);
  await mic(page).click();
  await expectVoiceState(page, "recording");
  await waitForSound(page);
  await page.waitForTimeout(ms);
  await mic(page).click();
}

/** Attaches a screenshot to the test report (visual evidence for the gate review). */
export async function evidence(page: Page, testInfo: TestInfo, name: string): Promise<void> {
  await testInfo.attach(name, { body: await page.screenshot(), contentType: "image/png" });
}

/** Only same-origin requests are allowed; anything else is recorded and aborted. */
export async function blockExternal(page: Page, baseURL: string | undefined): Promise<string[]> {
  const origin = new URL(baseURL ?? "").origin;
  const blocked: string[] = [];
  await page.route("**/*", async (route) => {
    const url = route.request().url();
    if (url.startsWith("data:") || url.startsWith("blob:") || new URL(url).origin === origin) {
      await route.fallback();
      return;
    }
    blocked.push(url);
    await route.abort();
  });
  return blocked;
}
