import { describe, expect, it, vi } from "vitest";
import type { ConfirmedAnswer } from "@/core/voice/machine";
import type { SttResponse, TtsResponse } from "@/core/voice/speech-api";
import type { VoiceError } from "@/core/voice/states";
import {
  CaptureError,
  RECORDING_LIMIT_MS,
  SpeechServiceError,
  VoiceController,
  type AnswerStore,
  type CaptureAdapter,
  type CaptureCallbacks,
  type CaptureSession,
  type Clock,
  type PlaybackAdapter,
  type PlaybackCallbacks,
  type SpeechService,
  type TranscribeRequest,
} from "@/browser/voice/controller";

/*
 * The controller drives the real state machine with fake adapters: a fake microphone
 * (whose level we set), a manual clock, a scripted speech service and a fake player.
 */

class FakeClock implements Clock {
  time = 1_000;
  #timers = new Map<number, { callback: () => void; every: number; next: number }>();
  #id = 0;
  now = () => this.time;
  setInterval = (callback: () => void, ms: number) => {
    this.#id += 1;
    this.#timers.set(this.#id, { callback, every: ms, next: this.time + ms });
    return this.#id;
  };
  clearInterval = (id: unknown) => {
    this.#timers.delete(id as number);
  };
  get active() {
    return this.#timers.size;
  }
  /** Advances time, firing intervals (and feeding the microphone level) in order. */
  advance(ms: number, onStep?: () => void) {
    const end = this.time + ms;
    while (true) {
      const due = [...this.#timers.entries()].sort((a, b) => a[1].next - b[1].next)[0];
      if (!due || due[1].next > end) break;
      this.time = due[1].next;
      due[1].next += due[1].every;
      onStep?.();
      due[1].callback();
    }
    this.time = end;
  }
}

class FakeMicrophone implements CaptureAdapter {
  unsupported: VoiceError | null = null;
  failWith: VoiceError | null = null;
  level = 0.1; // RMS fed on every clock step: 0.1 is clearly speech, 0 is silence
  starts = 0;
  open = 0; // sessions holding the microphone
  sessions: { cancelled: boolean; stopped: boolean; callbacks: CaptureCallbacks }[] = [];
  #pending: ((session: CaptureSession) => void) | null = null;
  holdPermission = false;

  check() {
    return this.unsupported;
  }

  start(callbacks: CaptureCallbacks): Promise<CaptureSession> {
    this.starts += 1;
    if (this.failWith) return Promise.reject(new CaptureError(this.failWith));
    const record = { cancelled: false, stopped: false, callbacks };
    this.sessions.push(record);
    this.open += 1;
    const release = () => {
      if (!record.cancelled && !record.stopped) this.open -= 1;
    };
    const session: CaptureSession = {
      mimeType: "audio/webm;codecs=opus",
      levelAvailable: () => true,
      stop: async () => {
        release();
        record.stopped = true;
        return new Blob([new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3])], { type: "audio/webm" });
      },
      cancel: () => {
        release();
        record.cancelled = true;
      },
    };
    if (this.holdPermission) return new Promise((resolve) => (this.#pending = () => resolve(session)));
    return Promise.resolve(session);
  }

  grantPending() {
    this.#pending?.({} as CaptureSession);
    this.#pending = null;
  }

  /** Feeds the current level to the newest session (as the analyser would every step). */
  feed(ms = 200) {
    this.sessions.at(-1)?.callbacks.onLevel(this.level, ms);
  }
}

const sttResponse = (text = "simulated words ₹2,40,000"): SttResponse => ({
  transcript: text,
  language: "ta-IN",
  source: "mock",
  providerId: "mock-stt",
  simulated: true,
  notice: "Simulated transcript",
  audio: { bytes: 7, mimeType: "audio/webm", durationMs: 2000 },
});

const ttsResponse: TtsResponse = {
  source: "mock",
  providerId: "mock-tts",
  kind: "demonstrationTone",
  mimeType: "audio/wav",
  durationMs: 1000,
  audioBase64: "UklGRiQAAABXQVZF",
  notice: "Demonstration sound, not speech",
};

class FakeSpeech implements SpeechService {
  transcribeCalls: TranscribeRequest[] = [];
  synthesizeCalls = 0;
  sttResult: () => Promise<SttResponse> = async () => sttResponse();
  ttsResult: () => Promise<TtsResponse> = async () => ttsResponse;
  transcribe(request: TranscribeRequest) {
    this.transcribeCalls.push(request);
    return this.sttResult();
  }
  synthesize() {
    this.synthesizeCalls += 1;
    return this.ttsResult();
  }
}

class FakePlayer implements PlaybackAdapter {
  primed = 0;
  plays = 0;
  stops = 0;
  playing = 0;
  blockNext = false;
  callbacks: PlaybackCallbacks | null = null;
  prime() {
    this.primed += 1;
  }
  async play(_clip: TtsResponse, callbacks: PlaybackCallbacks) {
    this.plays += 1;
    this.callbacks = callbacks;
    if (this.blockNext) {
      this.blockNext = false;
      return "blocked" as const;
    }
    this.playing = 1;
    return "playing" as const;
  }
  stop() {
    this.stops += 1;
    this.playing = 0;
  }
  dispose() {
    this.stop();
  }
}

class MemoryStore implements AnswerStore {
  saved: ConfirmedAnswer[] = [];
  load() {
    return [...this.saved];
  }
  save(answers: readonly ConfirmedAnswer[]) {
    this.saved = [...answers];
  }
  clear() {
    this.saved = [];
  }
}

function setup() {
  const clock = new FakeClock();
  const mic = new FakeMicrophone();
  const speech = new FakeSpeech();
  const player = new FakePlayer();
  const store = new MemoryStore();
  const controller = new VoiceController({ locale: "ta", purpose: "question", capture: mic, speech, player, store, clock });
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
  /** Records for `ms` with the microphone level fed on every step. */
  const speak = (ms: number) => clock.advance(ms, () => mic.feed());
  return { clock, mic, speech, player, store, controller, flush, speak, state: () => controller.getSnapshot() };
}

describe("voice controller: recording", () => {
  it("asks for the microphone only when told to, records, and releases it when stopped", async () => {
    const t = setup();
    expect(t.mic.starts).toBe(0); // creating the controller never touches the microphone
    await t.controller.startRecording();
    expect(t.state().state).toBe("recording");
    expect(t.mic.open).toBe(1);
    t.speak(2_000);
    expect(t.state().elapsedMs).toBe(2_000);
    t.controller.stopRecording();
    await t.flush();
    expect(t.mic.open).toBe(0);
    expect(t.state().state).toBe("review");
    expect(t.speech.transcribeCalls[0]).toMatchObject({ language: "ta-IN", purpose: "question", durationMs: 2_000 });
  });

  it("stops by itself at the 25-second limit and sends the recording", async () => {
    const t = setup();
    await t.controller.startRecording();
    t.speak(RECORDING_LIMIT_MS + 400);
    await t.flush();
    expect(t.mic.open).toBe(0);
    expect(t.clock.active).toBe(0);
    expect(t.speech.transcribeCalls[0]?.durationMs).toBe(RECORDING_LIMIT_MS);
    expect(t.state()).toMatchObject({ state: "review", notice: "limitReached" });
  });

  it("ignores repeated starts: one microphone request, one recording", async () => {
    const t = setup();
    t.mic.holdPermission = true;
    void t.controller.startRecording();
    void t.controller.startRecording();
    t.controller.toggle();
    expect(t.mic.starts).toBe(1);
  });

  it("releases a microphone that is granted after the user cancelled", async () => {
    const t = setup();
    t.mic.holdPermission = true;
    const started = t.controller.startRecording();
    t.controller.cancel();
    t.mic.grantPending();
    await started;
    expect(t.state().state).toBe("idle");
    expect(t.mic.sessions[0]?.cancelled).toBe(true);
    expect(t.mic.open).toBe(0);
  });

  it("cancelling discards the recording: nothing is sent and the mic is released", async () => {
    const t = setup();
    await t.controller.startRecording();
    t.speak(1_000);
    t.controller.cancel();
    await t.flush();
    expect(t.mic.open).toBe(0);
    expect(t.speech.transcribeCalls).toHaveLength(0);
    expect(t.state()).toMatchObject({ state: "idle", notice: "cancelled" });
  });

  it("detaching (navigation, unmount, page hide) releases the microphone and stops audio", async () => {
    const t = setup();
    await t.controller.startRecording();
    t.controller.detach();
    expect(t.mic.open).toBe(0);
    expect(t.clock.active).toBe(0);
    expect(t.player.stops).toBeGreaterThan(0);
    // A detached controller does not start the microphone again.
    await t.controller.startRecording();
    expect(t.mic.starts).toBe(1);
  });

  it("a hold released while a slow microphone starts stops as soon as it is ready (no prompt shown)", async () => {
    const t = setup();
    t.mic.holdPermission = true;
    const started = t.controller.startRecording();
    t.clock.advance(300); // the microphone takes 0.3 s to start; the user already let go
    t.controller.releaseHold();
    t.mic.grantPending();
    await started;
    await t.flush();
    expect(t.state().state).toBe("tooQuiet"); // too short to send; the user is told
    expect(t.mic.open).toBe(0);
  });

  it("after a real permission prompt (slow), a release keeps recording as tap-to-toggle", async () => {
    const t = setup();
    t.mic.holdPermission = true;
    const started = t.controller.startRecording();
    t.controller.releaseHold();
    t.clock.advance(2_500); // the user read the prompt and pressed Allow
    t.mic.grantPending();
    await started;
    expect(t.state().state).toBe("recording");
  });

  it("hiding the page while the recording is being sent does not discard it", async () => {
    const t = setup();
    let resolve: (value: SttResponse) => void = () => undefined;
    t.speech.sttResult = () => new Promise((done) => (resolve = done));
    await t.controller.startRecording();
    t.speak(2_000);
    t.controller.stopRecording();
    await t.flush();
    t.controller.interrupt();
    expect(t.state().state).toBe("processing");
    resolve(sttResponse());
    await t.flush();
    expect(t.state().state).toBe("review");
  });

  it("after the page is restored, Send again still has the kept recording", async () => {
    const t = setup();
    t.speech.sttResult = async () => {
      throw new SpeechServiceError("offline");
    };
    await t.controller.startRecording();
    t.speak(2_000);
    t.controller.stopRecording();
    await t.flush();
    t.controller.detach(); // page hidden into the back/forward cache
    t.controller.attach(); // and restored
    t.speech.sttResult = async () => sttResponse();
    t.controller.resend();
    await t.flush();
    expect(t.state().state).toBe("review");
  });

  it("a hidden page cancels the recording instead of recording in the background", async () => {
    const t = setup();
    await t.controller.startRecording();
    t.controller.interrupt();
    expect(t.mic.open).toBe(0);
    expect(t.state()).toMatchObject({ state: "idle", notice: "interrupted" });
  });

  it("a press-and-hold release stops the recording, but not during the permission prompt", async () => {
    const t = setup();
    t.mic.holdPermission = true;
    const started = t.controller.startRecording();
    t.controller.releaseHold(); // still asking: tap-to-toggle continues
    expect(t.state().state).toBe("requestingPermission");
    t.controller.cancel();
    t.mic.grantPending();
    await started;
    t.mic.holdPermission = false;
    await t.controller.startRecording();
    t.speak(1_000);
    t.controller.releaseHold();
    await t.flush();
    expect(t.state().state).toBe("review");
  });
});

describe("voice controller: silence", () => {
  it("shows a quiet hint after 3 s and discards a silent recording after 8 s", async () => {
    const t = setup();
    t.mic.level = 0;
    await t.controller.startRecording();
    t.speak(3_200);
    expect(t.state()).toMatchObject({ state: "recording", quiet: true });
    t.speak(5_000);
    expect(t.state().state).toBe("tooQuiet");
    expect(t.mic.open).toBe(0);
    expect(t.speech.transcribeCalls).toHaveLength(0);
  });

  it("a short silent recording stopped by the user is not sent", async () => {
    const t = setup();
    t.mic.level = 0;
    await t.controller.startRecording();
    t.speak(1_500);
    t.controller.stopRecording();
    await t.flush();
    expect(t.state().state).toBe("tooQuiet");
    expect(t.speech.transcribeCalls).toHaveLength(0);
  });
});

describe("voice controller: errors", () => {
  it.each(["micDenied", "noMic", "micBusy", "unsupported"] as const)("maps a %s microphone failure to an error", async (error) => {
    const t = setup();
    t.mic.failWith = error;
    await t.controller.startRecording();
    expect(t.state()).toMatchObject({ state: "error", error });
    expect(t.mic.open).toBe(0);
  });

  it("checks support before asking for the microphone", async () => {
    const t = setup();
    t.mic.unsupported = "unsupported";
    await t.controller.startRecording();
    expect(t.mic.starts).toBe(0);
    expect(t.state()).toMatchObject({ state: "error", error: "unsupported" });
  });

  it("an unplugged microphone ends the recording with an error and releases it", async () => {
    const t = setup();
    await t.controller.startRecording();
    t.mic.sessions[0]?.callbacks.onFailure("noMic");
    expect(t.state()).toMatchObject({ state: "error", error: "noMic" });
    expect(t.clock.active).toBe(0);
  });

  it("keeps the recording after a network failure and sends it again on request", async () => {
    const t = setup();
    t.speech.sttResult = async () => {
      throw new SpeechServiceError("offline");
    };
    await t.controller.startRecording();
    t.speak(2_000);
    t.controller.stopRecording();
    await t.flush();
    expect(t.state()).toMatchObject({ state: "error", error: "offline", canResend: true });
    t.speech.sttResult = async () => sttResponse();
    t.controller.resend();
    await t.flush();
    expect(t.state().state).toBe("review");
    expect(t.speech.transcribeCalls).toHaveLength(2);
    expect(t.speech.transcribeCalls[1]?.audio).toBe(t.speech.transcribeCalls[0]?.audio);
  });

  it("a rejected recording cannot be resent: the user records again", async () => {
    const t = setup();
    t.speech.sttResult = async () => {
      throw new SpeechServiceError("uploadFailed", 413);
    };
    await t.controller.startRecording();
    t.speak(2_000);
    t.controller.stopRecording();
    await t.flush();
    expect(t.state()).toMatchObject({ state: "error", error: "uploadFailed", canResend: false });
    t.controller.resend();
    expect(t.speech.transcribeCalls).toHaveLength(1);
  });

  it("an unexpected failure is reported as an invalid response", async () => {
    const t = setup();
    t.speech.sttResult = async () => {
      throw new TypeError("boom");
    };
    await t.controller.startRecording();
    t.speak(2_000);
    t.controller.stopRecording();
    await t.flush();
    expect(t.state()).toMatchObject({ state: "error", error: "invalidResponse" });
  });

  it("a cancelled upload is aborted and its late result ignored", async () => {
    const t = setup();
    let resolve: (value: SttResponse) => void = () => undefined;
    t.speech.sttResult = () => new Promise((done) => (resolve = done));
    await t.controller.startRecording();
    t.speak(2_000);
    t.controller.stopRecording();
    await t.flush();
    expect(t.state().state).toBe("processing");
    const signal = t.speech.transcribeCalls[0]?.signal;
    t.controller.cancel();
    expect(signal?.aborted).toBe(true);
    resolve(sttResponse());
    await t.flush();
    expect(t.state().state).toBe("idle");
  });
});

describe("voice controller: confirming answers", () => {
  it("never uses a transcript until it is confirmed, and records whether it was edited", async () => {
    const t = setup();
    await t.controller.startRecording();
    t.speak(2_000);
    t.controller.stopRecording();
    await t.flush();
    expect(t.state().confirmed).toHaveLength(0);
    expect(t.controller.confirm("   ")).toBe(false);
    expect(t.controller.confirm("my corrected words")).toBe(true);
    expect(t.state().confirmed[0]).toMatchObject({ text: "my corrected words", origin: "voice", simulated: true, edited: true });
    expect(t.store.saved).toHaveLength(1);
  });

  it("recording again keeps earlier answers; typed answers are saved too", async () => {
    const t = setup();
    for (const text of ["first", "second"]) {
      await t.controller.startRecording();
      t.speak(1_000);
      t.controller.stopRecording();
      await t.flush();
      t.controller.confirm(text);
    }
    t.controller.setMode("compose");
    expect(t.controller.submitTyped("typed third")).toBe(true);
    expect(t.state().confirmed.map((answer) => `${answer.origin}:${answer.text}`)).toEqual([
      "voice:first",
      "voice:second",
      "typed:typed third",
    ]);
  });

  it("restores saved answers and clears them on request", () => {
    const t = setup();
    t.store.saved = [
      { id: "a", text: "kept", language: "ta", origin: "typed", simulated: false, edited: false, confirmedAt: 1 },
    ];
    t.controller.restore();
    expect(t.state().confirmed).toHaveLength(1);
    expect(t.controller.clearAnswers()).toBe(1);
    expect(t.state().confirmed).toHaveLength(0);
    expect(t.store.saved).toHaveLength(0);
  });

  it("switching to typing while recording releases the microphone", async () => {
    const t = setup();
    await t.controller.startRecording();
    t.controller.setMode("compose");
    expect(t.mic.open).toBe(0);
    expect(t.state()).toMatchObject({ state: "idle", mode: "compose" });
  });
});

describe("voice controller: playback", () => {
  it("primes audio inside the tap, plays the demo clip and returns to idle when it ends", async () => {
    const t = setup();
    t.controller.play("text");
    expect(t.player.primed).toBe(1);
    expect(t.state().playback).toEqual({ status: "loading", kind: null });
    await t.flush();
    expect(t.state().playback).toEqual({ status: "playing", kind: "demonstrationTone" });
    t.player.callbacks?.onEnded();
    expect(t.state().state).toBe("idle");
  });

  it("stop cancels a pending request and the clip never starts", async () => {
    const t = setup();
    let resolve: (value: TtsResponse) => void = () => undefined;
    t.speech.ttsResult = () => new Promise((done) => (resolve = done));
    t.controller.play("text");
    t.controller.stopPlayback();
    resolve(ttsResponse);
    await t.flush();
    expect(t.player.plays).toBe(0);
    expect(t.state().state).toBe("idle");
  });

  it("a new play replaces the current one (never two at once)", async () => {
    const t = setup();
    t.controller.play("one");
    await t.flush();
    t.controller.play("two");
    await t.flush();
    expect(t.player.playing).toBe(1);
    expect(t.player.stops).toBeGreaterThan(0);
  });

  it("a blocked autoplay waits for a tap, then plays the clip already fetched", async () => {
    const t = setup();
    t.player.blockNext = true;
    t.controller.play("text");
    await t.flush();
    expect(t.state()).toMatchObject({ state: "idle", playbackBlocked: true });
    t.controller.resumePlayback();
    await t.flush();
    expect(t.speech.synthesizeCalls).toBe(1);
    expect(t.state().playback?.status).toBe("playing");
  });

  it("a failed request is reported, and recording stops playback first", async () => {
    const t = setup();
    t.speech.ttsResult = async () => {
      throw new SpeechServiceError("providerUnavailable", 503);
    };
    t.controller.play("text");
    await t.flush();
    expect(t.state()).toMatchObject({ state: "idle", playbackError: "providerUnavailable" });
    t.speech.ttsResult = async () => ttsResponse;
    t.controller.play("text");
    await t.flush();
    await t.controller.startRecording();
    expect(t.player.playing).toBe(0);
    expect(t.state().state).toBe("recording");
  });
});

describe("voice controller: design preview", () => {
  it("shows a state without hardware and leaves the preview on the first action", async () => {
    const clock = new FakeClock();
    const mic = new FakeMicrophone();
    const controller = new VoiceController({
      locale: "en",
      purpose: "question",
      capture: mic,
      speech: new FakeSpeech(),
      player: new FakePlayer(),
      clock,
      preview: { state: "recording", elapsedMs: 7_000 },
    });
    expect(controller.getSnapshot().state).toBe("recording");
    controller.detach(); // React Strict Mode clean-up keeps the preview
    controller.attach();
    expect(controller.getSnapshot().state).toBe("recording");
    controller.toggle(); // leaves the preview, then starts a real recording
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mic.starts).toBe(1);
    expect(controller.getSnapshot().state).toBe("recording");
    expect(vi.isMockFunction(globalThis.fetch)).toBe(true);
  });
});
