import { AUDIO_LIMITS } from "@/core/audio/formats";
import { levelFromRms, NO_SPEECH, SPEECH_DETECTION, trackSpeech, type SpeechActivity } from "@/core/audio/level";
import type { Locale } from "@/core/i18n/locales";
import {
  CAPTURE_BUSY_STATES,
  initialVoiceSnapshot,
  transition,
  type ConfirmedAnswer,
  type VoiceEvent,
  type VoiceSnapshot,
} from "@/core/voice/machine";
import {
  localeForSpeechLanguage,
  speechLanguageFor,
  type SpeechLanguage,
  type SpeechPurpose,
  type SttResponse,
  type TtsResponse,
} from "@/core/voice/speech-api";
import { RECORDING_LIMIT_SECONDS, VOICE_ERROR_RECOVERY, type VoiceError } from "@/core/voice/states";

/*
 * The voice session controller. It owns every side effect (microphone, recorder, uploads,
 * playback) and moves the pure state machine in src/core/voice/machine.ts. It has no
 * React and no direct DOM access: the platform adapters below are injected, so the same
 * logic is unit-tested with fakes and can later drive the mobile app.
 *
 * Guarantees:
 * - the microphone is requested only from an explicit call (a user action);
 * - one capture or playback at a time: a stale result (older attempt) is ignored, and a
 *   capture that finishes starting after it was cancelled is released at once;
 * - microphone tracks are released when recording stops, is cancelled, fails, or the
 *   controller is detached (navigation, unmount, page hide);
 * - a recording never runs past the limit, and one with no speech for 8 s is discarded.
 */

// ---- Adapters (implemented for browsers in src/browser/audio and src/browser/speech) ----

export class CaptureError extends Error {
  constructor(readonly kind: VoiceError) {
    super(kind);
    this.name = "CaptureError";
  }
}

export interface CaptureCallbacks {
  /** One analyser reading: RMS of the latest samples, and the time since the previous reading. */
  readonly onLevel: (rms: number, intervalMs: number) => void;
  /** The device or recorder failed while recording (for example, the microphone was unplugged). */
  readonly onFailure: (error: VoiceError) => void;
}

export interface CaptureSession {
  readonly mimeType: string;
  /** False when the browser could not measure the level (then speech detection is skipped). */
  readonly levelAvailable: () => boolean;
  /** Stops recording, releases the microphone and resolves with the recording. */
  stop(): Promise<Blob>;
  /** Discards the recording and releases the microphone. Safe to call more than once. */
  cancel(): void;
}

export interface CaptureAdapter {
  /** Null when recording can work here; otherwise the error to show (checked before asking). */
  check(): VoiceError | null;
  /** Asks for the microphone and starts recording. Rejects with a CaptureError. */
  start(callbacks: CaptureCallbacks): Promise<CaptureSession>;
}

export class SpeechServiceError extends Error {
  constructor(
    readonly kind: VoiceError,
    readonly status?: number,
  ) {
    super(kind);
    this.name = "SpeechServiceError";
  }
}

export interface TranscribeRequest {
  readonly audio: Blob;
  readonly mimeType: string;
  readonly durationMs: number;
  readonly language: SpeechLanguage;
  readonly purpose: SpeechPurpose;
  /** Answers already confirmed in this session (the mock uses it to move a demo along). */
  readonly turn?: number;
  readonly signal: AbortSignal;
}

export interface SynthesizeRequest {
  readonly text: string;
  readonly language: SpeechLanguage;
  readonly signal: AbortSignal;
}

export interface SpeechService {
  /** Rejects with SpeechServiceError, or with an AbortError when `signal` is aborted. */
  transcribe(request: TranscribeRequest): Promise<SttResponse>;
  synthesize(request: SynthesizeRequest): Promise<TtsResponse>;
}

export interface PlaybackCallbacks {
  readonly onLevel: (level: number) => void;
  readonly onEnded: () => void;
  readonly onError: () => void;
}

export interface PlaybackAdapter {
  /** Called synchronously inside the user's tap, so playback after a request is allowed. */
  prime(): void;
  /**
   * Starts the clip. "blocked" when the browser refused to play without a new tap;
   * "superseded" when stop() or another play() replaced it while it was starting.
   */
  play(clip: TtsResponse, callbacks: PlaybackCallbacks): Promise<"playing" | "blocked" | "superseded">;
  stop(): void;
  dispose(): void;
}

export interface AnswerStore {
  load(): ConfirmedAnswer[];
  save(answers: readonly ConfirmedAnswer[]): void;
  clear(): void;
}

export interface Clock {
  now(): number;
  setInterval(callback: () => void, ms: number): unknown;
  clearInterval(id: unknown): void;
}

const systemClock: Clock = {
  now: () => Date.now(),
  setInterval: (callback, ms) => setInterval(callback, ms),
  clearInterval: (id) => clearInterval(id as ReturnType<typeof setInterval>),
};

export const RECORDING_LIMIT_MS = RECORDING_LIMIT_SECONDS * 1000;
const TICK_MS = 200;
/** A microphone that becomes ready faster than this was not waiting for a permission prompt. */
const PROMPT_THRESHOLD_MS = 1_000;

export interface VoiceControllerOptions {
  readonly locale: Locale;
  readonly purpose: SpeechPurpose;
  readonly capture: CaptureAdapter;
  readonly speech: SpeechService;
  readonly player: PlaybackAdapter;
  readonly store?: AnswerStore;
  readonly clock?: Clock;
  /**
   * Design preview only: start in a given state without any hardware. The first user
   * action leaves the preview (states that need hardware reset to idle first).
   */
  readonly preview?: Partial<VoiceSnapshot>;
  readonly createId?: () => string;
}

interface PendingRecording {
  readonly blob: Blob;
  readonly mimeType: string;
  readonly durationMs: number;
}

const HARDWARE_STATES = new Set(["requestingPermission", "recording", "processing", "speaking"]);

let idCounter = 0;
const defaultId = () => `answer-${Date.now().toString(36)}-${(idCounter += 1)}`;

export class VoiceController {
  readonly #options: VoiceControllerOptions;
  readonly #clock: Clock;
  #snapshot: VoiceSnapshot;
  #preview: boolean;
  #attached = true;
  readonly #listeners = new Set<() => void>();
  readonly #levelListeners = new Set<(level: number) => void>();

  #session: CaptureSession | null = null;
  #ticker: unknown = null;
  #startedAt = 0;
  #activity: SpeechActivity = NO_SPEECH;
  #pending: PendingRecording | null = null;
  #request: AbortController | null = null;
  #lastClip: TtsResponse | null = null;
  #lastText: string | null = null;
  #requestedAt = 0;
  #releasedWhileRequesting = false;

  constructor(options: VoiceControllerOptions) {
    this.#options = options;
    this.#clock = options.clock ?? systemClock;
    this.#preview = options.preview !== undefined;
    this.#snapshot = initialVoiceSnapshot(options.preview);
  }

  // ---- Subscription (useSyncExternalStore-compatible) ----

  readonly getSnapshot = (): VoiceSnapshot => this.#snapshot;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  /** Level 0–1 for the ring, outside React state (it changes many times a second). */
  onLevel(listener: (level: number) => void): () => void {
    this.#levelListeners.add(listener);
    return () => this.#levelListeners.delete(listener);
  }

  #emitLevel(level: number): void {
    for (const listener of this.#levelListeners) listener(level);
  }

  #dispatch(event: VoiceEvent): boolean {
    const previous = this.#snapshot;
    const next = transition(previous, event);
    if (next === previous) return false;
    this.#snapshot = next;
    if (next.confirmed !== previous.confirmed && event.type !== "RESTORE") {
      if (next.confirmed.length === 0) this.#options.store?.clear();
      else this.#options.store?.save(next.confirmed);
    }
    for (const listener of this.#listeners) listener();
    return true;
  }

  /** The first real action ends a design preview; states that need hardware reset to idle. */
  #leavePreview(): void {
    if (!this.#preview) return;
    this.#preview = false;
    if (HARDWARE_STATES.has(this.#snapshot.state)) {
      this.#snapshot = initialVoiceSnapshot({
        mode: this.#snapshot.mode,
        confirmed: this.#snapshot.confirmed,
        attempt: this.#snapshot.attempt + 1,
      });
      for (const listener of this.#listeners) listener();
    }
  }

  // ---- Lifecycle ----

  /** Loads answers confirmed earlier in this browser session (call once mounted). */
  restore(): void {
    const saved = this.#options.store?.load() ?? [];
    if (saved.length > 0) this.#dispatch({ type: "RESTORE", confirmed: saved });
  }

  attach(): void {
    this.#attached = true;
  }

  /** Releases the microphone, cancels requests and stops audio (unmount, navigation, page hide). */
  detach(): void {
    this.#attached = false;
    this.#stopTicker();
    this.#session?.cancel();
    this.#session = null;
    this.#abortRequest();
    // A kept recording holds no hardware: keep it, so "Send again" still works after the page
    // is restored from the back/forward cache.
    this.#options.player.stop();
    // A design preview has no hardware to release, and keeps its state (React Strict Mode
    // runs effect clean-ups once during development).
    if (!this.#preview) {
      if (CAPTURE_BUSY_STATES.has(this.#snapshot.state)) this.#dispatch({ type: "CANCEL", reason: "hidden" });
      if (this.#snapshot.state === "speaking") this.#dispatch({ type: "STOP_PLAYBACK" });
    }
    this.#emitLevel(0);
  }

  dispose(): void {
    this.detach();
    this.#options.player.dispose();
    this.#listeners.clear();
    this.#levelListeners.clear();
  }

  // ---- Recording ----

  /** Mic button: start when possible, stop when recording; ignored while busy. */
  toggle(): void {
    this.#leavePreview();
    if (this.#snapshot.state === "recording") this.stopRecording();
    else void this.startRecording();
  }

  /** Must be called from a user action: this is what asks for the microphone. */
  async startRecording(): Promise<void> {
    this.#leavePreview();
    if (!this.#attached) return;
    if (!this.#dispatch({ type: "REQUEST_MIC" })) return; // already requesting, recording or sending
    this.#abortRequest();
    this.#options.player.stop();
    this.#pending = null;
    this.#requestedAt = this.#clock.now();
    this.#releasedWhileRequesting = false;
    const attempt = this.#snapshot.attempt;

    const unsupported = this.#options.capture.check();
    if (unsupported) {
      this.#dispatch({ type: "MIC_FAILED", attempt, error: unsupported });
      return;
    }

    let session: CaptureSession;
    try {
      session = await this.#options.capture.start({
        onLevel: (rmsValue, intervalMs) => this.#onCaptureLevel(attempt, rmsValue, intervalMs),
        onFailure: (error) => this.#onCaptureFailure(attempt, error),
      });
    } catch (error) {
      this.#dispatch({ type: "MIC_FAILED", attempt, error: error instanceof CaptureError ? error.kind : "captureFailed" });
      return;
    }

    // Cancelled, replaced or detached while the permission prompt was open: release at once.
    if (!this.#attached || attempt !== this.#snapshot.attempt || this.#snapshot.state !== "requestingPermission") {
      session.cancel();
      return;
    }
    this.#session = session;
    this.#startedAt = this.#clock.now();
    this.#activity = NO_SPEECH;
    this.#dispatch({ type: "MIC_READY", attempt });
    this.#ticker = this.#clock.setInterval(() => this.#tick(attempt), TICK_MS);
    // A push-to-talk hold was released while a slow microphone was still starting (no
    // permission prompt was shown: it was ready quickly). Honour the release: stop now. The
    // clip is too short to send, so the user sees "We can't hear you" and can hold longer.
    if (this.#releasedWhileRequesting && this.#clock.now() - this.#requestedAt < PROMPT_THRESHOLD_MS) this.stopRecording();
  }

  /** Finishes the recording and sends it. */
  stopRecording(): void {
    void this.#finish("user");
  }

  /**
   * End of a press-and-hold: stops the recording. If the microphone is still starting, the
   * release is remembered: when it becomes ready quickly it stops at once; after a real
   * permission prompt (slow) the recording continues as tap-to-toggle.
   */
  releaseHold(): void {
    if (this.#snapshot.state === "recording") this.stopRecording();
    else if (this.#snapshot.state === "requestingPermission") this.#releasedWhileRequesting = true;
  }

  /** Discards the recording or request in progress. Nothing is sent after this. */
  cancel(): void {
    this.#leavePreview();
    this.#cancelCapture("user");
  }

  /**
   * The page was hidden: never keep recording in the background. A recording already being
   * sent (processing) holds no microphone and is not thrown away.
   */
  interrupt(): void {
    const { state } = this.#snapshot;
    if (state === "recording" || state === "requestingPermission") this.#cancelCapture("hidden");
  }

  #cancelCapture(reason: "user" | "hidden"): void {
    if (!CAPTURE_BUSY_STATES.has(this.#snapshot.state)) return;
    this.#stopTicker();
    this.#session?.cancel();
    this.#session = null;
    this.#abortRequest();
    this.#pending = null;
    this.#dispatch({ type: "CANCEL", reason });
    this.#emitLevel(0);
  }

  #onCaptureLevel(attempt: number, rmsValue: number, intervalMs: number): void {
    if (attempt !== this.#snapshot.attempt || this.#snapshot.state !== "recording") return;
    this.#activity = trackSpeech(this.#activity, rmsValue, intervalMs);
    // Any real audio (even a quiet room) reports a level above zero; exact zeros mean the
    // browser is still starting its audio processing (the UI waits for audio before "Listening").
    this.#emitLevel(Math.max(levelFromRms(rmsValue), rmsValue > 0 ? 0.001 : 0));
  }

  #onCaptureFailure(attempt: number, error: VoiceError): void {
    if (attempt !== this.#snapshot.attempt) return;
    this.#stopTicker();
    this.#session?.cancel();
    this.#session = null;
    this.#dispatch({ type: "MIC_FAILED", attempt, error });
    this.#emitLevel(0);
  }

  #tick(attempt: number): void {
    if (attempt !== this.#snapshot.attempt || this.#snapshot.state !== "recording") {
      this.#stopTicker();
      return;
    }
    const elapsed = this.#clock.now() - this.#startedAt;
    if (elapsed >= RECORDING_LIMIT_MS) {
      void this.#finish("limit");
      return;
    }
    const measurable = this.#session?.levelAvailable() ?? false;
    const heard = this.#activity.heardSpeech || !measurable;
    if (!heard && elapsed >= SPEECH_DETECTION.giveUpAfterMs) {
      this.#stopTicker();
      this.#session?.cancel();
      this.#session = null;
      this.#dispatch({ type: "NO_SPEECH", attempt });
      this.#emitLevel(0);
      return;
    }
    this.#dispatch({
      type: "TICK",
      attempt,
      // Whole seconds: the display changes once a second, so React re-renders once a second.
      elapsedMs: Math.floor(elapsed / 1000) * 1000,
      quiet: !heard && elapsed >= SPEECH_DETECTION.quietHintAfterMs,
    });
  }

  async #finish(reason: "user" | "limit"): Promise<void> {
    const session = this.#session;
    if (this.#snapshot.state !== "recording" || !session) return;
    const attempt = this.#snapshot.attempt;
    this.#stopTicker();
    this.#session = null;
    const elapsedMs = Math.min(this.#clock.now() - this.#startedAt, RECORDING_LIMIT_MS);
    const heard = this.#activity.heardSpeech || !session.levelAvailable();
    this.#dispatch({ type: "STOP", attempt, elapsedMs, reason });
    this.#emitLevel(0);

    let blob: Blob;
    try {
      blob = await session.stop();
    } catch {
      if (attempt === this.#snapshot.attempt) this.#dispatch({ type: "UPLOAD_FAILED", attempt, error: "captureFailed" });
      return;
    }
    if (attempt !== this.#snapshot.attempt) return; // cancelled while the recorder was finishing
    if (!heard || elapsedMs < AUDIO_LIMITS.minDurationMs || blob.size === 0) {
      this.#dispatch({ type: "NO_SPEECH", attempt });
      return;
    }
    this.#pending = { blob, mimeType: session.mimeType, durationMs: Math.round(elapsedMs) };
    await this.#upload(attempt);
  }

  async #upload(attempt: number): Promise<void> {
    const pending = this.#pending;
    if (!pending) return;
    const request = new AbortController();
    this.#request = request;
    try {
      const result = await this.#options.speech.transcribe({
        audio: pending.blob,
        mimeType: pending.mimeType,
        durationMs: pending.durationMs,
        language: speechLanguageFor(this.#options.locale),
        purpose: this.#options.purpose,
        turn: this.#snapshot.confirmed.length,
        signal: request.signal,
      });
      if (attempt !== this.#snapshot.attempt) return;
      this.#pending = null;
      this.#dispatch({
        type: "TRANSCRIBED",
        attempt,
        transcript: {
          text: result.transcript,
          language: localeForSpeechLanguage(result.language),
          source: result.source,
          providerId: result.providerId,
          simulated: result.simulated,
        },
      });
    } catch (error) {
      if (attempt !== this.#snapshot.attempt || request.signal.aborted) return;
      const kind: VoiceError = error instanceof SpeechServiceError ? error.kind : "invalidResponse";
      if (VOICE_ERROR_RECOVERY[kind] !== "sendAgain") this.#pending = null;
      this.#dispatch({ type: "UPLOAD_FAILED", attempt, error: kind });
    } finally {
      if (this.#request === request) this.#request = null;
    }
  }

  /** Sends the kept recording again (after a network or service failure). */
  resend(): void {
    this.#leavePreview();
    if (!this.#pending) return;
    if (!this.#dispatch({ type: "RESEND" })) return;
    void this.#upload(this.#snapshot.attempt);
  }

  // ---- Transcript check and answers ----

  /** Confirms the checked (possibly edited) transcript. Returns false if there was nothing to confirm. */
  confirm(text: string): boolean {
    this.#leavePreview();
    const transcript = this.#snapshot.transcript;
    const clean = text.trim();
    if (this.#snapshot.state !== "review" || !transcript || clean === "") return false;
    return this.#dispatch({
      type: "CONFIRM",
      answer: {
        id: (this.#options.createId ?? defaultId)(),
        text: clean,
        language: transcript.language,
        origin: "voice",
        simulated: transcript.simulated,
        edited: clean !== transcript.text.trim(),
        confirmedAt: this.#clock.now(),
      },
    });
  }

  /** Typed answers are the user's own words, so they are confirmed as sent. */
  submitTyped(text: string): boolean {
    this.#leavePreview();
    const clean = text.trim();
    if (clean === "") return false;
    return this.#dispatch({
      type: "TYPED",
      answer: {
        id: (this.#options.createId ?? defaultId)(),
        text: clean,
        language: this.#options.locale,
        origin: "typed",
        simulated: false,
        edited: false,
        confirmedAt: this.#clock.now(),
      },
    });
  }

  /** Closes the transcript check, an error or the "too quiet" message without acting. */
  dismiss(): void {
    this.#leavePreview();
    if (this.#snapshot.state === "error") this.#pending = null;
    this.#dispatch({ type: "DISMISS" });
  }

  setMode(mode: "voice" | "compose"): void {
    this.#leavePreview();
    if (mode === "compose" && CAPTURE_BUSY_STATES.has(this.#snapshot.state)) {
      this.#stopTicker();
      this.#session?.cancel();
      this.#session = null;
      this.#abortRequest();
      this.#pending = null;
      this.#emitLevel(0);
    }
    this.#dispatch({ type: "SET_MODE", mode });
  }

  /** Removes the answers confirmed in this session from this device. Returns how many were removed. */
  clearAnswers(): number {
    const count = this.#snapshot.confirmed.length;
    this.#dispatch({ type: "CLEAR_ANSWERS" });
    this.#options.store?.clear();
    return count;
  }

  // ---- Playback ----

  /** Plays `text` through text-to-speech (mock: a labelled demonstration sound). Call from a tap. */
  play(text: string): void {
    this.#leavePreview();
    if (!this.#attached) return;
    this.#options.player.prime();
    if (!this.#dispatch({ type: "PLAY_REQUESTED" })) return;
    this.#abortRequest();
    this.#options.player.stop();
    this.#pending = null; // leaving an error: the kept recording is no longer offered
    this.#lastText = text;
    this.#lastClip = null;
    const attempt = this.#snapshot.attempt;
    const request = new AbortController();
    this.#request = request;
    void (async () => {
      let clip: TtsResponse;
      try {
        clip = await this.#options.speech.synthesize({
          text,
          language: speechLanguageFor(this.#options.locale),
          signal: request.signal,
        });
      } catch (error) {
        if (attempt === this.#snapshot.attempt && !request.signal.aborted) {
          this.#dispatch({
            type: "PLAY_FAILED",
            attempt,
            error: error instanceof SpeechServiceError ? error.kind : "invalidResponse",
          });
        }
        return;
      } finally {
        if (this.#request === request) this.#request = null;
      }
      if (attempt !== this.#snapshot.attempt) return;
      this.#lastClip = clip;
      await this.#startClip(attempt, clip);
    })();
  }

  /** After the browser blocked playback, a new tap plays the clip that was already fetched. */
  resumePlayback(): void {
    this.#leavePreview();
    const clip = this.#lastClip;
    if (!clip) {
      if (this.#lastText) this.play(this.#lastText);
      return;
    }
    this.#options.player.prime();
    if (!this.#dispatch({ type: "PLAY_REQUESTED" })) return;
    void this.#startClip(this.#snapshot.attempt, clip);
  }

  /** Plays the last text again (Replay), if anything was played. */
  replay(fallbackText: string): void {
    this.play(this.#lastText ?? fallbackText);
  }

  stopPlayback(): void {
    this.#leavePreview();
    if (this.#snapshot.state !== "speaking") return;
    this.#abortRequest();
    this.#options.player.stop();
    this.#dispatch({ type: "STOP_PLAYBACK" });
    this.#emitLevel(0);
  }

  async #startClip(attempt: number, clip: TtsResponse): Promise<void> {
    let outcome: "playing" | "blocked" | "superseded";
    try {
      outcome = await this.#options.player.play(clip, {
        onLevel: (level) => {
          if (attempt === this.#snapshot.attempt) this.#emitLevel(level);
        },
        onEnded: () => {
          if (attempt !== this.#snapshot.attempt) return;
          this.#emitLevel(0);
          this.#dispatch({ type: "PLAY_ENDED", attempt });
        },
        onError: () => {
          if (attempt !== this.#snapshot.attempt) return;
          this.#emitLevel(0);
          this.#dispatch({ type: "PLAY_FAILED", attempt, error: "invalidResponse" });
        },
      });
    } catch {
      if (attempt === this.#snapshot.attempt) this.#dispatch({ type: "PLAY_FAILED", attempt, error: "invalidResponse" });
      return;
    }
    // A newer clip (or a stop) already replaced this one in the player: leave it alone.
    if (outcome === "superseded") return;
    if (attempt !== this.#snapshot.attempt) {
      this.#options.player.stop();
      return;
    }
    if (outcome === "blocked") this.#dispatch({ type: "PLAY_BLOCKED", attempt });
    else this.#dispatch({ type: "PLAY_STARTED", attempt, kind: clip.kind });
  }

  // ---- Internals ----

  #stopTicker(): void {
    if (this.#ticker !== null) this.#clock.clearInterval(this.#ticker);
    this.#ticker = null;
  }

  #abortRequest(): void {
    this.#request?.abort();
    this.#request = null;
  }
}
