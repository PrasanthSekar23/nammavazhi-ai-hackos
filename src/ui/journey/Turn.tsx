import type { ReactNode } from "react";
import { format } from "@/core/i18n";
import styles from "./Journey.module.css";

/**
 * One turn of the conversation, laid out like an edited transcript rather than chat
 * bubbles: a small speaker label, then the user's words as a quotation or the
 * assistant's answer as a reading surface.
 */
export function Turn({
  speaker,
  label,
  lang,
  children,
}: {
  readonly speaker: "you" | "assistant";
  readonly label: string;
  /** Language of the turn's content when it differs from the page (e.g. "ta-Latn"). */
  readonly lang?: string;
  readonly children: ReactNode;
}) {
  return (
    <section className={styles.turn} data-speaker={speaker}>
      <h2 className={styles.speaker}>{label}</h2>
      {speaker === "you" ? (
        <blockquote className={styles.quote} lang={lang}>
          {children}
        </blockquote>
      ) : (
        <div className={styles.reading} lang={lang}>
          {children}
        </div>
      )}
    </section>
  );
}

export interface ExplanationSegment {
  readonly text: string;
  /** 1-based number of the reviewed fact this sentence relies on. */
  readonly fact?: number;
}

/** Explanation text with numbered references to the reviewed facts. */
export function Explanation({
  segments,
  refTemplate,
}: {
  readonly segments: readonly ExplanationSegment[];
  /** Accessible name of a reference, e.g. "Fact {n}". */
  readonly refTemplate: string;
}) {
  return (
    <p className={styles.explanation}>
      {segments.map((segment, index) => {
        // Keep the reference on the same line as the word before it.
        const split = segment.fact ? segment.text.lastIndexOf(" ") + 1 : segment.text.length;
        return (
          <span key={index}>
            {segment.text.slice(0, split)}
            {segment.fact ? (
              <span className={styles.keep}>
                {segment.text.slice(split)}
                <a
                  href={`#fact-${segment.fact}`}
                  className={styles.ref}
                  aria-label={format(refTemplate, { n: segment.fact })}
                  data-nv-target="inline"
                >
                  {segment.fact}
                </a>
              </span>
            ) : null}{" "}
          </span>
        );
      })}
    </p>
  );
}
