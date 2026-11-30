import "server-only";
import { z } from "zod";
import { requireLiveReasoning, type RuntimeConfig } from "@/core/config/runtime-config";
import { ProviderRequestError, StructuredOutputError } from "@/core/errors";
import type { ReasoningModel, StructuredGenerationRequest, StructuredGenerationResult } from "@/providers/types";

/*
 * LIVE reasoning through Sarvam's OpenAI-compatible chat completions (Round 2), used only
 * when NAMMAVAZHI_REASONING_PROVIDER=sarvam and NAMMAVAZHI_REASONING_MODEL are set (no
 * default model). Trusted instructions go in the system message; the learner's answer is
 * untrusted and goes in the user message only. The JSON reply is checked against the
 * caller's schema here, and the caller validates the evidence again: schema-valid output
 * is a format safeguard, never proof of correctness.
 */

const URL_COMPLETIONS = "https://api.sarvam.ai/v1/chat/completions";
const TIMEOUT_MS = 25_000;

const completion = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string().nullable() }) })).min(1),
});

export class SarvamReasoningModel implements ReasoningModel {
  readonly providerId = "sarvam-chat";
  readonly source = "live" as const;

  constructor(private readonly config: RuntimeConfig) {}

  get model(): string {
    return this.config.reasoning.model ?? "unconfigured";
  }

  async generateStructured<T>(request: StructuredGenerationRequest<T>): Promise<StructuredGenerationResult<T>> {
    const settings = requireLiveReasoning(this.config);
    let response: Response;
    try {
      response = await fetch(URL_COMPLETIONS, {
        method: "POST",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${settings.apiKey.reveal()}`,
          "api-subscription-key": settings.apiKey.reveal(),
        },
        body: JSON.stringify({
          model: settings.model,
          temperature: 0,
          reasoning_effort: "low",
          max_tokens: 900,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: request.instructions },
            { role: "user", content: request.input },
          ],
        }),
      });
    } catch (error) {
      const timedOut = (error as { name?: string } | null)?.name === "TimeoutError";
      throw new ProviderRequestError(this.providerId, timedOut ? "timeout" : "unavailable");
    }
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      throw new ProviderRequestError(this.providerId, response.status === 429 ? "rateLimited" : "unavailable", response.status);
    }
    const body = completion.safeParse(await response.json().catch(() => null));
    const content = body.success ? body.data.choices[0]?.message.content : null;
    if (!content) throw new StructuredOutputError(request.task);
    let json: unknown;
    try {
      // Some models wrap JSON in a code fence; take the outermost object.
      json = JSON.parse(content.slice(content.indexOf("{"), content.lastIndexOf("}") + 1));
    } catch {
      throw new StructuredOutputError(request.task);
    }
    const parsed = request.schema.safeParse(json);
    if (!parsed.success) throw new StructuredOutputError(request.task);
    return { data: parsed.data, model: settings.model, providerId: this.providerId, source: this.source };
  }
}
