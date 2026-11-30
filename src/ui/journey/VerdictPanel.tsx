import type { ReactNode } from "react";
import { format } from "@/core/i18n";
import type { EvidenceStatus, Verdict } from "@/core/teachback/types";
import { Icon } from "@/ui/primitives/Icon";
import { EVIDENCE_ICON } from "./Lists";
import styles from "./VerdictPanel.module.css";

/**
 * Verdict glyph, built from the kolam node: a filled node (understood), a half-filled
 * node (partly), a node with a correction mark (needs correcting) and a dotted node
 * (unclear). Shape carries the meaning as well as colour.
 */
export function VerdictGlyph({ verdict }: { readonly verdict: Verdict }) {
  return (
    <svg className={styles.glyph} viewBox="0 0 40 40" aria-hidden="true" focusable="false" data-verdict-glyph={verdict}>
      {verdict === "UNDERSTOOD" ? (
        <>
          <circle cx="20" cy="20" r="17" className={styles.fill} />
          <path d="M12.5 20.5l5 5 10-11" className={styles.mark} />
        </>
      ) : null}
      {verdict === "PARTIAL" ? (
        <>
          <circle cx="20" cy="20" r="16" className={styles.ring} />
          <path d="M20 4a16 16 0 0 1 0 32z" className={styles.fill} />
        </>
      ) : null}
      {verdict === "MISUNDERSTOOD" ? (
        <>
          <circle cx="20" cy="20" r="16" className={styles.ring} />
          <path d="M13 26.5h4.5l9-9a2.3 2.3 0 0 0-3.2-3.2l-9 9z" className={styles.markFill} />
        </>
      ) : null}
      {verdict === "UNCLEAR" ? (
        <>
          <circle cx="20" cy="20" r="16" className={styles.dotted} />
          <path d="M16.5 16.5a3.6 3.6 0 1 1 5 3.3c-1 .5-1.5 1.2-1.5 2.4v.8M20 27h0" className={styles.markLine} />
        </>
      ) : null}
    </svg>
  );
}

export interface EvidenceView {
  readonly factNumber: number;
  readonly text: string;
  readonly status: EvidenceStatus;
  readonly statusLabel: string;
}

export interface VerdictPanelProps {
  readonly verdict: Verdict;
  /** Verdict name, e.g. "Partly understood". Read by screen readers; the title says it visually. */
  readonly label: string;
  readonly title: string;
  readonly body: string;
  readonly evidence: readonly EvidenceView[];
  readonly refTemplate: string;
  readonly followUp?: { readonly label: string; readonly question: string };
  readonly correction?: {
    readonly youSaidLabel: string;
    readonly youSaid: string;
    readonly factLabel: string;
    readonly fact: string;
  };
  /** One filled button at most: turmeric only when it starts the voice, otherwise primary. */
  readonly actions: ReactNode;
  readonly footer: ReactNode;
}

/**
 * Teach-back result: the one raised surface on the screen. Not a test score (no marks or
 * percentages). A misunderstanding is shown as a correction in indigo (kumkum red is
 * reserved for system errors), and an unclear answer is never framed as the learner's fault.
 */
export function VerdictPanel({
  verdict,
  label,
  title,
  body,
  evidence,
  refTemplate,
  followUp,
  correction,
  actions,
  footer,
}: VerdictPanelProps) {
  return (
    <section className={styles.panel} data-verdict={verdict} aria-labelledby="verdict-title">
      <VerdictGlyph verdict={verdict} />
      <div className={styles.content}>
        <div className={styles.headings}>
          <p className="nv-visually-hidden">{label}</p>
          <h2 id="verdict-title" className={styles.title}>
            {title}
          </h2>
          <p className={styles.body}>{body}</p>
        </div>

        {correction ? (
          <dl className={styles.correction}>
            <div className={styles.said}>
              <dt>{correction.youSaidLabel}</dt>
              <dd>{correction.youSaid}</dd>
            </div>
            <div className={styles.factSays}>
              <dt>{correction.factLabel}</dt>
              <dd>{correction.fact}</dd>
            </div>
          </dl>
        ) : null}

        {evidence.length > 0 ? (
          <ul role="list" className={styles.evidence}>
            {evidence.map((item) => (
              <li key={item.factNumber} className={styles.evidenceItem} data-evidence={item.status}>
                <span className={styles.evidenceIcon}>
                  <Icon name={EVIDENCE_ICON[item.status]} />
                </span>
                <span className={styles.evidenceText}>
                  <span className={styles.evidenceStatus}>{item.statusLabel}</span>
                  <span>
                    {item.text}{" "}
                    <a
                      href={`#fact-${item.factNumber}`}
                      className={styles.factLink}
                      aria-label={format(refTemplate, { n: item.factNumber })}
                      data-nv-target="inline"
                    >
                      {item.factNumber}
                    </a>
                  </span>
                </span>
              </li>
            ))}
          </ul>
        ) : null}

        {followUp ? (
          <p className={styles.followUp}>
            <span className={styles.followUpLabel}>{followUp.label}</span>
            <span className={styles.followUpQuestion}>{followUp.question}</span>
          </p>
        ) : null}

        <div className={styles.actions}>{actions}</div>
        <footer className={styles.footer}>{footer}</footer>
      </div>
    </section>
  );
}
