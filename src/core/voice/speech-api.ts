import { z } from "zod";
import type { Locale } from "@/core/i18n/locales";
import { AUDIO_LIMITS } from "@/core/audio/formats";

/*
 * Contracts for the speech API (POST /api/stt and POST /api/tts), shared by the server
 * route handlers and the browser client. Both sides validate with these schemas: the
 * server before it answers, the browser before it trusts an answer. A response that
 * passes validation is well-formed, nothing more.
 */

export const SPEECH_LANGUAGES = ["ta-IN", "hi-IN", "en-IN"] as const;
export type SpeechLanguage = (typeof SPEECH_LANGUAGES)[number];

const LOCALE_TO_LANGUAGE: Readonly<Record<Locale, SpeechLanguage>> = { ta: "ta-IN", hi: "hi-IN", en: "en-IN" };
const LANGUAGE_TO_LOCALE: Readonly<Record<SpeechLanguage, Locale>> = { "ta-IN": "ta", "hi-IN": "hi", "en-IN": "en" };

export function speechLanguageFor(locale: Locale): SpeechLanguage {
  return LOCALE_TO_LANGUAGE[locale];
}

export function localeForSpeechLanguage(language: SpeechLanguage): Locale {
  return LANGUAGE_TO_LOCALE[language];
}

/** What the recording is for, so a mock (and later a real prompt) can fit the screen. */
/** question/answer: Voice Lab; intake/teachback: the Round 2 journey (the mock picks a matching demo line). */
export const SPEECH_PURPOSES = ["question", "answer", "intake", "teachback"] as const;
export type SpeechPurpose = (typeof SPEECH_PURPOSES)[number];

export const SPEECH_SOURCES = ["mock", "live"] as const;
export type SpeechSource = (typeof SPEECH_SOURCES)[number];

/** Longest text accepted for text-to-speech (matches the provider's documented limit). */
export const TTS_MAX_CHARACTERS = 2_500;
/** Largest JSON body accepted by /api/tts. Tamil and Devanagari are 3 bytes per character in UTF-8. */
export const TTS_MAX_BODY_BYTES = 16_000;

// ---- POST /api/stt (multipart/form-data: audio, language, purpose, durationMs) ----

export const sttFieldsSchema = z.object({
  language: z.enum(SPEECH_LANGUAGES),
  purpose: z.enum(SPEECH_PURPOSES),
  durationMs: z.coerce.number().int().min(AUDIO_LIMITS.minDurationMs).max(AUDIO_LIMITS.maxDurationMs),
  /** How many answers this step already has (the mock uses it to move the demo along). */
  turn: z.coerce.number().int().min(0).max(20).optional(),
});
export type SttFields = z.infer<typeof sttFieldsSchema>;

export const sttResponseSchema = z
  .object({
    transcript: z.string().trim().min(1).max(TTS_MAX_CHARACTERS),
    language: z.enum(SPEECH_LANGUAGES),
    source: z.enum(SPEECH_SOURCES),
    providerId: z.string().min(1).max(64),
    /** True when no speech recognition happened (mock). The UI must say so. */
    simulated: z.boolean(),
    notice: z.string().max(400).nullable(),
    audio: z.object({
      bytes: z.number().int().positive(),
      mimeType: z.string().min(1).max(64),
      /**
       * As declared by the client (and checked against the WAV header for WAV). Compressed
       * formats are not decoded in the mock; Phase 1c must measure duration on the server
       * before audio is sent to a paid provider.
       */
      durationMs: z.number().int().nonnegative(),
    }),
  })
  .strict()
  .refine((value) => value.simulated === (value.source === "mock"), {
    message: "A mock transcript must be marked as simulated, and only a mock one.",
  });
export type SttResponse = z.infer<typeof sttResponseSchema>;

// ---- POST /api/tts (application/json) ----

export const ttsRequestSchema = z
  .object({
    text: z.string().trim().min(1).max(TTS_MAX_CHARACTERS),
    language: z.enum(SPEECH_LANGUAGES),
  })
  .strict();
export type TtsRequest = z.infer<typeof ttsRequestSchema>;

/** "speech" is real synthesised speech; "demonstrationTone" is the mock's labelled demo sound. */
export const TTS_KINDS = ["speech", "demonstrationTone"] as const;
export type TtsKind = (typeof TTS_KINDS)[number];

export const ttsResponseSchema = z
  .object({
    source: z.enum(SPEECH_SOURCES),
    providerId: z.string().min(1).max(64),
    kind: z.enum(TTS_KINDS),
    mimeType: z.literal("audio/wav"),
    durationMs: z.number().int().positive().max(240_000),
    audioBase64: z
      .string()
      .min(8)
      .max(12_000_000)
      .regex(/^[A-Za-z0-9+/]+={0,2}$/),
    notice: z.string().max(400).nullable(),
  })
  .strict()
  .refine((value) => value.source === "live" || value.kind === "demonstrationTone", {
    message: "A mock provider never returns speech.",
  });
export type TtsResponse = z.infer<typeof ttsResponseSchema>;

// ---- Errors (both routes) ----

export const API_ERROR_CODES = [
  "INVALID_REQUEST",
  "LENGTH_REQUIRED",
  "UNSUPPORTED_CONTENT_TYPE",
  "AUDIO_MISSING",
  "AUDIO_EMPTY",
  "AUDIO_TOO_LARGE",
  "AUDIO_TOO_LONG",
  "UNSUPPORTED_AUDIO_FORMAT",
  "TEXT_TOO_LONG",
  "BODY_TOO_LARGE",
  "PROVIDER_UNAVAILABLE",
  "PROVIDER_TIMEOUT",
  "RATE_LIMITED",
  "FORBIDDEN_ORIGIN",
  "INTERNAL_ERROR",
] as const;
export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

export const apiErrorSchema = z
  .object({
    error: z.object({ code: z.enum(API_ERROR_CODES), message: z.string().max(300) }).strict(),
  })
  .strict();
export type ApiError = z.infer<typeof apiErrorSchema>;
