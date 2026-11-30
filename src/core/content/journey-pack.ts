import { z } from "zod";

/*
 * A journey pack (Round 2): one topic's reviewed facts, intake questions, teach-back
 * checkpoints, next steps, documents and contacts, in Tamil, Hindi and English. Every
 * screen, the teach-back engine and the server read the topic only through this shape, so
 * no reusable code names a scheme. Anything not confirmed by an authoritative source is
 * marked "unverified" and the UI labels it so.
 */

const localized = z.object({ ta: z.string().min(1), hi: z.string().min(1), en: z.string().min(1) });
export type LocalizedText = z.infer<typeof localized>;

const id = z.string().regex(/^[a-z0-9-]+$/, "Ids use lowercase letters, digits and hyphens.");

/** A regular expression source, checked to compile (case-insensitive, Unicode). */
const pattern = z.string().min(1).refine(
  (source) => {
    try {
      new RegExp(source, "iu");
      return true;
    } catch {
      return false;
    }
  },
  { message: "Not a valid regular expression." },
);

export const VERIFICATION = ["verified", "unverified"] as const;
export type Verification = (typeof VERIFICATION)[number];

const source = z.object({
  id,
  title: localized,
  publisher: localized,
  url: z.url({ protocol: /^https$/ }),
  /** Date a person last checked this source (YYYY-MM-DD). */
  reviewedOn: z.iso.date(),
  kind: z.enum(["official", "news"]),
});

const fact = z.object({ id, text: localized, sourceIds: z.array(id).min(1), status: z.enum(VERIFICATION) });

const option = z.object({
  id,
  label: localized,
  /** What this answer means for eligibility: shown to the user as an indication only. */
  outcome: z.enum(["eligible", "notEligible", "check"]),
  note: localized.optional(),
});

const intakeQuestion = z.object({ id, question: localized, options: z.array(option).min(2) });

/** One thing a correct explanation must get right, with cues in all three languages. */
const checkpoint = z.object({
  id,
  factId: id,
  /** Needed for UNDERSTOOD (others only add detail). */
  required: z.boolean(),
  /** The clause talks about this topic. */
  cues: z.array(pattern).min(1),
  /** The clause states the fact correctly. */
  supports: z.array(pattern).min(1),
  /** The clause asserts something the facts contradict. */
  contradicts: z.array(pattern),
  /** A contradicting phrase that is negated ("not for private schools") states the fact correctly. */
  negatedContradictionSupports: z.boolean(),
  /** Short label for the evidence list, e.g. "Who can apply". */
  label: localized,
});

export const journeyPackSchema = z
  .object({
    id,
    topic: localized,
    summary: localized,
    /** Words that show a question is about this topic (any language). */
    intentCues: z.array(pattern).min(1),
    /**
     * What this pack covers, so a question outside it is never answered with this pack's
     * eligibility rules: the region it applies to, and cues (any language) for other regions
     * and other schemes. Matching any of them puts a question out of scope.
     */
    scope: z.object({
      region: localized,
      otherRegionCues: z.array(pattern).min(1),
      otherSchemeCues: z.array(pattern),
    }),
    sources: z.array(source).min(1),
    facts: z.array(fact).min(1),
    /** The explanation, sentence by sentence, each tied to the fact it relies on. */
    explanation: z.array(z.object({ text: localized, factId: id })).min(1),
    intake: z.array(intakeQuestion).min(1),
    teachBack: z.object({ question: localized, checkpoints: z.array(checkpoint).min(1) }),
    steps: z
      .array(
        z.object({
          id,
          title: localized,
          detail: localized,
          sourceIds: z.array(id).min(1),
          status: z.enum(VERIFICATION),
          /** Shown only when the answer to an intake question is one of these options ("" = not answered). */
          when: z.object({ questionId: id, optionIds: z.array(z.string()).min(1) }).optional(),
        }),
      )
      .min(1),
    documents: z.array(z.object({ id, text: localized, sourceIds: z.array(id), status: z.enum(VERIFICATION) })).min(1),
    contacts: z
      .array(
        z.object({
          id,
          name: localized,
          detail: localized,
          phone: z.string().regex(/^[0-9 +-]{3,20}$/).optional(),
          url: z.url({ protocol: /^https$/ }).optional(),
          sourceIds: z.array(id),
          status: z.enum(VERIFICATION),
        }),
      )
      .min(1),
    /** Simulated transcripts for the no-key demonstration (mock speech-to-text only). */
    demoTranscripts: z.object({
      intake: localized,
      /** Teach-back answers in order: the first is deliberately wrong, the next is right. */
      teachBack: z.array(localized).min(1),
    }),
  })
  .superRefine((pack, ctx) => {
    const sourceIds = new Set(pack.sources.map((item) => item.id));
    const factIds = new Set(pack.facts.map((item) => item.id));
    const checkSources = (ids: readonly string[], path: (string | number)[]) =>
      ids.forEach((sourceId) => {
        if (!sourceIds.has(sourceId)) ctx.addIssue({ code: "custom", message: `Unknown source "${sourceId}".`, path });
      });
    const checkFact = (factId: string, path: (string | number)[]) => {
      if (!factIds.has(factId)) ctx.addIssue({ code: "custom", message: `Unknown fact "${factId}".`, path });
    };
    pack.facts.forEach((item, index) => {
      checkSources(item.sourceIds, ["facts", index]);
      // A fact can be "verified" only with an official source behind it.
      const official = item.sourceIds.some((sid) => pack.sources.find((s) => s.id === sid)?.kind === "official");
      if (item.status === "verified" && !official) {
        ctx.addIssue({ code: "custom", message: `Fact "${item.id}" is verified without an official source.`, path: ["facts", index] });
      }
    });
    pack.explanation.forEach((item, index) => checkFact(item.factId, ["explanation", index]));
    pack.teachBack.checkpoints.forEach((item, index) => checkFact(item.factId, ["teachBack", "checkpoints", index]));
    pack.steps.forEach((item, index) => checkSources(item.sourceIds, ["steps", index]));
    pack.documents.forEach((item, index) => checkSources(item.sourceIds, ["documents", index]));
    pack.contacts.forEach((item, index) => checkSources(item.sourceIds, ["contacts", index]));
  });

export type JourneyPack = z.infer<typeof journeyPackSchema>;
export type TeachBackCheckpoint = JourneyPack["teachBack"]["checkpoints"][number];

export type JourneyStep = JourneyPack["steps"][number];

/** The steps that apply to these intake answers (a step with `when` shows only for the listed options). */
export function stepsFor(pack: JourneyPack, details: Readonly<Record<string, string>>): JourneyStep[] {
  return pack.steps.filter((step) => !step.when || step.when.optionIds.includes(details[step.when.questionId] ?? ""));
}

/** Every distinct list of steps the journey can show, for every combination of the answers steps depend on. */
export function allStepVariants(pack: JourneyPack): JourneyStep[][] {
  const questionIds = [...new Set(pack.steps.flatMap((step) => (step.when ? [step.when.questionId] : [])))];
  let combinations: Record<string, string>[] = [{}];
  for (const questionId of questionIds) {
    const options = [...(pack.intake.find((question) => question.id === questionId)?.options.map((option) => option.id) ?? []), ""];
    combinations = combinations.flatMap((combination) => options.map((option) => ({ ...combination, [questionId]: option })));
  }
  return combinations.map((details) => stepsFor(pack, details));
}

export type Scope = "inScope" | "unmatched" | "otherRegion" | "otherScheme";

/**
 * Whether a question is about this pack's topic. Another region or another scheme is out of
 * scope even when the question also sounds like this topic (e.g. college help in another
 * state): this pack's rules must never be offered as advice there.
 */
export function scopeOf(pack: JourneyPack, question: string): Scope {
  const matches = (cues: readonly string[]) => cues.some((cue) => new RegExp(cue, "iu").test(question));
  if (matches(pack.scope.otherRegionCues)) return "otherRegion";
  if (matches(pack.scope.otherSchemeCues)) return "otherScheme";
  return matches(pack.intentCues) ? "inScope" : "unmatched";
}
