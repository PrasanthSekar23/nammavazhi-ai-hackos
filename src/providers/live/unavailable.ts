import "server-only";
import {
  requireLiveReasoning,
  requireSarvamApiKey,
  type RuntimeConfig,
} from "@/core/config/runtime-config";
import { LiveProviderUnavailableError } from "@/core/errors";
import type {
  ReasoningModel,
  SpeechToTextProvider,
  SpeechToTextResult,
  StructuredGenerationResult,
  TextToSpeechProvider,
  TextToSpeechResult,
} from "@/providers/types";

/*
 * Placeholders for real providers. They make NO network requests. Each operation first checks
 * its NAMMAVAZHI_* credential (so a missing key is reported clearly), then refuses because live
 * integrations are not implemented or approved yet. Real adapters replace these in later phases.
 */

export class UnavailableLiveSpeechToText implements SpeechToTextProvider {
  readonly providerId = "sarvam-stt";
  readonly source = "live" as const;

  constructor(private readonly config: RuntimeConfig) {}

  async transcribe(): Promise<SpeechToTextResult> {
    requireSarvamApiKey(this.config);
    throw new LiveProviderUnavailableError(this.providerId);
  }
}

export class UnavailableLiveTextToSpeech implements TextToSpeechProvider {
  readonly providerId = "sarvam-tts";
  readonly source = "live" as const;

  constructor(private readonly config: RuntimeConfig) {}

  async synthesize(): Promise<TextToSpeechResult> {
    requireSarvamApiKey(this.config);
    throw new LiveProviderUnavailableError(this.providerId);
  }
}

export class UnavailableLiveReasoningModel implements ReasoningModel {
  readonly source = "live" as const;

  constructor(private readonly config: RuntimeConfig) {}

  get providerId(): string {
    return this.config.reasoning.provider ?? "unconfigured";
  }

  get model(): string {
    return this.config.reasoning.model ?? "unconfigured";
  }

  async generateStructured<T>(): Promise<StructuredGenerationResult<T>> {
    requireLiveReasoning(this.config);
    throw new LiveProviderUnavailableError(this.providerId);
  }
}
