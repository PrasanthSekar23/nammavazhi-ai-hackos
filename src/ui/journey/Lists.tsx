import type { ChangeEvent, ReactNode } from "react";
import type { EvidenceStatus } from "@/core/teachback/types";
import { Icon, type IconName } from "@/ui/primitives/Icon";
import styles from "./Journey.module.css";

export const EVIDENCE_ICON: Readonly<Record<EvidenceStatus, IconName>> = {
  supported: "check",
  missing: "question",
  contradicted: "notEqual",
  notChecked: "info",
};

export interface FactView {
  readonly number: number;
  readonly text: string;
  /** Source and review date, already localised. */
  readonly meta: string;
  /** Teach-back status for this fact, when shown next to an answer. */
  readonly evidence?: { readonly status: EvidenceStatus; readonly label: string };
}

/** The reviewed facts an explanation relies on. Each item is a link target (#fact-n). */
export function FactList({
  title,
  badge,
  facts,
}: {
  readonly title: string;
  readonly badge?: ReactNode;
  readonly facts: readonly FactView[];
}) {
  // A plain block, not a landmark: the reference pane around it is already labelled.
  return (
    <div>
      <div className={styles.factsHeader}>
        <h2 id="facts-title" className={styles.factsTitle}>
          {title}
        </h2>
        {badge}
      </div>
      <ol role="list" className={styles.facts}>
        {facts.map((fact) => (
          <li key={fact.number} id={`fact-${fact.number}`} className={styles.fact}>
            <span className={styles.factNumber} aria-hidden="true">
              {fact.number}
            </span>
            <p className={styles.factText}>{fact.text}</p>
            <p className={styles.factMeta}>{fact.meta}</p>
            {fact.evidence ? (
              <p className={styles.factStatus} data-evidence={fact.evidence.status}>
                <Icon name={EVIDENCE_ICON[fact.evidence.status]} />
                {fact.evidence.label}
              </p>
            ) : null}
          </li>
        ))}
      </ol>
    </div>
  );
}

export interface StepView {
  readonly id: string;
  readonly number: number;
  readonly title: string;
  readonly detail: string;
  readonly source: string;
}

/**
 * Numbered next steps (a real sequence), each with its source and a "done" checkbox.
 * Each checkbox is named "Done" plus its step title, so the names are unique.
 */
export function StepList({
  steps,
  doneLabel,
  headingLevel = 2,
  checked,
  onToggle,
}: {
  readonly steps: readonly StepView[];
  readonly doneLabel: string;
  readonly headingLevel?: 2 | 3;
  /** Controlled: the ids of ticked steps (with `onToggle`), e.g. to keep them across a refresh. */
  readonly checked?: ReadonlySet<string>;
  readonly onToggle?: (id: string, checked: boolean) => void;
}) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <ol role="list" className={styles.steps}>
      {steps.map((step) => (
        <li key={step.id} className={styles.step}>
          <span className={styles.stepNumber} aria-hidden="true">
            {step.number}
          </span>
          <div className={styles.stepBody}>
            <Heading className={styles.stepTitle} id={`step-${step.id}`}>
              {step.title}
            </Heading>
            <p className={styles.stepDetail}>{step.detail}</p>
            <div className={styles.stepFooter}>
              <span className={styles.source}>
                <Icon name="document" />
                {step.source}
              </span>
              <label className={styles.done}>
                <input
                  type="checkbox"
                  name={`done-${step.id}`}
                  aria-labelledby={`done-${step.id} step-${step.id}`}
                  {...(checked && onToggle
                    ? { checked: checked.has(step.id), onChange: (event: ChangeEvent<HTMLInputElement>) => onToggle(step.id, event.target.checked) }
                    : {})}
                />
                <span id={`done-${step.id}`}>{doneLabel}</span>
              </label>
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

export interface SourceView {
  readonly id: string;
  readonly title: string;
  readonly meta: string;
}

export function SourceList({ sources }: { readonly sources: readonly SourceView[] }) {
  return (
    <ul role="list" className={styles.sources}>
      {sources.map((source) => (
        <li key={source.id} className={styles.sourceItem}>
          <Icon name="document" />
          <p className={styles.sourceTitle}>{source.title}</p>
          <p className={styles.sourceMeta}>{source.meta}</p>
        </li>
      ))}
    </ul>
  );
}
