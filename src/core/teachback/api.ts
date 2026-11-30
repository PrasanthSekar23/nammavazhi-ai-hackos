import { z } from "zod";
import { SPEECH_LANGUAGES } from "@/core/voice/speech-api";
import { CHECKPOINT_STATUSES } from "./engine";
import { VERDICTS } from "./types";

/** POST /api/teach-back: contracts shared by the server and the browser (Round 2). */

export const TEACH_BACK_MAX_CHARACTERS = 2_000;

export const teachBackRequestSchema = z
  .object({
    answer: z.string().trim().min(1).max(TEACH_BACK_MAX_CHARACTERS),
    language: z.enum(SPEECH_LANGUAGES),
  })
  .strict();
export type TeachBackRequest = z.infer<typeof teachBackRequestSchema>;

/**
 * How the answer was read:
 * - "rules": the deterministic rule-based reader (not AI), always labelled as such;
 * - "model": a reasoning model proposed the evidence, which was then validated.
 */
export const TEACH_BACK_METHODS = ["rules", "model"] as const;

export const teachBackResponseSchema = z
  .object({
    verdict: z.enum(VERDICTS),
    results: z
      .array(
        z.object({
          checkpointId: z.string().min(1),
          factId: z.string().min(1),
          status: z.enum(CHECKPOINT_STATUSES),
          quote: z.string().nullable(),
        }),
      )
      .min(1),
    correctionFactIds: z.array(z.string()),
    method: z.enum(TEACH_BACK_METHODS),
    source: z.enum(["mock", "live"]),
    providerId: z.string().min(1).max(64),
    model: z.string().max(64).nullable(),
    /** True when a model was configured but failed, so the rules answered instead. */
    fallback: z.boolean(),
    /** Model claims discarded because their quotes were not in the answer. */
    rejectedClaims: z.number().int().nonnegative(),
    /** Checkpoints where the model disagreed with a definite rule-based reading (the rules decided). */
    disagreements: z.number().int().nonnegative(),
    /** Checkpoints the rules did not cover, filled from validated model evidence. */
    modelAdded: z.number().int().nonnegative(),
  })
  .strict();
export type TeachBackResponse = z.infer<typeof teachBackResponseSchema>;
