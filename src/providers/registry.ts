import "server-only";
import type { RuntimeConfig } from "@/core/config/runtime-config";
import { SarvamSpeechToText, SarvamTextToSpeech } from "@/providers/live/sarvam";
import { SarvamReasoningModel } from "@/providers/live/sarvam-reasoning";
import { UnavailableLiveReasoningModel } from "@/providers/live/unavailable";
import { MockReasoningModel, type ScriptedResponder } from "@/providers/mock/mock-reasoning-model";
import { MockSpeechToText, type MockSpeechScript } from "@/providers/mock/mock-speech-to-text";
import { MockTextToSpeech } from "@/providers/mock/mock-text-to-speech";
import type { ProviderSet } from "@/providers/types";

export interface CreateProvidersOptions {
  /** Scripted output for the mock reasoning model (tests and demos only). */
  readonly mockReasoningResponder?: ScriptedResponder;
  /** Demo lines for the mock speech-to-text (from the active journey pack). */
  readonly mockSpeechScript?: MockSpeechScript;
}

/** Chooses mock or live implementations. Creating providers never needs credentials. */
export function createProviders(
  config: RuntimeConfig,
  options: CreateProvidersOptions = {},
): ProviderSet {
  if (config.mode === "mock") {
    return {
      mode: "mock",
      speechToText: new MockSpeechToText(options.mockSpeechScript ?? null),
      textToSpeech: new MockTextToSpeech(),
      reasoning: new MockReasoningModel(options.mockReasoningResponder ?? null),
    };
  }
  return {
    mode: "live",
    // Round 2: real Sarvam speech. Every call is guarded by quotas and the credit budget in the API layer.
    speechToText: new SarvamSpeechToText(config),
    textToSpeech: new SarvamTextToSpeech(config),
    // Only when explicitly configured; otherwise teach-back uses the labelled rule-based reader.
    reasoning: config.reasoning.provider === "sarvam" ? new SarvamReasoningModel(config) : new UnavailableLiveReasoningModel(config),
  };
}

/** A credential-free summary that is safe to expose (for example, from a health check). */
export function describeProviders(providers: ProviderSet) {
  return {
    mode: providers.mode,
    providers: {
      speechToText: { source: providers.speechToText.source, providerId: providers.speechToText.providerId },
      textToSpeech: { source: providers.textToSpeech.source, providerId: providers.textToSpeech.providerId },
      reasoning: { source: providers.reasoning.source, providerId: providers.reasoning.providerId },
    },
  };
}
