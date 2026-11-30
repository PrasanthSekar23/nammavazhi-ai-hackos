import type { z } from "zod";
import type { ProviderMode } from "@/core/config/runtime-config";

/** Languages supported by the voice foundation (BCP-47 codes, as used by Sarvam). */
export const SUPPORTED_LANGUAGES = ["ta-IN", "hi-IN", "en-IN"] as const;
export type LanguageCode = (typeof SUPPORTED_LANGUAGES)[number];

/** Every result says where it came from, so the UI and tests can always tell mock from real. */
export type ProviderSource = "mock" | "live";

interface ProviderIdentity {
  readonly providerId: string;
  readonly source: ProviderSource;
}

// ---- Speech-to-text ----

export interface SpeechToTextRequest {
  readonly audio: Uint8Array;
  readonly mimeType: string;
  /** "auto" asks the provider to detect the spoken language. */
  readonly languageHint: LanguageCode | "auto";
  /** What the recording answers. Defaults to "question". */
  readonly purpose?: "question" | "answer" | "intake" | "teachback";
  /** Answers already given in this step (used only by the mock to move a demo along). */
  readonly turn?: number;
}

export interface SpeechToTextResult extends ProviderIdentity {
  readonly transcript: string;
  readonly detectedLanguage: LanguageCode | null;
}

export interface SpeechToTextProvider extends ProviderIdentity {
  transcribe(request: SpeechToTextRequest): Promise<SpeechToTextResult>;
}

// ---- Text-to-speech ----

export interface TextToSpeechRequest {
  readonly text: string;
  readonly language: LanguageCode;
}

export interface TextToSpeechResult extends ProviderIdentity {
  readonly audio: Uint8Array;
  readonly mimeType: string;
  /**
   * "speech" for real synthesised speech. Mock providers return "demonstrationTone": a
   * labelled, locally generated sound that must never be presented as speech.
   */
  readonly kind: "speech" | "demonstrationTone";
}

export interface TextToSpeechProvider extends ProviderIdentity {
  synthesize(request: TextToSpeechRequest): Promise<TextToSpeechResult>;
}

// ---- Reasoning (model-independent) ----

export interface StructuredGenerationRequest<T> {
  /** Stable task name, e.g. "teachback.evaluate". Used for logging and mock scripts. */
  readonly task: string;
  /** Trusted instructions written by us. */
  readonly instructions: string;
  /** Untrusted content (for example, a user's answer). Never mixed into `instructions`. */
  readonly input: string;
  readonly schema: z.ZodType<T>;
}

export interface StructuredGenerationResult<T> extends ProviderIdentity {
  readonly data: T;
  readonly model: string;
}

/**
 * Any model that can return output validated against a schema. Implementations must reject
 * output that fails the schema. A schema-valid result proves only its format, never its
 * factual correctness: callers must still validate evidence and classify conservatively.
 */
export interface ReasoningModel extends ProviderIdentity {
  readonly model: string;
  generateStructured<T>(request: StructuredGenerationRequest<T>): Promise<StructuredGenerationResult<T>>;
}

export interface ProviderSet {
  readonly mode: ProviderMode;
  readonly speechToText: SpeechToTextProvider;
  readonly textToSpeech: TextToSpeechProvider;
  readonly reasoning: ReasoningModel;
}
