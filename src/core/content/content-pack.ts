import { z } from "zod";

/**
 * A content pack holds one topic's reviewed facts, sources and next steps in all three
 * languages. Screens and components read topics only through this shape, so the topic
 * can be replaced (for example by the Round 2 challenge) without changing any component.
 */
const localized = z.object({
  ta: z.string().min(1),
  hi: z.string().min(1),
  en: z.string().min(1),
});
export type Localized = z.infer<typeof localized>;

const id = z.string().regex(/^[a-z0-9-]+$/, "Ids use lowercase letters, digits and hyphens.");

export const contentPackSchema = z
  .object({
    id,
    /** True for fictional or illustrative content. The UI must label it as sample data. */
    sample: z.boolean(),
    topic: localized,
    summary: localized,
    sources: z
      .array(
        z.object({
          id,
          title: localized,
          publisher: localized,
          /** Date a person last checked this source (YYYY-MM-DD). */
          reviewedOn: z.iso.date(),
        }),
      )
      .min(1),
    facts: z.array(z.object({ id, text: localized, sourceId: id })).min(1),
    steps: z.array(z.object({ id, title: localized, detail: localized, sourceId: id })).min(1),
  })
  .superRefine((pack, ctx) => {
    const sourceIds = new Set(pack.sources.map((source) => source.id));
    const check = (sourceId: string, path: (string | number)[]) => {
      if (!sourceIds.has(sourceId)) {
        ctx.addIssue({ code: "custom", message: `Unknown source "${sourceId}".`, path });
      }
    };
    pack.facts.forEach((fact, index) => check(fact.sourceId, ["facts", index, "sourceId"]));
    pack.steps.forEach((step, index) => check(step.sourceId, ["steps", index, "sourceId"]));
  });

export type ContentPack = z.infer<typeof contentPackSchema>;
