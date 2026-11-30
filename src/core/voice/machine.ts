import type { Locale } from "@/core/i18n/locales";
import type { SpeechSource } from "./speech-api";
import { VOICE_ERROR_RECOVERY, type VoiceError, type VoiceState } from "./states";

/*
 * The voice session state machine: a pure reducer, shared by the web app and (later) the
 * mobile app. Side effects (microphone, recorder, uploads, playback) live in the platform
 * controller, which dispatches events here and acts on the result.
 *
 * Every asynchronous operation (a microphone request, an upload, a playback) belongs to an
 * `attempt`. Starting, cancelling or replacing an operation increments it, and results
 * that carry an older attempt are ignored. This is what prevents duplicate recordings,
 * overlapping sessions and late results from a cancelled request.
 */

/** A transcript waiting for the user's check. Never used before it is confirmed. */
export interface PendingTranscript {
  readonly text: string;
  readonly language: Locale;
  readonly source: SpeechSource;
  readonly providerId: string;
  /** True when no speech recognition happened (mock). */
  readonly simulated: boolean;
}

/** An answer the user has confirmed (spoken and checked, or typed). */
export interface ConfirmedAnswer {
  readonly id: string;
  readonly text: string;
  readonly language: Locale;
  readonly origin: "voice" | "typed";
  /** Voice only: the transcript was simulated (mock speech-to-text). */
  readonly simulated: boolean;
  /** Voice only: the user changed the transcript before confirming. */
  readonly edited: boolean;
  readonly confirmedAt: number;
}

export type PlaybackKind = "speech" | "demonstrationTone";

export interface PlaybackState {
  readonly status: "loading" | "playing";
  readonly kind: PlaybackKind | null;
}

/** One-off messages about the last thing that happened (announced, then replaced). */
export type VoiceNotice = "limitReached" | "interrupted" | "cancelled" | "saved" | null;

export interface VoiceSnapshot {
  readonly state: VoiceState;
  readonly mode: "voice" | "compose";
  readonly error: VoiceError | null;
  readonly attempt: number;
  /** Recording time so far (recording) or of the last recording. */
  readonly elapsedMs: number;
  /** Recording, but no speech heard for a while. */
  readonly quiet: boolean;
  readonly notice: VoiceNotice;
  readonly transcript: PendingTranscript | null;
  /** A recording is still on the device and can be sent again after a failure. */
  readonly canResend: boolean;
  /** Consecutive failed attempts (no speech or errors). Reset by any confirmed answer. */
  readonly failures: number;
  readonly playback: PlaybackState | null;
  /** The browser blocked playback; a fresh tap on Play is needed. */
  readonly playbackBlocked: boolean;
  /** Playback failed (fetching or playing the audio). */
  readonly playbackError: VoiceError | null;
  readonly confirmed: readonly ConfirmedAnswer[];
}

export type VoiceEvent =
  | { readonly type: "REQUEST_MIC" }
  | { readonly type: "MIC_READY"; readonly attempt: number }
  | { readonly type: "MIC_FAILED"; readonly attempt: number; readonly error: VoiceError }
  | { readonly type: "TICK"; readonly attempt: number; readonly elapsedMs: number; readonly quiet: boolean }
  | { readonly type: "STOP"; readonly attempt: number; readonly elapsedMs: number; readonly reason: "user" | "limit" }
  | { readonly type: "NO_SPEECH"; readonly attempt: number }
  | { readonly type: "TRANSCRIBED"; readonly attempt: number; readonly transcript: PendingTranscript }
  | { readonly type: "UPLOAD_FAILED"; readonly attempt: number; readonly error: VoiceError }
  | { readonly type: "RESEND" }
  | { readonly type: "CANCEL"; readonly reason: "user" | "hidden" }
  | { readonly type: "CONFIRM"; readonly answer: ConfirmedAnswer }
  | { readonly type: "TYPED"; readonly answer: ConfirmedAnswer }
  | { readonly type: "DISMISS" }
  | { readonly type: "SET_MODE"; readonly mode: "voice" | "compose" }
  | { readonly type: "PLAY_REQUESTED" }
  | { readonly type: "PLAY_STARTED"; readonly attempt: number; readonly kind: PlaybackKind }
  | { readonly type: "PLAY_BLOCKED"; readonly attempt: number }
  | { readonly type: "PLAY_FAILED"; readonly attempt: number; readonly error: VoiceError }
  | { readonly type: "PLAY_ENDED"; readonly attempt: number }
  | { readonly type: "STOP_PLAYBACK" }
  | { readonly type: "RESTORE"; readonly confirmed: readonly ConfirmedAnswer[] }
  | { readonly type: "CLEAR_ANSWERS" };

export function initialVoiceSnapshot(overrides: Partial<VoiceSnapshot> = {}): VoiceSnapshot {
  return {
    state: "idle",
    mode: "voice",
    error: null,
    attempt: 0,
    elapsedMs: 0,
    quiet: false,
    notice: null,
    transcript: null,
    canResend: false,
    failures: 0,
    playback: null,
    playbackBlocked: false,
    playbackError: null,
    confirmed: [],
    ...overrides,
  };
}

/** States in which the microphone is being requested or used, or audio is being sent. */
export const CAPTURE_BUSY_STATES: ReadonlySet<VoiceState> = new Set(["requestingPermission", "recording", "processing"]);

/** A recording may start from these states (speaking: the user interrupts playback). */
const CAN_START: ReadonlySet<VoiceState> = new Set(["idle", "tooQuiet", "error", "review", "speaking"]);

/** Playback may start from these states (never while capturing or checking a transcript). */
const CAN_PLAY: ReadonlySet<VoiceState> = new Set(["idle", "tooQuiet", "error", "speaking"]);

const idle = (snapshot: VoiceSnapshot, changes: Partial<VoiceSnapshot> = {}): VoiceSnapshot => ({
  ...snapshot,
  state: "idle",
  error: null,
  quiet: false,
  transcript: null,
  canResend: false,
  playback: null,
  ...changes,
});

/**
 * Returns the next snapshot, or the same object when the event does not apply (so the
 * caller can tell that nothing happened, e.g. a duplicate tap or a stale result).
 */
export function transition(snapshot: VoiceSnapshot, event: VoiceEvent): VoiceSnapshot {
  const current = (attempt: number) => attempt === snapshot.attempt;

  switch (event.type) {
    case "REQUEST_MIC":
      if (!CAN_START.has(snapshot.state)) return snapshot;
      return idle(snapshot, {
        state: "requestingPermission",
        mode: "voice",
        attempt: snapshot.attempt + 1,
        elapsedMs: 0,
        notice: null,
        playbackBlocked: false,
        playbackError: null,
      });

    case "MIC_READY":
      if (!current(event.attempt) || snapshot.state !== "requestingPermission") return snapshot;
      return { ...snapshot, state: "recording", elapsedMs: 0, quiet: false };

    case "MIC_FAILED":
      if (!current(event.attempt) || (snapshot.state !== "requestingPermission" && snapshot.state !== "recording")) {
        return snapshot;
      }
      return idle(snapshot, { state: "error", error: event.error, failures: snapshot.failures + 1 });

    case "TICK":
      if (!current(event.attempt) || snapshot.state !== "recording") return snapshot;
      if (snapshot.elapsedMs === event.elapsedMs && snapshot.quiet === event.quiet) return snapshot;
      return { ...snapshot, elapsedMs: event.elapsedMs, quiet: event.quiet };

    case "STOP":
      if (!current(event.attempt) || snapshot.state !== "recording") return snapshot;
      return {
        ...snapshot,
        state: "processing",
        elapsedMs: event.elapsedMs,
        quiet: false,
        notice: event.reason === "limit" ? "limitReached" : null,
      };

    case "NO_SPEECH":
      if (!current(event.attempt) || (snapshot.state !== "recording" && snapshot.state !== "processing")) {
        return snapshot;
      }
      return idle(snapshot, { state: "tooQuiet", notice: null, failures: snapshot.failures + 1 });

    case "TRANSCRIBED":
      if (!current(event.attempt) || snapshot.state !== "processing") return snapshot;
      return { ...snapshot, state: "review", transcript: event.transcript, canResend: false };

    case "UPLOAD_FAILED":
      if (!current(event.attempt) || snapshot.state !== "processing") return snapshot;
      return idle(snapshot, {
        state: "error",
        error: event.error,
        canResend: VOICE_ERROR_RECOVERY[event.error] === "sendAgain",
        failures: snapshot.failures + 1,
      });

    case "RESEND":
      if (snapshot.state !== "error" || !snapshot.canResend) return snapshot;
      return { ...snapshot, state: "processing", error: null, attempt: snapshot.attempt + 1 };

    case "CANCEL":
      if (!CAPTURE_BUSY_STATES.has(snapshot.state)) return snapshot;
      return idle(snapshot, {
        attempt: snapshot.attempt + 1,
        notice: event.reason === "hidden" ? "interrupted" : "cancelled",
      });

    case "CONFIRM":
      if (snapshot.state !== "review") return snapshot;
      return idle(snapshot, {
        confirmed: [...snapshot.confirmed, event.answer],
        failures: 0,
        notice: "saved",
      });

    case "TYPED":
      if (CAPTURE_BUSY_STATES.has(snapshot.state) || snapshot.state === "review" || event.answer.text.trim() === "") {
        return snapshot;
      }
      return {
        ...snapshot,
        state: snapshot.state === "speaking" ? "speaking" : "idle",
        error: null,
        canResend: false,
        confirmed: [...snapshot.confirmed, event.answer],
        failures: 0,
        notice: "saved",
      };

    case "DISMISS":
      if (snapshot.state !== "review" && snapshot.state !== "error" && snapshot.state !== "tooQuiet") return snapshot;
      return idle(snapshot, { notice: null });

    case "SET_MODE": {
      if (snapshot.mode === event.mode) return snapshot;
      // Switching to typing abandons any capture in progress (the controller releases the mic).
      if (event.mode === "compose" && snapshot.state !== "idle" && snapshot.state !== "speaking") {
        return idle(snapshot, {
          mode: "compose",
          attempt: CAPTURE_BUSY_STATES.has(snapshot.state) ? snapshot.attempt + 1 : snapshot.attempt,
          notice: null,
        });
      }
      return { ...snapshot, mode: event.mode };
    }

    case "PLAY_REQUESTED":
      if (!CAN_PLAY.has(snapshot.state)) return snapshot;
      return idle(snapshot, {
        state: "speaking",
        // Playback shows its Stop control in the voice bar, so typing mode gives way to it.
        mode: "voice",
        attempt: snapshot.attempt + 1,
        notice: null,
        playback: { status: "loading", kind: null },
        playbackBlocked: false,
        playbackError: null,
      });

    case "PLAY_STARTED":
      if (!current(event.attempt) || snapshot.state !== "speaking") return snapshot;
      return { ...snapshot, playback: { status: "playing", kind: event.kind }, playbackBlocked: false };

    case "PLAY_BLOCKED":
      if (!current(event.attempt) || snapshot.state !== "speaking") return snapshot;
      return idle(snapshot, { playbackBlocked: true });

    case "PLAY_FAILED":
      if (!current(event.attempt) || snapshot.state !== "speaking") return snapshot;
      return idle(snapshot, { playbackError: event.error });

    case "PLAY_ENDED":
      if (!current(event.attempt) || snapshot.state !== "speaking") return snapshot;
      return idle(snapshot);

    case "STOP_PLAYBACK":
      if (snapshot.state !== "speaking") return snapshot;
      return idle(snapshot, { attempt: snapshot.attempt + 1 });

    case "RESTORE":
      return { ...snapshot, confirmed: [...event.confirmed] };

    case "CLEAR_ANSWERS":
      return snapshot.confirmed.length === 0 ? snapshot : { ...snapshot, confirmed: [] };
  }
}
