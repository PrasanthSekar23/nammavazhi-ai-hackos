import type { z } from "zod";
import { baseMimeType } from "@/core/audio/formats";
import { sttResponseSchema, ttsResponseSchema, type SttResponse, type TtsResponse } from "@/core/voice/speech-api";
import type { VoiceError } from "@/core/voice/states";
import {
  SpeechServiceError,
  type SpeechService,
  type SynthesizeRequest,
  type TranscribeRequest,
} from "@/browser/voice/controller";

/*
 * Client for this app's own speech API (/api/stt, /api/tts). Same-origin only; it never
 * calls a provider directly. Every response is validated against the shared schema
 * before it is used: anything malformed becomes "invalidResponse".
 */

export const SPEECH_REQUEST_TIMEOUT_MS = 15_000;

/** HTTP status → the error the user sees. */
export function errorForStatus(status: number): VoiceError {
  if (status === 429) return "rateLimited";
  if (status === 408 || status === 504) return "timeout";
  if (status === 400 || status === 411 || status === 413 || status === 415 || status === 422) return "uploadFailed";
  if (status >= 500) return "providerUnavailable";
  return "invalidResponse";
}

const EXTENSIONS: Readonly<Record<string, string>> = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "audio/wav": "wav",
};

/** Combines the caller's signal with a timeout, and remembers which one fired. */
function withTimeout(signal: AbortSignal, ms: number) {
  const controller = new AbortController();
  let timedOut = false;
  const onAbort = () => controller.abort(signal.reason);
  if (signal.aborted) controller.abort(signal.reason);
  else signal.addEventListener("abort", onAbort, { once: true });
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new DOMException("The request timed out.", "TimeoutError"));
  }, ms);
  return {
    signal: controller.signal,
    timedOut: () => timedOut,
    dispose: () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
    },
  };
}

async function send<T>(
  url: string,
  init: RequestInit,
  schema: z.ZodType<T>,
  signal: AbortSignal,
  timeoutMs: number,
): Promise<T> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) throw new SpeechServiceError("offline");
  const timeout = withTimeout(signal, timeoutMs);
  try {
    let response: Response;
    try {
      response = await fetch(url, { ...init, signal: timeout.signal, cache: "no-store", credentials: "same-origin" });
    } catch (error) {
      if (signal.aborted) throw error; // cancelled by the caller: not an error to show
      if (timeout.timedOut()) throw new SpeechServiceError("timeout");
      throw new SpeechServiceError("offline");
    }
    if (!response.ok) throw new SpeechServiceError(errorForStatus(response.status), response.status);
    let body: unknown;
    try {
      body = await response.json();
    } catch (error) {
      if (signal.aborted) throw error;
      if (timeout.timedOut()) throw new SpeechServiceError("timeout");
      throw new SpeechServiceError("invalidResponse", response.status);
    }
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new SpeechServiceError("invalidResponse", response.status);
    return parsed.data;
  } finally {
    timeout.dispose();
  }
}

export class HttpSpeechService implements SpeechService {
  constructor(private readonly timeoutMs = SPEECH_REQUEST_TIMEOUT_MS) {}

  transcribe(request: TranscribeRequest): Promise<SttResponse> {
    const form = new FormData();
    const base = baseMimeType(request.mimeType || request.audio.type);
    form.set("audio", request.audio, `recording.${EXTENSIONS[base] ?? "bin"}`);
    form.set("language", request.language);
    form.set("purpose", request.purpose);
    form.set("durationMs", String(Math.round(request.durationMs)));
    if (request.turn !== undefined) form.set("turn", String(request.turn));
    return send("/api/stt", { method: "POST", body: form }, sttResponseSchema, request.signal, this.timeoutMs);
  }

  synthesize(request: SynthesizeRequest): Promise<TtsResponse> {
    return send(
      "/api/tts",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: request.text, language: request.language }),
      },
      ttsResponseSchema,
      request.signal,
      this.timeoutMs,
    );
  }
}
