import { Badge } from "@/ui/primitives/Badge";
import styles from "./ConfirmedAnswers.module.css";

export interface ConfirmedAnswerView {
  readonly id: string;
  readonly text: string;
  readonly lang: string;
  /** How the answer was made, e.g. "Simulated transcript, confirmed by you" or "Typed by you". */
  readonly originLabel: string;
  /** Marks a simulated transcript, so it is never mistaken for recognised speech. */
  readonly simulatedLabel?: string;
}

/**
 * Answers the user has confirmed in this session, in order. Each says how it was made
 * (spoken and checked, corrected, or typed) and whether the transcript was simulated.
 * Renders nothing until there is at least one answer.
 */
export function ConfirmedAnswers({
  title,
  note,
  answers,
}: {
  readonly title: string;
  readonly note: string;
  readonly answers: readonly ConfirmedAnswerView[];
}) {
  if (answers.length === 0) return null;
  return (
    <section className={styles.answers} aria-labelledby="confirmed-answers-title" data-nv-confirmed-answers>
      <h2 id="confirmed-answers-title" className={styles.title}>
        {title}
      </h2>
      <ol role="list" className={styles.list}>
        {answers.map((answer) => (
          <li key={answer.id} className={styles.item} data-nv-answer>
            <blockquote className={styles.quote} lang={answer.lang}>
              {answer.text}
            </blockquote>
            <p className={styles.meta}>
              {answer.simulatedLabel ? <Badge tone="mock">{answer.simulatedLabel}</Badge> : null}
              <span>{answer.originLabel}</span>
            </p>
          </li>
        ))}
      </ol>
      <p className={styles.note}>{note}</p>
    </section>
  );
}
