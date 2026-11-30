"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";
import { format, type Locale } from "@/core/i18n";
import type { ConfirmedAnswer, VoiceSnapshot } from "@/core/voice/machine";
import type { SpeechPurpose, SpeechSource } from "@/core/voice/speech-api";
import {
  isCaptureError,
  RECORDING_LIMIT_SECONDS,
  RECORDING_WARNING_SECONDS,
  VOICE_ERROR_RECOVERY,
  type VoiceError,
  type VoiceState,
} from "@/core/voice/states";
import { clearAllSavedAnswers } from "@/browser/voice/answer-store";
import type { VoiceController } from "@/browser/voice/controller";
import { useVoiceSession } from "@/browser/voice/use-voice-session";
import { Button, type ButtonVariant } from "@/ui/primitives/Button";
import type { IconName } from "@/ui/primitives/Icon";
import { Notice } from "@/ui/primitives/Notice";
import { ConfirmedAnswers } from "@/ui/voice/ConfirmedAnswers";
import { TranscriptReview, type TranscriptReviewLabels } from "@/ui/voice/TranscriptReview";
import { VoiceBar, type VoiceBarLabels } from "@/ui/voice/VoiceBar";
import styles from "./VoiceLab.module.css";

/*
 * The Voice Lab: the approved voice bar, connected to the real browser microphone and to
 * this app's MOCK speech API. Recording, levels, limits, silence detection, errors and
 * playback are real; transcripts are SIMULATED and playback is a DEMONSTRATION SOUND,
 * and the UI says so wherever they appear.
 */

export interface VoiceLabLabels extends VoiceBarLabels {
  readonly errorBodies: Readonly<Record<VoiceError, string>>;
  readonly micHelp: string;
  readonly recordingEnding: string;
  readonly quiet: string;
  readonly warmingUp: string;
  readonly processingSimulated: string;
  readonly reviewSimulated: string;
  readonly loadingAudio: string;
  readonly speakingDemo: string;
  readonly sendError: string;
  readonly saved: string;
  readonly cancelled: string;
  readonly interrupted: string;
  readonly tooQuietHint: string;
  readonly retry: string;
  readonly sendAgain: string;
  readonly recordAgain: string;
  readonly typeInstead: string;
  readonly repeated: string;
  readonly playbackBlockedTitle: string;
  readonly playbackBlockedBody: string;
  readonly play: string;
  readonly playbackFailedTitle: string;
  readonly playbackFailedBody: string;
  readonly demoCaption: string;
  readonly review: Omit<TranscriptReviewLabels, "title" | "hint"> & {
    readonly title: string;
    readonly hint: string;
    readonly simulatedTitle: string;
    readonly simulatedHint: string;
    readonly limitReached: string;
  };
  readonly answers: { readonly title: string; readonly spoken: string; readonly corrected: string; readonly typed: string };
  readonly clear: { readonly label: string; readonly cleared: string; readonly nothing: string };
}

export interface VoicePreview {
  readonly state: VoiceState;
  readonly error: VoiceError | null;
  readonly mode: "voice" | "compose";
}

interface VoiceLabValue {
  readonly controller: VoiceController;
  readonly snapshot: VoiceSnapshot;
  readonly labels: VoiceLabLabels;
  readonly speechMode: SpeechSource;
  readonly frozen: boolean;
  readonly replayText?: string;
  readonly levelHost: RefObject<HTMLDivElement | null>;
  /** The text a content "Listen" button last asked for (to show its loading/playing state). */
  readonly requested: string | null;
  /** Texts that have started playing at least once on this screen ("Listen again" after). */
  readonly played: ReadonlySet<string>;
  readonly requestPlay: (text: string) => void;
}

const Context = createContext<VoiceLabValue | null>(null);

export function useVoiceLab(): VoiceLabValue {
  const value = useContext(Context);
  if (!value) throw new Error("Voice Lab components must be inside VoiceLabProvider.");
  return value;
}

/** Moves focus to the mic after a control the user pressed has disappeared. */
function focusMic(): void {
  window.requestAnimationFrame(() => document.querySelector<HTMLElement>("[data-nv-mic]")?.focus({ preventScroll: true }));
}

/** Moves focus to the mic only if focus fell back to the page (the focused control is gone). */
function focusMicIfLost(): void {
  window.requestAnimationFrame(() => {
    const active = document.activeElement;
    if (!active || active === document.body || !active.isConnected) {
      document.querySelector<HTMLElement>("[data-nv-mic]")?.focus({ preventScroll: true });
    }
  });
}

export interface VoiceLabProviderProps {
  readonly locale: Locale;
  readonly purpose: SpeechPurpose;
  /** Where this screen's confirmed answers are kept for the session. */
  readonly storeKey: string;
  /** Provider mode from the server configuration (mock unless live is configured). */
  readonly speechMode: SpeechSource;
  readonly labels: VoiceLabLabels;
  /** Design preview of a state (no hardware until the first action). */
  readonly preview?: VoicePreview;
  /** Text shown in the transcript check when previewing the "review" state. */
  readonly previewTranscript?: string;
  /** Screenshots: fixed level and timer, no live updates. */
  readonly frozen: boolean;
  readonly autoStart?: boolean;
  /** What "Replay" plays when nothing has been played yet. */
  readonly replayText?: string;
  /** Called once for each newly confirmed answer (spoken and checked, or typed). */
  readonly onConfirmed?: (answer: ConfirmedAnswer) => void;
  /** Keep confirmed answers in sessionStorage (Voice Lab). The journey keeps its own state. */
  readonly persist?: boolean;
  readonly children: ReactNode;
}

/**
 * A design preview always shows sample data as simulated, whatever the provider mode: it
 * never came from a provider, so it must never be labelled as recognised speech or real
 * synthesis (and confirming it saves it as simulated).
 */
function previewSnapshot(props: VoiceLabProviderProps): Partial<VoiceSnapshot> | undefined {
  const { preview, locale, previewTranscript } = props;
  if (!preview) return undefined;
  return {
    state: preview.state,
    error: preview.state === "error" ? preview.error : null,
    mode: preview.mode,
    elapsedMs: preview.state === "recording" ? 7_000 : 0,
    transcript:
      preview.state === "review"
        ? { text: previewTranscript ?? "…", language: locale, source: "mock", providerId: "design-preview", simulated: true }
        : null,
    playback: preview.state === "speaking" ? { status: "playing", kind: "demonstrationTone" } : null,
  };
}

export function VoiceLabProvider(props: VoiceLabProviderProps) {
  const { locale, purpose, storeKey, speechMode, labels, frozen, autoStart = false, replayText, children } = props;
  const levelHost = useRef<HTMLDivElement>(null);
  const [preview] = useState(() => previewSnapshot(props));
  const { controller, snapshot } = useVoiceSession({
    locale,
    purpose,
    storeKey: props.persist === false ? null : storeKey,
    preview,
    autoStart,
    levelHost,
    frozen,
  });
  // Report each newly confirmed answer to the page (the latest one, once).
  const reported = useRef(snapshot.confirmed.length);
  const onConfirmed = props.onConfirmed;
  useEffect(() => {
    if (snapshot.confirmed.length > reported.current) {
      reported.current = snapshot.confirmed.length;
      const latest = snapshot.confirmed.at(-1);
      if (latest) onConfirmed?.(latest);
    } else if (snapshot.confirmed.length < reported.current) {
      reported.current = snapshot.confirmed.length;
    }
  }, [snapshot.confirmed, onConfirmed]);
  // A text counts as heard once its audio actually started (not on a cancelled or failed load).
  const [requested, setRequested] = useState<string | null>(null);
  const [played, setPlayed] = useState<ReadonlySet<string>>(() => new Set());
  const nowPlaying = snapshot.state === "speaking" && snapshot.playback?.status === "playing" ? requested : null;
  // Derived during render (React's "adjust state when a value changes" pattern), not in an effect.
  if (nowPlaying !== null && !played.has(nowPlaying)) setPlayed(new Set([...played, nowPlaying]));
  const requestPlay = (text: string) => {
    setRequested(text);
    controller.play(text);
  };
  return (
    <Context.Provider value={{ controller, snapshot, labels, speechMode, frozen, replayText, levelHost, requested, played, requestPlay }}>
      {children}
    </Context.Provider>
  );
}

/** Short status for the bar (it stays brief; notices in the content carry the detail). */
function statusFor(snapshot: VoiceSnapshot, labels: VoiceLabLabels, speechMode: SpeechSource): string | undefined {
  switch (snapshot.state) {
    case "recording":
      if (snapshot.quiet) return labels.quiet;
      if (snapshot.elapsedMs >= (RECORDING_LIMIT_SECONDS - RECORDING_WARNING_SECONDS) * 1000) return labels.recordingEnding;
      return undefined;
    case "processing":
      return speechMode === "mock" ? labels.processingSimulated : undefined;
    case "review":
      return snapshot.transcript?.simulated ? labels.reviewSimulated : undefined;
    case "speaking":
      if (snapshot.playback?.status !== "playing") return labels.loadingAudio;
      return snapshot.playback.kind === "demonstrationTone" ? labels.speakingDemo : undefined;
    case "error":
      if (snapshot.error === "unsupported") return labels.errorTitles.unsupported;
      return snapshot.error && !isCaptureError(snapshot.error) ? labels.sendError : undefined;
    case "idle":
      // The number changes with each answer, so every save is announced (same text is not re-read).
      if (snapshot.notice === "saved") return format(labels.saved, { n: snapshot.confirmed.length });
      if (snapshot.notice === "cancelled") return labels.cancelled;
      if (snapshot.notice === "interrupted") return labels.interrupted;
      return undefined;
    default:
      return undefined;
  }
}

/** The voice bar connected to the Voice Lab, with its transcript check. */
export function LabVoiceBar({ compact = false }: { readonly compact?: boolean }) {
  const { controller, snapshot, labels, speechMode, frozen, replayText, levelHost } = useVoiceLab();
  const transcript = snapshot.transcript;
  const review = labels.review;
  // The browser's audio processing delivers silence for a moment after the microphone opens.
  // Until real audio arrives the bar says "Getting the microphone ready…", so the first word
  // is not spoken into that gap.
  const [audioFor, setAudioFor] = useState(-1);
  useEffect(() => {
    if (snapshot.state !== "recording") return;
    const attempt = snapshot.attempt;
    return controller.onLevel((level) => {
      if (level > 0) setAudioFor((seen) => (seen === attempt ? seen : attempt));
    });
  }, [controller, snapshot.state, snapshot.attempt]);
  // Ends when audio arrives, or after a second in any case (a silent device still gets the quiet hint).
  const warmingUp = !frozen && snapshot.state === "recording" && audioFor !== snapshot.attempt && snapshot.elapsedMs < 1_000;
  return (
    <div
      ref={levelHost}
      data-voice-level-host
      data-voice-source={speechMode}
      // Frozen screenshots show a fixed, representative level; otherwise live audio writes it.
      style={{ display: "contents", ...(frozen ? { "--nv-level": 0.6 } : {}) } as CSSProperties}
    >
      <VoiceBar
        state={snapshot.state}
        error={snapshot.error}
        mode={snapshot.mode}
        elapsedSeconds={snapshot.elapsedMs / 1000}
        quiet={snapshot.quiet}
        canReplay={Boolean(replayText)}
        compact={compact}
        statusOverride={warmingUp ? labels.warmingUp : statusFor(snapshot, labels, speechMode)}
        labels={labels}
        onMic={() => controller.toggle()}
        onMicRelease={() => controller.releaseHold()}
        onType={() => controller.setMode("compose")}
        onUseVoice={() => controller.setMode("voice")}
        onSend={(text) => controller.submitTyped(text)}
        onCancel={() => controller.cancel()}
        onStop={() => controller.stopPlayback()}
        onReplay={() => {
          if (replayText) controller.replay(replayText);
        }}
      />
      {snapshot.state === "review" && transcript ? (
        <TranscriptReview
          key={snapshot.attempt}
          labels={{
            ...review,
            title: transcript.simulated ? review.simulatedTitle : review.title,
            hint: transcript.simulated ? review.simulatedHint : review.hint,
            fieldLabel: transcript.simulated ? review.simulatedBadge : review.fieldLabel,
          }}
          transcript={transcript.text}
          transcriptLang={transcript.language}
          simulated={transcript.simulated}
          note={snapshot.notice === "limitReached" ? review.limitReached : undefined}
          // The dialog returns focus to what opened it; if that control is gone, the mic takes it.
          onConfirm={(text) => {
            controller.confirm(text);
            focusMicIfLost();
          }}
          onRecordAgain={() => {
            void controller.startRecording();
            focusMicIfLost();
          }}
          onDismiss={() => {
            controller.dismiss();
            focusMicIfLost();
          }}
        />
      ) : null}
    </div>
  );
}

/**
 * Errors, "too quiet", blocked or failed playback, and interruptions: shown at the top of
 * the content where they are seen first. Every error offers a recovery action and typing.
 */
export function LabVoiceNotice() {
  const { snapshot } = useVoiceLab();
  const host = useRef<HTMLDivElement>(null);
  // A new problem (error, too quiet, blocked or failed playback) is scrolled into view, so a
  // user who scrolled down to tap the mic sees the recovery actions. Focus stays where it is.
  const key =
    snapshot.state === "error" || snapshot.state === "tooQuiet"
      ? `${snapshot.state}:${snapshot.error ?? ""}:${snapshot.attempt}`
      : snapshot.playbackBlocked || snapshot.playbackError
        ? `playback:${snapshot.playbackError ?? "blocked"}:${snapshot.attempt}`
        : null;
  useEffect(() => {
    if (!key) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // The wrapper has no box (display: contents), so scroll the notice itself.
    host.current?.firstElementChild?.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
  }, [key]);
  const content = <VoiceNoticeContent />;
  return (
    <div ref={host} data-nv-voice-notice style={{ display: "contents" }}>
      {content}
    </div>
  );
}

function VoiceNoticeContent() {
  const { controller, snapshot, labels } = useVoiceLab();
  const typeInstead = (variant: ButtonVariant) => (
    <Button variant={variant} icon="keyboard" onClick={() => controller.setMode("compose")}>
      {labels.typeInstead}
    </Button>
  );
  const repeated = snapshot.failures >= 3;

  if (snapshot.state === "error" && snapshot.error) {
    const error = snapshot.error;
    const declared = VOICE_ERROR_RECOVERY[error];
    // Nothing kept to resend (e.g. after a reload): record again instead.
    const recovery = declared === "sendAgain" && !snapshot.canResend ? "recordAgain" : declared;
    const primary: ButtonVariant = repeated ? "secondary" : "primary";
    const action =
      recovery === "retryMic" ? (
        <Button
          variant={primary}
          icon="mic"
          onClick={() => {
            void controller.startRecording();
            focusMic();
          }}
        >
          {labels.retry}
        </Button>
      ) : recovery === "sendAgain" ? (
        <Button
          variant={primary}
          icon="send"
          onClick={() => {
            controller.resend();
            focusMic();
          }}
        >
          {labels.sendAgain}
        </Button>
      ) : recovery === "recordAgain" ? (
        <Button
          variant={primary}
          icon="mic"
          onClick={() => {
            void controller.startRecording();
            focusMic();
          }}
        >
          {labels.recordAgain}
        </Button>
      ) : null;
    return (
      <Notice
        tone="error"
        title={labels.errorTitles[error]}
        actions={
          <>
            {repeated || recovery === "typeOnly" ? typeInstead("primary") : null}
            {action}
            {repeated || recovery === "typeOnly" ? null : typeInstead("secondary")}
          </>
        }
      >
        <p>{labels.errorBodies[error]}</p>
        {repeated ? <p>{labels.repeated}</p> : null}
      </Notice>
    );
  }

  if (snapshot.state === "tooQuiet") {
    return (
      <Notice
        tone="caution"
        icon="mic"
        title={labels.status.tooQuiet}
        actions={
          <>
            {repeated ? typeInstead("primary") : null}
            <Button
              variant={repeated ? "secondary" : "primary"}
              icon="mic"
              onClick={() => {
                void controller.startRecording();
                focusMic();
              }}
            >
              {labels.recordAgain}
            </Button>
            {repeated ? null : typeInstead("secondary")}
          </>
        }
      >
        <p>{labels.tooQuietHint}</p>
        {repeated ? <p>{labels.repeated}</p> : null}
      </Notice>
    );
  }

  if (snapshot.playbackBlocked) {
    return (
      <Notice
        tone="info"
        icon="play"
        title={labels.playbackBlockedTitle}
        actions={
          <Button
            variant="primary"
            icon="play"
            onClick={() => {
              controller.resumePlayback();
              focusMic();
            }}
          >
            {labels.play}
          </Button>
        }
      >
        <p>{labels.playbackBlockedBody}</p>
      </Notice>
    );
  }

  if (snapshot.playbackError) {
    return (
      <Notice
        tone="error"
        title={labels.playbackFailedTitle}
        actions={
          <Button
            variant="primary"
            icon="play"
            onClick={() => {
              controller.resumePlayback();
              focusMic();
            }}
          >
            {labels.retry}
          </Button>
        }
      >
        <p>{labels.playbackFailedBody}</p>
      </Notice>
    );
  }

  if (snapshot.state === "idle" && snapshot.notice === "interrupted") {
    return <Notice tone="info" icon="info" title={labels.interrupted} />;
  }
  return null;
}

/**
 * A content button that drives the Voice Lab: "record" starts the microphone (focus moves
 * to the mic, where the state is announced); "play" plays `text` through text-to-speech.
 * With `again`, a play button also shows its own progress: "Preparing audio…" while the
 * audio loads and "Stop" while it plays (a tap then stops it), and once the audio has
 * started at least once its label becomes `again`. A cancelled or failed play does not count.
 */
export function LabAction({
  action,
  text,
  variant,
  icon,
  size,
  before,
  again,
  children,
}: {
  readonly action: "record" | "play";
  readonly text?: string;
  readonly variant: ButtonVariant;
  readonly icon: IconName;
  readonly size?: "md" | "lg";
  /** Runs first, in the same tap (e.g. move to the screen that shows the voice bar). */
  readonly before?: () => void;
  /** Play only: the label once this text has been heard (e.g. "Listen again"). */
  readonly again?: string;
  readonly children: ReactNode;
}) {
  const { controller, snapshot, labels, requested, played, requestPlay } = useVoiceLab();
  if (action === "play" && again !== undefined) {
    // While this button's audio loads or plays, the button shows progress and stops it.
    const mine = text !== undefined && requested === text && snapshot.state === "speaking";
    const listenState = !mine ? "idle" : snapshot.playback?.status === "playing" ? "playing" : "loading";
    const label = listenState === "loading" ? labels.loadingAudio : listenState === "playing" ? labels.stop : text && played.has(text) ? again : children;
    return (
      <Button
        variant={variant}
        icon={listenState === "idle" ? icon : "stop"}
        size={size}
        data-nv-listen=""
        data-listen-state={listenState}
        aria-busy={listenState === "loading" ? true : undefined}
        onClick={() => {
          before?.();
          if (mine) controller.stopPlayback();
          else if (text) requestPlay(text);
        }}
      >
        {label}
      </Button>
    );
  }
  return (
    <Button
      variant={variant}
      icon={icon}
      size={size}
      onClick={() => {
        before?.();
        if (action === "record") {
          void controller.startRecording();
          focusMic();
        } else if (text) {
          controller.play(text);
        }
      }}
    >
      {children}
    </Button>
  );
}

/** In mock mode, says plainly that "listen" plays a demonstration sound, not speech. */
export function PlaybackCaption() {
  const { speechMode, labels } = useVoiceLab();
  if (speechMode !== "mock") return null;
  return (
    <p className={styles.caption} data-nv-demo-caption>
      {labels.demoCaption}
    </p>
  );
}

/** Answers confirmed on this screen in this session (kept across language switches). */
export function LabConfirmedAnswers({ note }: { readonly note: string }) {
  const { snapshot, labels } = useVoiceLab();
  return (
    <ConfirmedAnswers
      title={labels.answers.title}
      note={note}
      answers={snapshot.confirmed.map((answer) => ({
        id: answer.id,
        text: answer.text,
        lang: answer.language,
        originLabel:
          answer.origin === "typed" ? labels.answers.typed : answer.edited ? labels.answers.corrected : labels.answers.spoken,
        simulatedLabel: answer.origin === "voice" && answer.simulated ? labels.review.simulatedBadge : undefined,
      }))}
    />
  );
}

/**
 * "Clear this session": deletes the answers saved on this device (this screen's and the
 * others') and says what happened. Data already sent to a provider is not affected, and
 * the note beside the button says so.
 */
export function ClearAnswersButton() {
  const { controller, labels } = useVoiceLab();
  const [message, setMessage] = useState("");
  return (
    <span className={styles.withStatus}>
      <Button
        variant="secondary"
        icon="erase"
        onClick={() => {
          const removed = controller.clearAnswers() + clearAllSavedAnswers();
          setMessage(removed > 0 ? labels.clear.cleared : labels.clear.nothing);
        }}
      >
        {labels.clear.label}
      </Button>
      <span role="status" className={styles.statusText}>
        {message}
      </span>
    </span>
  );
}
