import { NammaVazhiError, StructuredOutputError } from "@/core/errors";
import type {
  ReasoningModel,
  StructuredGenerationRequest,
  StructuredGenerationResult,
} from "@/providers/types";

/** Supplies the raw output a test expects the model to produce for a given task and input. */
export type ScriptedResponder = (request: { readonly task: string; readonly input: string }) => unknown;

/**
 * Deterministic stand-in for a reasoning model. It never invents output: without a script it
 * refuses. Scripted output goes through the same schema check a real adapter must apply.
 */
export class MockReasoningModel implements ReasoningModel {
  readonly providerId = "mock-reasoning";
  readonly source = "mock" as const;
  readonly model = "mock-deterministic";

  readonly #responder: ScriptedResponder | null;

  constructor(responder: ScriptedResponder | null = null) {
    this.#responder = responder;
  }

  async generateStructured<T>(
    request: StructuredGenerationRequest<T>,
  ): Promise<StructuredGenerationResult<T>> {
    if (this.#responder === null) {
      throw new NammaVazhiError(
        "MOCK_SCRIPT_MISSING",
        `No scripted mock response is configured for task "${request.task}".`,
      );
    }
    const parsed = request.schema.safeParse(this.#responder({ task: request.task, input: request.input }));
    if (!parsed.success) {
      throw new StructuredOutputError(request.task);
    }
    return {
      data: parsed.data,
      model: this.model,
      providerId: this.providerId,
      source: this.source,
    };
  }
}
