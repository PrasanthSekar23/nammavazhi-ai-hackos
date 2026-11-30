import type { JourneyPack, TeachBackCheckpoint } from "@/core/content/journey-pack";
import { normaliseDigits } from "@/core/voice/critical-details";
import type { Verdict } from "./types";

/*
 * Teach-back evaluation (Round 2). Two parts:
 *
 * 1. Evidence: for each checkpoint in the journey pack, what the learner's answer says
 *    about it. This comes either from the deterministic rule-based reader below, or from a
 *    reasoning model whose claims are VALIDATED here (the quote must really occur in the
 *    answer and refer to a known checkpoint). Schema-valid model output is never trusted
 *    on its own.
 * 2. The verdict, computed conservatively from validated evidence by `decideVerdict`,
 *    whichever reader produced it (owner decisions, Phase 0):
 *    - any clearly asserted incorrect fact → MISUNDERSTOOD (shown as a correction);
 *    - any ambiguous or unresolved statement, or nothing usable → UNCLEAR;
 *    - every required checkpoint supported → UNDERSTOOD; some supported → PARTIAL.
 *    A self-correction counts by the learner's final clear position.
 */

export const CHECKPOINT_STATUSES = ["supported", "contradicted", "unclear", "missing"] as const;
export type CheckpointStatus = (typeof CHECKPOINT_STATUSES)[number];

export interface CheckpointResult {
  readonly checkpointId: string;
  readonly factId: string;
  readonly status: CheckpointStatus;
  /** The learner's own words this status rests on (always a substring of the answer). */
  readonly quote: string | null;
}

export interface TeachBackEvaluation {
  readonly verdict: Verdict;
  readonly results: readonly CheckpointResult[];
  /** Facts to restate: the contradicted ones first, then missing required ones. */
  readonly correctionFactIds: readonly string[];
}

/** Words that negate a statement, per language (generic: not topic-specific). */
const NEGATIONS = [
  /\b(?:not|no|never|can't|cannot|isn't|aren't|won't|don't|doesn't|only)\b/iu,
  /(?:இல்லை|இல்ல|கிடையாது|கிடைக்காது|முடியாது|வேண்டாம்|அல்ல|ஆகாது|மட்டும்|மட்டுந்தான்|மட்டும்தான்)/u,
  /(?:नहीं|नही|न ही|मत|सिर्फ़|सिर्फ|केवल)/u,
  // Romanised Tamil (Tanglish) and Hindi (Hinglish).
  /\b(?:illa|illai|kidaiyathu|kidaiyadhu|kidaikkathu|kidaikkadhu|mattum|mattumthaan|nahi|nahin|nai|sirf|keval)\b/iu,
];

/**
 * Words that show the learner is unsure (the statement is unresolved, not wrong). "I think
 * X" is still a clear assertion of X, so only strong hedges count.
 */
const HEDGES = [
  /\b(?:not sure|don't know|do not know|maybe|perhaps|no idea)\b/iu,
  /(?:தெரியல|தெரியாது|தெரியலை|ஒருவேளை|சந்தேகம்)/u,
  /(?:पता नहीं|मालूम नहीं|शायद|यकीन नहीं)/u,
  /\b(?:theriyala|theriyathu|theriyadhu|oruvelai|pata nahi|pata nahin|maloom nahi|shayad)\b/iu,
];

const test = (sources: readonly string[], text: string) => sources.some((source) => new RegExp(source, "iu").test(text));
const any = (patterns: readonly RegExp[], text: string) => patterns.some((p) => p.test(text));

/** Splits an answer into clauses (sentences, and "but"/"however"-style turns). */
export function splitClauses(answer: string): string[] {
  return answer
    .split(/[.!?।\n;]+|,\s*(?:but|however|actually|no wait)\b|\b(?:but|however|actually)\b|(?:ஆனா|ஆனால்|இல்ல இல்ல)|(?:लेकिन|पर |नहीं नहीं)|\b(?:aana|aanaal|illa illa|lekin|nahi nahi)\b/iu)
    .map((clause) => clause?.trim() ?? "")
    .filter((clause) => clause.length > 0);
}

/** What one clause says about one checkpoint, or null if it does not address it. */
function readClause(checkpoint: TeachBackCheckpoint, clause: string): CheckpointStatus | null {
  const text = normaliseDigits(clause);
  if (!test(checkpoint.cues, text)) return null;
  const contradicts = checkpoint.contradicts.length > 0 && test(checkpoint.contradicts, text);
  // Hedges first: "I'm not sure…" contains "not" but is uncertainty, not a negation.
  if (any(HEDGES, text)) return "unclear";
  if (contradicts) {
    // "Not for private schools" restates the fact correctly; "private schools also get it" contradicts it.
    return any(NEGATIONS, text) && checkpoint.negatedContradictionSupports ? "supported" : "contradicted";
  }
  return test(checkpoint.supports, text) ? "supported" : null;
}

/** Deterministic reader: the learner's final clear position on each checkpoint. */
export function readAnswerByRules(pack: JourneyPack, answer: string): CheckpointResult[] {
  const clauses = splitClauses(answer);
  return pack.teachBack.checkpoints.map((checkpoint) => {
    let result: CheckpointResult = { checkpointId: checkpoint.id, factId: checkpoint.factId, status: "missing", quote: null };
    for (const clause of clauses) {
      const status = readClause(checkpoint, clause);
      // Later clauses override earlier ones: a self-correction counts by the final position.
      if (status) result = { ...result, status, quote: clause };
    }
    return result;
  });
}

export interface ModelClaim {
  readonly checkpointId: string;
  readonly status: CheckpointStatus;
  readonly quote: string;
}

/** Normalises for quote matching: case, spacing, punctuation and digit scripts. */
function normaliseForQuote(text: string): string {
  return normaliseDigits(text)
    .toLowerCase()
    .replace(/[\s\p{P}]+/gu, " ")
    .trim();
}

/**
 * Validates claims from a reasoning model: each must name a known checkpoint and quote
 * words that really occur in the answer. Anything else is discarded (and counted), so a
 * model cannot invent evidence. Missing checkpoints stay "missing".
 */
export function validateModelClaims(
  pack: JourneyPack,
  answer: string,
  claims: readonly ModelClaim[],
): { results: CheckpointResult[]; rejected: number } {
  const haystack = normaliseForQuote(answer);
  let rejected = 0;
  const byCheckpoint = new Map<string, CheckpointResult>();
  for (const claim of claims) {
    const checkpoint = pack.teachBack.checkpoints.find((item) => item.id === claim.checkpointId);
    const quote = normaliseForQuote(claim.quote);
    // The quote must really be in the answer AND be about this checkpoint's topic. A
    // "supported" claim must also state the reviewed fact explicitly (the checkpoint's
    // support patterns): understanding is never awarded for what she did not say.
    const quoted = normaliseDigits(claim.quote);
    const relevant = checkpoint ? test(checkpoint.cues, quoted) : false;
    const explicit = claim.status !== "supported" || (checkpoint ? test(checkpoint.supports, quoted) : false);
    if (!checkpoint || claim.status === "missing" || quote.length < 2 || !haystack.includes(quote) || !relevant || !explicit) {
      rejected += 1;
      continue;
    }
    byCheckpoint.set(checkpoint.id, { checkpointId: checkpoint.id, factId: checkpoint.factId, status: claim.status, quote: claim.quote.trim() });
  }
  const results = pack.teachBack.checkpoints.map(
    (checkpoint) =>
      byCheckpoint.get(checkpoint.id) ?? { checkpointId: checkpoint.id, factId: checkpoint.factId, status: "missing" as const, quote: null },
  );
  return { results, rejected };
}

/**
 * Combines validated model evidence with the rule-based reading. Where the rules give a
 * definite reading they have the final say (disagreements are counted); where the rules
 * found nothing, the model's validated claim is used. Returns the merged results.
 */
export function mergeWithRules(
  modelResults: readonly CheckpointResult[],
  ruleResults: readonly CheckpointResult[],
): { results: CheckpointResult[]; disagreements: number; modelAdded: number } {
  let disagreements = 0;
  let modelAdded = 0;
  const results = ruleResults.map((rule, index) => {
    const model = modelResults[index];
    if (rule.status !== "missing") {
      if (model && model.status !== "missing" && model.status !== rule.status) disagreements += 1;
      return rule;
    }
    if (model && model.status !== "missing") {
      modelAdded += 1;
      return model;
    }
    return rule;
  });
  return { results, disagreements, modelAdded };
}

/** The verdict from validated evidence (conservative; see the file header). */
export function decideVerdict(pack: JourneyPack, results: readonly CheckpointResult[]): TeachBackEvaluation {
  const required = new Set(pack.teachBack.checkpoints.filter((item) => item.required).map((item) => item.id));
  const contradicted = results.filter((item) => item.status === "contradicted");
  const unclear = results.filter((item) => item.status === "unclear");
  const supported = results.filter((item) => item.status === "supported");
  const missingRequired = results.filter((item) => required.has(item.checkpointId) && item.status !== "supported");

  let verdict: Verdict;
  if (contradicted.length > 0) verdict = "MISUNDERSTOOD";
  else if (unclear.length > 0 || supported.length === 0) verdict = "UNCLEAR";
  else if (missingRequired.length === 0) verdict = "UNDERSTOOD";
  else verdict = "PARTIAL";

  const correctionFactIds = [
    ...contradicted.map((item) => item.factId),
    ...(verdict === "UNDERSTOOD" ? [] : missingRequired.filter((item) => item.status !== "contradicted").map((item) => item.factId)),
  ].filter((factId, index, all) => all.indexOf(factId) === index);
  return { verdict, results, correctionFactIds };
}

/** Rule-based evaluation end to end (used when no reasoning model is enabled). */
export function evaluateByRules(pack: JourneyPack, answer: string): TeachBackEvaluation {
  return decideVerdict(pack, readAnswerByRules(pack, answer));
}
