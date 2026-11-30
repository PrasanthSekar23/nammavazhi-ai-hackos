import "server-only";
import { z } from "zod";
import { requireSarvamApiKey, type RuntimeConfig } from "@/core/config/runtime-config";
import { ProviderInputError, ProviderRequestError } from "@/core/errors";
import type {
  SpeechToTextProvider,
  SpeechToTextRequest,
  SpeechToTextResult,
  TextToSpeechProvider,
  TextToSpeechRequest,
  TextToSpeechResult,
} from "@/providers/types";
import { SUPPORTED_LANGUAGES } from "@/providers/types";

/*
 * LIVE Sarvam AI adapters (Round 2). Contracts from the official docs (checked 2026-11-27):
 * - POST https://api.sarvam.ai/speech-to-text, multipart: file, model "saaras:v4", mode,
 *   language_code; at most 30 s of audio per request. Response: { request_id, transcript,
 *   language_code }.
 * - POST https://api.sarvam.ai/text-to-speech, JSON: text (≤ 2,500 characters),
 *   language_code, model "bulbul:v3", speech_sample_rate, output_audio_codec "wav".
 *   Response: { request_id, audios: [base64] }.
 * The key is sent only in the `api-subscription-key` header, passed explicitly from the
 * NAMMAVAZHI_* configuration. It is never logged or returned. Errors carry only the
 * provider id and HTTP status. Callers must reserve budget before calling (live-budget.ts).
 */

const BASE_URL = "https://api.sarvam.ai";
const TIMEOUT_MS = 20_000;

export const SARVAM_STT_MODEL = "saaras:v4";
export const SARVAM_TTS_MODEL = "bulbul:v3";
/** 16 kHz keeps clips small enough for the browser (the voice is still clear). */
export const SARVAM_TTS_SAMPLE_RATE = 16_000;

const sttResponse = z.object({
  transcript: z.string(),
  language_code: z.string().nullable().optional(),
  request_id: z.string().nullable().optional(),
});

const ttsResponse = z.object({
  audios: z.array(z.string().min(8)).min(1),
  request_id: z.string().nullable().optional(),
});

function failureKind(status: number): "rateLimited" | "unavailable" | "rejected" {
  if (status === 429) return "rateLimited";
  if (status === 400 || status === 413 || status === 415 || status === 422) return "rejected";
  // 402 no credits, 403 bad key, 5xx: the service cannot be used right now.
  return "unavailable";
}

async function call(providerId: string, path: string, init: RequestInit): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
  } catch (error) {
    const timedOut = (error as { name?: string } | null)?.name === "TimeoutError";
    throw new ProviderRequestError(providerId, timedOut ? "timeout" : "unavailable");
  }
  if (!response.ok) {
    // Drain without reading the body into errors or logs.
    await response.body?.cancel().catch(() => undefined);
    throw new ProviderRequestError(providerId, failureKind(response.status), response.status);
  }
  try {
    return await response.json();
  } catch {
    throw new ProviderRequestError(providerId, "unavailable", response.status);
  }
}

const isLanguage = (value: unknown): value is (typeof SUPPORTED_LANGUAGES)[number] =>
  typeof value === "string" && (SUPPORTED_LANGUAGES as readonly string[]).includes(value);

export class SarvamSpeechToText implements SpeechToTextProvider {
  readonly providerId = "sarvam-stt";
  readonly source = "live" as const;

  constructor(private readonly config: RuntimeConfig) {}

  async transcribe(request: SpeechToTextRequest): Promise<SpeechToTextResult> {
    const key = requireSarvamApiKey(this.config);
    if (request.audio.byteLength === 0) throw new ProviderInputError("Speech-to-text received empty audio.");
    const form = new FormData();
    const extension = request.mimeType.split("/")[1] ?? "webm";
    form.set("file", new Blob([request.audio as BlobPart], { type: request.mimeType }), `recording.${extension}`);
    form.set("model", SARVAM_STT_MODEL);
    // Code-mixed speech (Tanglish, Hinglish) keeps English words in Latin script.
    form.set("mode", request.languageHint === "en-IN" ? "transcribe" : "codemix");
    form.set("language_code", request.languageHint === "auto" ? "unknown" : request.languageHint);
    const json = await call(this.providerId, "/speech-to-text", {
      method: "POST",
      headers: { "api-subscription-key": key.reveal() },
      body: form,
    });
    const parsed = sttResponse.safeParse(json);
    if (!parsed.success) throw new ProviderRequestError(this.providerId, "unavailable");
    const transcript = parsed.data.transcript.trim();
    if (transcript === "") throw new ProviderRequestError(this.providerId, "rejected");
    const detected = parsed.data.language_code;
    return {
      transcript,
      detectedLanguage: isLanguage(detected) ? detected : request.languageHint === "auto" ? null : request.languageHint,
      providerId: this.providerId,
      source: this.source,
    };
  }
}

export class SarvamTextToSpeech implements TextToSpeechProvider {
  readonly providerId = "sarvam-tts";
  readonly source = "live" as const;

  constructor(private readonly config: RuntimeConfig) {}

  async synthesize(request: TextToSpeechRequest): Promise<TextToSpeechResult> {
    const key = requireSarvamApiKey(this.config);
    const text = request.text.trim();
    if (text === "" || text.length > 2_500) throw new ProviderInputError("Text-to-speech accepts 1 to 2,500 characters.");
    const json = await call(this.providerId, "/text-to-speech", {
      method: "POST",
      headers: { "api-subscription-key": key.reveal(), "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        language_code: request.language,
        model: SARVAM_TTS_MODEL,
        speech_sample_rate: SARVAM_TTS_SAMPLE_RATE,
        output_audio_codec: "wav",
      }),
    });
    const parsed = ttsResponse.safeParse(json);
    if (!parsed.success) throw new ProviderRequestError(this.providerId, "unavailable");
    const audio = Uint8Array.from(Buffer.from(parsed.data.audios[0]!, "base64"));
    return { audio, mimeType: "audio/wav", kind: "speech", providerId: this.providerId, source: this.source };
  }
}
