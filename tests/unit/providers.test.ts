import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { ENV_VARS, loadRuntimeConfig } from "@/core/config/runtime-config";
import {
  ConfigError,
  LiveProviderUnavailableError,
  MissingCredentialError,
  NammaVazhiError,
  ProviderInputError,
  ProviderRequestError,
  StructuredOutputError,
} from "@/core/errors";
import { MOCK_AUTO_DETECTED_LANGUAGE, MOCK_TRANSCRIPTS } from "@/providers/mock/fixtures";
import { MockReasoningModel } from "@/providers/mock/mock-reasoning-model";
import { TTS_MAX_CHARACTERS } from "@/providers/mock/mock-text-to-speech";
import { createProviders, describeProviders } from "@/providers/registry";
import { SUPPORTED_LANGUAGES } from "@/providers/types";

const SAMPLE_AUDIO = new Uint8Array([1, 2, 3, 4]);
const ascii = (bytes: Uint8Array) => Buffer.from(bytes).toString("ascii");

const verdictSchema = z.object({
  status: z.enum(["UNDERSTOOD", "PARTIAL", "MISUNDERSTOOD", "UNCLEAR"]),
  evidenceId: z.string().nullable(),
});
const verdictRequest = {
  task: "test.verdict",
  instructions: "Classify the answer.",
  input: "user answer",
  schema: verdictSchema,
};

describe("mock mode (default)", () => {
  const providers = createProviders(loadRuntimeConfig({}));

  it("uses mock implementations for every provider", () => {
    expect(describeProviders(providers)).toEqual({
      mode: "mock",
      providers: {
        speechToText: { source: "mock", providerId: "mock-stt" },
        textToSpeech: { source: "mock", providerId: "mock-tts" },
        reasoning: { source: "mock", providerId: "mock-reasoning" },
      },
    });
  });

  it("returns the same fixed transcript for each language on every call", async () => {
    for (const language of SUPPORTED_LANGUAGES) {
      const request = { audio: SAMPLE_AUDIO, mimeType: "audio/webm", languageHint: language };
      const first = await providers.speechToText.transcribe(request);
      const second = await providers.speechToText.transcribe(request);
      expect(first).toEqual(second);
      expect(first.transcript).toBe(MOCK_TRANSCRIPTS[language]);
      expect(first.detectedLanguage).toBe(language);
      expect(first.source).toBe("mock");
    }
  });

  it("resolves automatic language detection to a fixed language", async () => {
    const result = await providers.speechToText.transcribe({
      audio: SAMPLE_AUDIO,
      mimeType: "audio/webm",
      languageHint: "auto",
    });
    expect(result.detectedLanguage).toBe(MOCK_AUTO_DETECTED_LANGUAGE);
  });

  it("rejects empty audio", async () => {
    await expect(
      providers.speechToText.transcribe({
        audio: new Uint8Array(),
        mimeType: "audio/webm",
        languageHint: "en-IN",
      }),
    ).rejects.toBeInstanceOf(ProviderInputError);
  });

  it("returns an identical, valid WAV for identical input", async () => {
    const first = await providers.textToSpeech.synthesize({ text: "வணக்கம்", language: "ta-IN" });
    const second = await providers.textToSpeech.synthesize({ text: "வணக்கம்", language: "ta-IN" });
    expect(first.mimeType).toBe("audio/wav");
    expect(ascii(first.audio.subarray(0, 4))).toBe("RIFF");
    expect(ascii(first.audio.subarray(8, 12))).toBe("WAVE");
    expect(first.audio).toEqual(second.audio);
    expect(first.source).toBe("mock");
  });

  it("rejects empty or over-long text", async () => {
    await expect(
      providers.textToSpeech.synthesize({ text: "   ", language: "en-IN" }),
    ).rejects.toBeInstanceOf(ProviderInputError);
    await expect(
      providers.textToSpeech.synthesize({ text: "a".repeat(TTS_MAX_CHARACTERS + 1), language: "en-IN" }),
    ).rejects.toBeInstanceOf(ProviderInputError);
  });

  it("never touches the network", async () => {
    await providers.speechToText.transcribe({ audio: SAMPLE_AUDIO, mimeType: "audio/webm", languageHint: "hi-IN" });
    await providers.textToSpeech.synthesize({ text: "नमस्ते", language: "hi-IN" });
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});

describe("mock reasoning model", () => {
  it("returns scripted output that matches the schema", async () => {
    const model = new MockReasoningModel(() => ({ status: "PARTIAL", evidenceId: "F1" }));
    const result = await model.generateStructured(verdictRequest);
    expect(result.data).toEqual({ status: "PARTIAL", evidenceId: "F1" });
    expect(result.source).toBe("mock");
  });

  it("rejects scripted output that does not match the schema", async () => {
    const model = new MockReasoningModel(() => ({ status: "PROBABLY_FINE", evidenceId: 7 }));
    await expect(model.generateStructured(verdictRequest)).rejects.toBeInstanceOf(StructuredOutputError);
  });

  it("refuses to invent output when no script is provided", async () => {
    const model = new MockReasoningModel();
    const failure = model.generateStructured(verdictRequest);
    await expect(failure).rejects.toBeInstanceOf(NammaVazhiError);
    await expect(failure).rejects.toMatchObject({ code: "MOCK_SCRIPT_MISSING" });
  });
});

describe("live mode (no real providers in Phase 1a)", () => {
  const sttRequest = { audio: SAMPLE_AUDIO, mimeType: "audio/webm", languageHint: "ta-IN" } as const;
  const ttsRequest = { text: "வணக்கம்", language: "ta-IN" } as const;

  it("starts without credentials; only provider operations reject", async () => {
    const providers = createProviders(loadRuntimeConfig({ [ENV_VARS.providerMode]: "live" }));
    expect(providers.mode).toBe("live");
    await expect(providers.speechToText.transcribe(sttRequest)).rejects.toBeInstanceOf(MissingCredentialError);
    await expect(providers.textToSpeech.synthesize(ttsRequest)).rejects.toBeInstanceOf(MissingCredentialError);
    await expect(providers.reasoning.generateStructured(verdictRequest)).rejects.toBeInstanceOf(ConfigError);
  });

  // Round 2: live speech now calls Sarvam (fetch is blocked in unit tests, so nothing is sent).
  it("with credentials, live speech goes to Sarvam only; live Anthropic reasoning still refuses", async () => {
    const providers = createProviders(
      loadRuntimeConfig({
        [ENV_VARS.providerMode]: "live",
        [ENV_VARS.sarvamApiKey]: "test-only-fake-sarvam",
        [ENV_VARS.reasoningProvider]: "anthropic",
        [ENV_VARS.reasoningModel]: "benchmark-pending",
        [ENV_VARS.anthropicApiKey]: "test-only-fake-claude",
      }),
    );
    await expect(providers.speechToText.transcribe(sttRequest)).rejects.toBeInstanceOf(ProviderRequestError);
    await expect(providers.textToSpeech.synthesize(ttsRequest)).rejects.toBeInstanceOf(ProviderRequestError);
    await expect(providers.reasoning.generateStructured(verdictRequest)).rejects.toBeInstanceOf(
      LiveProviderUnavailableError,
    );
    const urls = vi.mocked(globalThis.fetch).mock.calls.map((call) => String(call[0]));
    expect(urls).toEqual(["https://api.sarvam.ai/speech-to-text", "https://api.sarvam.ai/text-to-speech"]);
  });
});
