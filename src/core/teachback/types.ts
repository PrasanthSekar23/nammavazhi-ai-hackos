/**
 * Display types for teach-back results (owner decisions 5 and 6). These describe what the
 * interface shows; the classification logic itself is a later, separately approved phase.
 *
 * - UNCLEAR: ambiguous or unresolved statements. Never framed as the learner's fault.
 * - MISUNDERSTOOD: a clearly asserted incorrect fact. Shown as a correction, not a failure.
 * - A self-correction is judged on its final, clear position.
 */
export const VERDICTS = ["UNDERSTOOD", "PARTIAL", "MISUNDERSTOOD", "UNCLEAR"] as const;
export type Verdict = (typeof VERDICTS)[number];

export const EVIDENCE_STATUSES = ["supported", "missing", "contradicted", "notChecked"] as const;
export type EvidenceStatus = (typeof EVIDENCE_STATUSES)[number];

export interface EvidenceItem {
  /** Must refer to a fact in the content pack; evidence validation rejects unknown ids. */
  readonly factId: string;
  readonly status: EvidenceStatus;
}
