"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { criticalDetailsKey, findCriticalDetails, type CriticalDetailKind } from "@/core/voice/critical-details";
import { Badge } from "@/ui/primitives/Badge";
import { Button } from "@/ui/primitives/Button";
import { Icon } from "@/ui/primitives/Icon";
import { useCompositionGuard } from "./useCompositionGuard";
import styles from "./TranscriptReview.module.css";

export interface TranscriptReviewLabels {
  readonly title: string;
  readonly hint: string;
  readonly fieldLabel: string;
  readonly edit: string;
  readonly confirm: string;
  readonly recordAgain: string;
  readonly cancel: string;
  /** Shown as a badge when the transcript is simulated (mock speech-to-text). */
  readonly simulatedBadge: string;
  readonly detailsTitle: string;
  readonly detailsHint: string;
  readonly detailsConfirm: string;
  readonly detailsRequired: string;
  readonly detailKinds: Readonly<Record<CriticalDetailKind, string>>;
  readonly empty: string;
}

export interface TranscriptReviewProps {
  readonly labels: TranscriptReviewLabels;
  readonly transcript: string;
  /** Language of the transcript itself, e.g. "ta" (code-mixed Tamil keeps English words in Latin). */
  readonly transcriptLang: string;
  /** True when no speech recognition happened (mock). The dialog then says so prominently. */
  readonly simulated: boolean;
  /** Optional note, e.g. "Recording stopped at the 25-second limit." */
  readonly note?: string;
  readonly onConfirm?: (text: string) => void;
  readonly onRecordAgain?: () => void;
  /** Cancel button, Escape, or a tap outside the dialog. */
  readonly onDismiss?: () => void;
}

/**
 * "Is this what you said?" A modal sheet on phones and a raised card on larger screens.
 * Nothing is used until the user confirms. The transcript is shown first as text; Edit
 * turns it into a field. Numbers, amounts, dates and phone numbers are listed and must
 * be ticked as correct before confirming, because recognition errors there matter most.
 *
 * Uses the native <dialog> for focus trapping, Escape and an inert background. The dialog
 * is closed before the parent changes state, so the browser returns focus to the control
 * that was focused before it opened (the mic).
 */
export function TranscriptReview({
  labels,
  transcript,
  transcriptLang,
  simulated,
  note,
  onConfirm,
  onRecordAgain,
  onDismiss,
}: TranscriptReviewProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  const checkRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const hintId = useId();
  const fieldId = useId();
  const detailsId = useId();
  const errorId = useId();
  const composition = useCompositionGuard();
  // A tap on the backdrop dismisses; a text selection dragged out of the field must not.
  const pressedOnBackdrop = useRef(false);

  const [text, setText] = useState(transcript);
  const [editing, setEditing] = useState(false);
  const [checkedKey, setCheckedKey] = useState<string | null>(null);
  const [problem, setProblem] = useState<"empty" | "details" | null>(null);

  const details = useMemo(() => findCriticalDetails(text), [text]);
  const detailsKey = criticalDetailsKey(details);
  // Changing a detail after ticking the box un-ticks it: the new value has not been checked.
  const detailsChecked = details.length === 0 || checkedKey === detailsKey;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    // Start on Edit: next to the transcript, and never confirms by accident.
    editRef.current?.focus();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  useEffect(() => {
    if (editing) {
      const field = fieldRef.current;
      field?.focus();
      field?.setSelectionRange(field.value.length, field.value.length);
    }
  }, [editing]);

  /** Close first (restores focus), then let the parent change state. */
  const finish = (next?: () => void) => {
    dialogRef.current?.close();
    next?.();
  };

  const confirm = () => {
    if (text.trim() === "") {
      setProblem("empty");
      setEditing(true);
      fieldRef.current?.focus();
      return;
    }
    if (!detailsChecked) {
      setProblem("details");
      checkRef.current?.focus();
      return;
    }
    const final = text.trim();
    finish(() => onConfirm?.(final));
  };

  const problemText = problem === "empty" ? labels.empty : problem === "details" && !detailsChecked ? labels.detailsRequired : "";

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby={titleId}
      aria-describedby={hintId}
      onCancel={(event) => {
        event.preventDefault();
        finish(onDismiss);
      }}
      onPointerDown={(event) => {
        pressedOnBackdrop.current = event.target === dialogRef.current;
      }}
      onClick={(event) => {
        // A click on the backdrop targets the dialog element itself; it must also have started there.
        if (event.target === dialogRef.current && pressedOnBackdrop.current) finish(onDismiss);
        pressedOnBackdrop.current = false;
      }}
      data-nv-layer="overlay"
      data-transcript-simulated={simulated ? "true" : "false"}
    >
      <div className={styles.sheet}>
        <div className={styles.header}>
          <h2 id={titleId} className={styles.title}>
            {labels.title}
          </h2>
          <button type="button" className={styles.close} aria-label={labels.cancel} onClick={() => finish(onDismiss)}>
            <Icon name="close" />
          </button>
        </div>
        {simulated ? (
          <p className={styles.badgeRow}>
            <Badge tone="mock">{labels.simulatedBadge}</Badge>
          </p>
        ) : null}
        <p id={hintId} className={styles.hint}>
          {labels.hint}
        </p>
        {note ? <p className={styles.note}>{note}</p> : null}

        {editing ? (
          <>
            <label htmlFor={fieldId} className={styles.label}>
              {labels.fieldLabel}
            </label>
            <textarea
              id={fieldId}
              ref={fieldRef}
              className={styles.field}
              lang={transcriptLang}
              value={text}
              rows={3}
              maxLength={2000}
              aria-invalid={problem === "empty" ? "true" : undefined}
              aria-describedby={problemText ? errorId : undefined}
              onChange={(event) => {
                setText(event.target.value);
                if (problem === "empty" && event.target.value.trim() !== "") setProblem(null);
              }}
              onCompositionStart={composition.inputProps.onCompositionStart}
              onCompositionEnd={composition.inputProps.onCompositionEnd}
              onKeyDown={(event) => {
                // Ctrl/⌘ + Enter confirms; never while an input method is composing.
                if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && !composition.isComposing(event)) {
                  event.preventDefault();
                  confirm();
                }
              }}
            />
          </>
        ) : (
          <div className={styles.readRow}>
            <p className={styles.label} aria-hidden="true">
              {labels.fieldLabel}
            </p>
            <blockquote className={styles.quote} lang={transcriptLang} data-nv-transcript>
              {text}
            </blockquote>
            <Button ref={editRef} variant="quiet" icon="edit" onClick={() => setEditing(true)}>
              {labels.edit}
            </Button>
          </div>
        )}

        {details.length > 0 ? (
          <fieldset className={styles.details} aria-describedby={detailsId}>
            <legend className={styles.detailsTitle}>{labels.detailsTitle}</legend>
            <p id={detailsId} className={styles.detailsHint}>
              {labels.detailsHint}
            </p>
            <ul role="list" className={styles.detailList}>
              {details.map((detail) => (
                <li key={`${detail.kind}-${detail.start}`} className={styles.detail}>
                  <span className={styles.detailKind}>{labels.detailKinds[detail.kind]}</span>
                  <span className={styles.detailValue} lang={transcriptLang}>
                    {detail.text}
                  </span>
                </li>
              ))}
            </ul>
            <label className={styles.check}>
              <input
                ref={checkRef}
                type="checkbox"
                checked={detailsChecked}
                aria-invalid={problem === "details" && !detailsChecked ? "true" : undefined}
                aria-describedby={problemText ? errorId : undefined}
                onChange={(event) => {
                  setCheckedKey(event.target.checked ? detailsKey : null);
                  if (event.target.checked) setProblem(null);
                }}
              />
              <span>{labels.detailsConfirm}</span>
            </label>
          </fieldset>
        ) : null}

        <p id={errorId} className={styles.problem} role="alert">
          {problemText}
        </p>

        <div className={styles.actions}>
          <Button variant="secondary" icon="mic" onClick={() => finish(onRecordAgain)}>
            {labels.recordAgain}
          </Button>
          <Button variant="primary" icon="check" onClick={confirm} data-nv-confirm>
            {labels.confirm}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
