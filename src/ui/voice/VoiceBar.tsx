"use client";

import {
  useEffect,
  useId,
  useRef,
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { format } from "@/core/i18n";
import { formatClock, RECORDING_LIMIT_SECONDS, type VoiceError, type VoiceState } from "@/core/voice/states";
import { Icon, type IconName } from "@/ui/primitives/Icon";
import { KolamRing, type RingState } from "./KolamRing";
import { useCompositionGuard } from "./useCompositionGuard";
import styles from "./VoiceBar.module.css";

/** Resolved, serialisable strings (so server components can pass them to client ones). */
export interface VoiceBarLabels {
  readonly region: string;
  readonly status: Readonly<Record<VoiceState, string>>;
  /** Full error titles, for the error notice in the content (the bar itself stays brief). */
  readonly errorTitles: Readonly<Record<VoiceError, string>>;
  readonly timer: string;
  /** e.g. "Recordings stop after 25 seconds." Describes the mic button. */
  readonly limit: string;
  /** e.g. "Tap to start and stop, or press and hold to talk." Describes the mic button. */
  readonly micHelp: string;
  readonly micStart: string;
  readonly micStop: string;
  readonly micRetry: string;
  readonly micInterrupt: string;
  readonly micBusy: string;
  readonly type: string;
  readonly stop: string;
  readonly cancel: string;
  readonly replay: string;
  readonly composerLabel: string;
  readonly composerPlaceholder: string;
  readonly send: string;
  readonly useVoice: string;
}

export interface VoiceBarProps {
  readonly state: VoiceState;
  readonly error?: VoiceError | null;
  /** "compose" replaces the voice controls with a text field (keyboard open). */
  readonly mode?: "voice" | "compose";
  readonly elapsedSeconds?: number;
  /**
   * Voice level 0–1 for the ring (recording and speaking). Leave undefined when an
   * ancestor sets `--nv-level` directly (live audio updates without React re-renders).
   */
  readonly level?: number;
  /** Recording, but no speech heard yet: the ring shows the "too quiet" style. */
  readonly quiet?: boolean;
  readonly canReplay?: boolean;
  /** Force the 64 px compact layout (it also applies automatically on short viewports). */
  readonly compact?: boolean;
  /** Replaces the status text, e.g. a one-time "Recording stops in 5 seconds". */
  readonly statusOverride?: string;
  readonly labels: VoiceBarLabels;
  readonly composerDefault?: string;
  /** Tap (or Enter/Space) on the mic: start, or stop when recording. */
  readonly onMic?: () => void;
  /** End of a press-and-hold that started a recording (push-to-talk): stop and send. */
  readonly onMicRelease?: () => void;
  readonly onType?: () => void;
  readonly onStop?: () => void;
  readonly onCancel?: () => void;
  readonly onReplay?: () => void;
  readonly onSend?: (text: string) => void;
  readonly onUseVoice?: () => void;
}

const RING_STATE: Readonly<Record<VoiceState, RingState>> = {
  idle: "idle",
  requestingPermission: "disabled",
  recording: "recording",
  tooQuiet: "tooQuiet",
  processing: "processing",
  review: "disabled",
  speaking: "speaking",
  error: "error",
};

/** A press at least this long counts as push-to-talk: releasing it stops the recording. */
export const HOLD_TO_TALK_MS = 450;
/** States from which a press starts a recording. */
const STARTABLE: ReadonlySet<VoiceState> = new Set(["idle", "tooQuiet", "error", "speaking"]);

function SideButton({
  icon,
  label,
  onClick,
  area,
}: {
  icon: IconName;
  label: string;
  onClick?: () => void;
  area: "left" | "right";
}) {
  return (
    <button type="button" className={`${styles.side} ${styles[area]}`} onClick={onClick} aria-label={label}>
      <Icon name={icon} />
      <span className={styles.sideLabel} aria-hidden="true">
        {label}
      </span>
    </button>
  );
}

/**
 * The voice bar on the dawn band. Standard layout: a full-width status line over a
 * 72 px ring row (104 px total). Compact layout (64 px): a single row, used on short
 * viewports, when the keyboard is open, or when forced. The caller owns state and
 * handlers; this component owns focus (when the user switches between voice and typing,
 * focus follows to the new control) and the mic gestures:
 * - tap, Enter or Space: start, and tap again to stop (accessible toggle);
 * - press and hold (pointer, or holding Space) for at least 450 ms: release to stop.
 */
export function VoiceBar({
  state,
  mode = "voice",
  elapsedSeconds = 0,
  level,
  quiet = false,
  canReplay = false,
  compact = false,
  statusOverride,
  labels,
  composerDefault = "",
  onMic,
  onMicRelease,
  onType,
  onStop,
  onCancel,
  onReplay,
  onSend,
  onUseVoice,
}: VoiceBarProps) {
  const helpId = useId();
  const inputId = useId();
  const micRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const previousMode = useRef(mode);
  const press = useRef<{ readonly at: number } | null>(null);
  const suppressClickUntil = useRef(0);
  const composition = useCompositionGuard();

  // Move focus only when the mode actually changes (never on first render).
  useEffect(() => {
    if (previousMode.current === mode) return;
    previousMode.current = mode;
    if (mode === "compose") inputRef.current?.focus({ preventScroll: true });
    else micRef.current?.focus({ preventScroll: true });
  }, [mode]);

  // The bar stays brief in the error state; the notice in the content carries the detail.
  const statusText = statusOverride ?? labels.status[state];
  const busy = state === "processing" || state === "review" || state === "requestingPermission";
  const micLabel =
    state === "recording"
      ? labels.micStop
      : state === "speaking"
        ? labels.micInterrupt
        : busy
          ? labels.micBusy
          : state === "error" || state === "tooQuiet"
            ? labels.micRetry
            : labels.micStart;
  const showTimer = state === "recording";

  const right =
    state === "recording" || state === "processing" || state === "requestingPermission"
      ? { icon: "close" as const, label: labels.cancel, action: "cancel" as const }
      : state === "speaking"
        ? { icon: "stop" as const, label: labels.stop, action: "stop" as const }
        : canReplay && state === "idle"
          ? { icon: "replay" as const, label: labels.replay, action: "replay" as const }
          : null;

  /** Runs a side-button action; if that button then disappears, focus goes to the mic, not the page. */
  const onSide = (action: "cancel" | "stop" | "replay") => {
    ({ cancel: onCancel, stop: onStop, replay: onReplay })[action]?.();
    window.requestAnimationFrame(() => {
      const active = document.activeElement;
      if (!active || active === document.body || !active.isConnected) micRef.current?.focus({ preventScroll: true });
    });
  };

  // ---- Mic gestures ----
  const beginPress = (at: number) => {
    press.current = { at };
    onMic?.();
  };
  const endPress = (at: number, source: "pointer" | "keyboard") => {
    const started = press.current;
    press.current = null;
    if (!started) return;
    // The click that follows a pointer release must not toggle the recording off again. On
    // touch screens that click can arrive a moment later, hence a short window. A keyboard
    // release is prevented, so at most a same-task click can follow: suppress only that.
    if (source === "pointer") suppressClickUntil.current = performance.now() + 300;
    else {
      suppressClickUntil.current = Number.POSITIVE_INFINITY;
      window.setTimeout(() => {
        if (suppressClickUntil.current === Number.POSITIVE_INFINITY) suppressClickUntil.current = 0;
      }, 0);
    }
    if (at - started.at >= HOLD_TO_TALK_MS) onMicRelease?.();
  };

  const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 || busy || !STARTABLE.has(state)) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    beginPress(event.timeStamp);
  };
  const onPointerUp = (event: PointerEvent<HTMLButtonElement>) => endPress(event.timeStamp, "pointer");
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    // Holding Enter repeats the key: one toggle per press, not start-stop-start.
    if (event.key === "Enter" && event.repeat) {
      event.preventDefault();
      return;
    }
    if (event.key !== " ") return;
    if (event.repeat || press.current) {
      event.preventDefault();
      return;
    }
    if (busy || !STARTABLE.has(state)) return; // Space while recording: the normal click stops it
    event.preventDefault();
    beginPress(event.timeStamp);
  };
  const onKeyUp = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== " " || !press.current) return;
    event.preventDefault();
    endPress(event.timeStamp, "keyboard");
  };
  const onClick = () => {
    if (performance.now() < suppressClickUntil.current) {
      suppressClickUntil.current = 0;
      return;
    }
    if (!busy) onMic?.();
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const field = new FormData(form).get("message");
    const text = typeof field === "string" ? field.trim() : "";
    if (text === "") {
      inputRef.current?.focus({ preventScroll: true });
      return;
    }
    onSend?.(text);
    form.reset();
  };

  return (
    <section
      aria-label={labels.region}
      className={styles.bar}
      data-surface="dawn"
      data-voice-state={state}
      data-mode={mode}
      data-quiet={quiet && state === "recording" ? "true" : undefined}
      data-compact={compact ? "true" : undefined}
      data-nv-fixed="voice-bar"
      data-print="hide"
      style={level === undefined ? undefined : ({ "--nv-level": Math.max(0, Math.min(1, level)) } as CSSProperties)}
    >
      {/* One status element for the bar's whole life, so every change is announced. */}
      <div className={mode === "compose" ? "nv-visually-hidden" : styles.statusRow}>
        <p className={styles.status} role="status">
          {/* In the error state the notice in the content (role="alert") announces the problem;
              the bar's brief text is shown but not announced, so the error is announced once. */}
          {state === "error" ? <span aria-hidden="true">{statusText}</span> : statusText}
        </p>
        {showTimer && mode === "voice" ? (
          <span className={styles.timer} aria-hidden="true" data-nv-timer>
            {format(labels.timer, {
              elapsed: formatClock(elapsedSeconds),
              limit: formatClock(RECORDING_LIMIT_SECONDS),
            })}
          </span>
        ) : null}
      </div>
      <span id={helpId} className="nv-visually-hidden">
        {`${labels.micHelp} ${labels.limit}`}
      </span>

      {mode === "compose" ? (
        <form className={styles.composer} onSubmit={onSend ? submit : (event) => event.preventDefault()}>
          <label htmlFor={inputId} className={styles.composerLabel}>
            {labels.composerLabel}
          </label>
          <button type="button" className={`${styles.side} ${styles.composerVoice}`} onClick={onUseVoice} aria-label={labels.useVoice}>
            <Icon name="mic" />
          </button>
          <input
            ref={inputRef}
            id={inputId}
            className={styles.input}
            name="message"
            type="text"
            enterKeyHint="send"
            autoComplete="off"
            placeholder={labels.composerPlaceholder}
            defaultValue={composerDefault}
            maxLength={2000}
            {...composition.inputProps}
          />
          <button type="submit" className={styles.send} aria-label={labels.send}>
            <Icon name="send" />
          </button>
        </form>
      ) : (
        <>
          <SideButton icon="keyboard" label={labels.type} onClick={onType} area="left" />
          <button
            ref={micRef}
            type="button"
            className={styles.mic}
            aria-label={micLabel}
            aria-describedby={helpId}
            aria-disabled={busy ? "true" : undefined}
            onClick={onClick}
            onPointerDown={onPointerDown}
            onPointerUp={onPointerUp}
            onPointerCancel={() => {
              press.current = null;
            }}
            // A release lost to the permission prompt must not swallow the next press.
            onBlur={() => {
              press.current = null;
            }}
            onKeyDown={onKeyDown}
            onKeyUp={onKeyUp}
            onContextMenu={(event) => event.preventDefault()}
            data-nv-mic
          >
            <KolamRing state={quiet && state === "recording" ? "tooQuiet" : RING_STATE[state]} />
            <span className={styles.disc} data-disc-state={state}>
              <Icon name={state === "recording" ? "stop" : "mic"} />
            </span>
          </button>
          {right ? (
            <SideButton icon={right.icon} label={right.label} onClick={() => onSide(right.action)} area="right" />
          ) : (
            <span className={`${styles.spacer} ${styles.right}`} aria-hidden="true" />
          )}
        </>
      )}
    </section>
  );
}
