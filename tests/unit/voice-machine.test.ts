import { describe, expect, it } from "vitest";
import {
  CAPTURE_BUSY_STATES,
  initialVoiceSnapshot,
  transition,
  type ConfirmedAnswer,
  type VoiceEvent,
  type VoiceSnapshot,
} from "@/core/voice/machine";
import { VOICE_ERROR_RECOVERY, VOICE_ERRORS, VOICE_STATES } from "@/core/voice/states";

const answer = (text: string, origin: "voice" | "typed" = "voice"): ConfirmedAnswer => ({
  id: text,
  text,
  language: "en",
  origin,
  simulated: origin === "voice",
  edited: false,
  confirmedAt: 1,
});

const transcript = { text: "hello", language: "en" as const, source: "mock" as const, providerId: "mock-stt", simulated: true };

function run(events: readonly VoiceEvent[], start: VoiceSnapshot = initialVoiceSnapshot()): VoiceSnapshot {
  return events.reduce(transition, start);
}

/** idle → requesting → recording → processing, returning the snapshot and its attempt. */
function recordingThenProcessing() {
  const requesting = transition(initialVoiceSnapshot(), { type: "REQUEST_MIC" });
  const attempt = requesting.attempt;
  const processing = run(
    [
      { type: "MIC_READY", attempt },
      { type: "STOP", attempt, elapsedMs: 3000, reason: "user" },
    ],
    requesting,
  );
  return { processing, attempt };
}

describe("voice state machine: the happy path", () => {
  it("goes idle → requesting permission → recording → processing → review → idle with a confirmed answer", () => {
    const { processing, attempt } = recordingThenProcessing();
    expect(processing.state).toBe("processing");
    const review = transition(processing, { type: "TRANSCRIBED", attempt, transcript });
    expect(review.state).toBe("review");
    expect(review.transcript).toEqual(transcript);
    const done = transition(review, { type: "CONFIRM", answer: answer("hello") });
    expect(done.state).toBe("idle");
    expect(done.transcript).toBeNull();
    expect(done.confirmed.map((item) => item.text)).toEqual(["hello"]);
    expect(done.notice).toBe("saved");
  });

  it("never advances an unconfirmed transcript: dismissing the check keeps nothing", () => {
    const { processing, attempt } = recordingThenProcessing();
    const review = transition(processing, { type: "TRANSCRIBED", attempt, transcript });
    const dismissed = transition(review, { type: "DISMISS" });
    expect(dismissed.state).toBe("idle");
    expect(dismissed.confirmed).toEqual([]);
    expect(dismissed.transcript).toBeNull();
  });

  it("marks a recording stopped by the time limit", () => {
    const requesting = transition(initialVoiceSnapshot(), { type: "REQUEST_MIC" });
    const attempt = requesting.attempt;
    const stopped = run(
      [
        { type: "MIC_READY", attempt },
        { type: "STOP", attempt, elapsedMs: 25_000, reason: "limit" },
      ],
      requesting,
    );
    expect(stopped.state).toBe("processing");
    expect(stopped.notice).toBe("limitReached");
    expect(stopped.elapsedMs).toBe(25_000);
  });
});

describe("voice state machine: no duplicates, no stale results", () => {
  it("ignores a second start while requesting, recording or processing", () => {
    const requesting = transition(initialVoiceSnapshot(), { type: "REQUEST_MIC" });
    expect(transition(requesting, { type: "REQUEST_MIC" })).toBe(requesting);
    const recording = transition(requesting, { type: "MIC_READY", attempt: requesting.attempt });
    expect(transition(recording, { type: "REQUEST_MIC" })).toBe(recording);
    const { processing } = recordingThenProcessing();
    expect(transition(processing, { type: "REQUEST_MIC" })).toBe(processing);
  });

  it("ignores results from an older attempt (cancelled or replaced)", () => {
    const { processing, attempt } = recordingThenProcessing();
    const cancelled = transition(processing, { type: "CANCEL", reason: "user" });
    expect(cancelled.state).toBe("idle");
    expect(cancelled.attempt).toBe(attempt + 1);
    expect(transition(cancelled, { type: "TRANSCRIBED", attempt, transcript })).toBe(cancelled);
    expect(transition(cancelled, { type: "UPLOAD_FAILED", attempt, error: "offline" })).toBe(cancelled);
    expect(transition(cancelled, { type: "MIC_READY", attempt })).toBe(cancelled);
  });

  it("a microphone that becomes ready after the user cancelled is not used", () => {
    const requesting = transition(initialVoiceSnapshot(), { type: "REQUEST_MIC" });
    const cancelled = transition(requesting, { type: "CANCEL", reason: "user" });
    expect(transition(cancelled, { type: "MIC_READY", attempt: requesting.attempt })).toBe(cancelled);
  });

  it("does not play while capturing or while a transcript is being checked", () => {
    const { processing, attempt } = recordingThenProcessing();
    expect(transition(processing, { type: "PLAY_REQUESTED" })).toBe(processing);
    const review = transition(processing, { type: "TRANSCRIBED", attempt, transcript });
    expect(transition(review, { type: "PLAY_REQUESTED" })).toBe(review);
  });

  it("starting to record interrupts playback (one audio session at a time)", () => {
    const speaking = transition(initialVoiceSnapshot(), { type: "PLAY_REQUESTED" });
    expect(speaking.state).toBe("speaking");
    const requesting = transition(speaking, { type: "REQUEST_MIC" });
    expect(requesting.state).toBe("requestingPermission");
    expect(requesting.playback).toBeNull();
    // The old playback's "ended" event is stale now.
    expect(transition(requesting, { type: "PLAY_ENDED", attempt: speaking.attempt })).toBe(requesting);
  });
});

describe("voice state machine: errors and recovery", () => {
  it("every error has a recovery action", () => {
    for (const error of VOICE_ERRORS) expect(VOICE_ERROR_RECOVERY[error]).toBeDefined();
  });

  it("keeps the recording for errors that can be resent, and drops it for the others", () => {
    const { processing, attempt } = recordingThenProcessing();
    for (const error of VOICE_ERRORS) {
      const failed = transition(processing, { type: "UPLOAD_FAILED", attempt, error });
      expect(failed.state).toBe("error");
      expect(failed.canResend, error).toBe(VOICE_ERROR_RECOVERY[error] === "sendAgain");
    }
  });

  it("resends with a new attempt, and only when something is kept", () => {
    const { processing, attempt } = recordingThenProcessing();
    const offline = transition(processing, { type: "UPLOAD_FAILED", attempt, error: "offline" });
    const resent = transition(offline, { type: "RESEND" });
    expect(resent.state).toBe("processing");
    expect(resent.attempt).toBe(attempt + 1);
    const rejected = transition(processing, { type: "UPLOAD_FAILED", attempt, error: "uploadFailed" });
    expect(transition(rejected, { type: "RESEND" })).toBe(rejected);
  });

  it("a microphone failure is an error state that can be retried", () => {
    const requesting = transition(initialVoiceSnapshot(), { type: "REQUEST_MIC" });
    const denied = transition(requesting, { type: "MIC_FAILED", attempt: requesting.attempt, error: "micDenied" });
    expect(denied.state).toBe("error");
    expect(denied.error).toBe("micDenied");
    expect(transition(denied, { type: "REQUEST_MIC" }).state).toBe("requestingPermission");
  });

  it("no speech → tooQuiet; repeated failures are counted and reset by a confirmed answer", () => {
    let snapshot = initialVoiceSnapshot();
    for (let i = 0; i < 3; i += 1) {
      snapshot = transition(snapshot, { type: "REQUEST_MIC" });
      snapshot = transition(snapshot, { type: "MIC_READY", attempt: snapshot.attempt });
      snapshot = transition(snapshot, { type: "NO_SPEECH", attempt: snapshot.attempt });
      expect(snapshot.state).toBe("tooQuiet");
    }
    expect(snapshot.failures).toBe(3);
    snapshot = transition(snapshot, { type: "TYPED", answer: answer("typed instead", "typed") });
    expect(snapshot.failures).toBe(0);
  });
});

describe("voice state machine: answers, typing and modes", () => {
  it("recording again keeps the answers confirmed earlier", () => {
    let snapshot = initialVoiceSnapshot({ confirmed: [answer("first")] });
    snapshot = transition(snapshot, { type: "REQUEST_MIC" });
    snapshot = transition(snapshot, { type: "MIC_READY", attempt: snapshot.attempt });
    snapshot = transition(snapshot, { type: "STOP", attempt: snapshot.attempt, elapsedMs: 2000, reason: "user" });
    snapshot = transition(snapshot, { type: "TRANSCRIBED", attempt: snapshot.attempt, transcript });
    // "Record again" from the check discards only the unconfirmed transcript.
    snapshot = transition(snapshot, { type: "REQUEST_MIC" });
    expect(snapshot.transcript).toBeNull();
    expect(snapshot.confirmed.map((item) => item.text)).toEqual(["first"]);
  });

  it("typed answers are saved directly but never while capturing, and never empty", () => {
    const typed = transition(initialVoiceSnapshot(), { type: "TYPED", answer: answer("my answer", "typed") });
    expect(typed.confirmed).toHaveLength(1);
    const blank = transition(initialVoiceSnapshot(), { type: "TYPED", answer: answer("   ", "typed") });
    expect(blank.confirmed).toHaveLength(0);
    const requesting = transition(initialVoiceSnapshot(), { type: "REQUEST_MIC" });
    expect(transition(requesting, { type: "TYPED", answer: answer("x", "typed") })).toBe(requesting);
  });

  it("switching to typing abandons a capture in progress", () => {
    const requesting = transition(initialVoiceSnapshot(), { type: "REQUEST_MIC" });
    const recording = transition(requesting, { type: "MIC_READY", attempt: requesting.attempt });
    const compose = transition(recording, { type: "SET_MODE", mode: "compose" });
    expect(compose.mode).toBe("compose");
    expect(compose.state).toBe("idle");
    expect(compose.attempt).toBe(recording.attempt + 1);
  });

  it("restores and clears saved answers", () => {
    const restored = transition(initialVoiceSnapshot(), { type: "RESTORE", confirmed: [answer("a"), answer("b")] });
    expect(restored.confirmed).toHaveLength(2);
    expect(transition(restored, { type: "CLEAR_ANSWERS" }).confirmed).toEqual([]);
  });
});

describe("voice state machine: playback", () => {
  it("loading → playing → ended; blocked and failed playback return to idle with a flag", () => {
    const loading = transition(initialVoiceSnapshot({ mode: "compose" }), { type: "PLAY_REQUESTED" });
    expect(loading.playback).toEqual({ status: "loading", kind: null });
    expect(loading.mode, "Stop is in the voice bar, so typing gives way").toBe("voice");
    const playing = transition(loading, { type: "PLAY_STARTED", attempt: loading.attempt, kind: "demonstrationTone" });
    expect(playing.playback).toEqual({ status: "playing", kind: "demonstrationTone" });
    expect(transition(playing, { type: "PLAY_ENDED", attempt: loading.attempt }).state).toBe("idle");
    const blocked = transition(loading, { type: "PLAY_BLOCKED", attempt: loading.attempt });
    expect(blocked).toMatchObject({ state: "idle", playbackBlocked: true });
    const failed = transition(loading, { type: "PLAY_FAILED", attempt: loading.attempt, error: "offline" });
    expect(failed).toMatchObject({ state: "idle", playbackError: "offline" });
  });

  it("stopping playback invalidates the clip that was loading", () => {
    const loading = transition(initialVoiceSnapshot(), { type: "PLAY_REQUESTED" });
    const stopped = transition(loading, { type: "STOP_PLAYBACK" });
    expect(stopped.state).toBe("idle");
    expect(transition(stopped, { type: "PLAY_STARTED", attempt: loading.attempt, kind: "speech" })).toBe(stopped);
  });
});

describe("voice state machine: totality", () => {
  it("every event in every state returns a valid state (and never throws)", () => {
    const events: VoiceEvent[] = [
      { type: "REQUEST_MIC" },
      { type: "MIC_READY", attempt: 1 },
      { type: "MIC_FAILED", attempt: 1, error: "noMic" },
      { type: "TICK", attempt: 1, elapsedMs: 1000, quiet: true },
      { type: "STOP", attempt: 1, elapsedMs: 1000, reason: "user" },
      { type: "NO_SPEECH", attempt: 1 },
      { type: "TRANSCRIBED", attempt: 1, transcript },
      { type: "UPLOAD_FAILED", attempt: 1, error: "timeout" },
      { type: "RESEND" },
      { type: "CANCEL", reason: "hidden" },
      { type: "CONFIRM", answer: answer("x") },
      { type: "TYPED", answer: answer("y", "typed") },
      { type: "DISMISS" },
      { type: "SET_MODE", mode: "compose" },
      { type: "SET_MODE", mode: "voice" },
      { type: "PLAY_REQUESTED" },
      { type: "PLAY_STARTED", attempt: 1, kind: "speech" },
      { type: "PLAY_BLOCKED", attempt: 1 },
      { type: "PLAY_FAILED", attempt: 1, error: "offline" },
      { type: "PLAY_ENDED", attempt: 1 },
      { type: "STOP_PLAYBACK" },
      { type: "CLEAR_ANSWERS" },
    ];
    for (const state of VOICE_STATES) {
      for (const event of events) {
        const next = transition(initialVoiceSnapshot({ state, attempt: 1, transcript }), event);
        expect(VOICE_STATES).toContain(next.state);
        if (CAPTURE_BUSY_STATES.has(next.state)) expect(next.mode).toBe("voice");
      }
    }
  });
});
