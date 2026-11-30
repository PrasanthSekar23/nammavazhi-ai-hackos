import "server-only";
import { AUDIO_LIMITS, baseMimeType, isAcceptedAudioType, sniffAudioType } from "@/core/audio/formats";
import { bytesToBase64, parseWavHeader } from "@/core/audio/wav";
import { NammaVazhiError } from "@/core/errors";
import {
  apiErrorSchema,
  sttFieldsSchema,
  sttResponseSchema,
  TTS_MAX_BODY_BYTES,
  TTS_MAX_CHARACTERS,
  ttsRequestSchema,
  ttsResponseSchema,
  type ApiErrorCode,
  localeForSpeechLanguage,
} from "@/core/voice/speech-api";
import { toSpeechText } from "@/core/voice/speech-text";
import { clientKey, liveGuards, SARVAM_RATES } from "@/server/live-budget";
import { getProviders, getRuntimeConfig } from "@/server/runtime";
import { cachedSpeech, rememberSpeech } from "@/server/tts-cache";
import { isReviewedText } from "@/server/speech-allowlist";
import { ACTIVE_PACK } from "@/content";

/*
 * Request handling for POST /api/stt and POST /api/tts. Inputs are checked before any
 * provider is called; outputs are validated against the shared schemas before they are
 * sent. Audio and text are processed in memory only: nothing is stored or logged.
 * In mock mode no network request is made. In live mode (Round 2) every call first passes a
 * quota and reserves its worst-case cost against the owner-approved credit limit.
 */

const NO_STORE = { "Cache-Control": "no-store" } as const;

export function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: NO_STORE });
}

export function fail(status: number, code: ApiErrorCode, message: string): Response {
  return json(apiErrorSchema.parse({ error: { code, message } }), status);
}

/** Maps provider errors to responses without exposing internal details. */
function providerFailure(error: unknown): Response {
  if (error instanceof NammaVazhiError) {
    switch (error.code) {
      case "PROVIDER_INPUT_INVALID":
        return fail(400, "INVALID_REQUEST", "The provider rejected this input.");
      case "CREDENTIAL_MISSING":
      case "CONFIG_INVALID":
      case "LIVE_PROVIDER_UNAVAILABLE":
      case "LIVE_BUDGET_EXHAUSTED":
        return fail(503, "PROVIDER_UNAVAILABLE", "The speech service is not available.");
      case "PROVIDER_REQUEST_FAILED": {
        const kind = (error as NammaVazhiError & { kind?: string }).kind;
        if (kind === "rateLimited") return fail(429, "RATE_LIMITED", "Too many requests. Try again shortly.");
        if (kind === "timeout") return fail(504, "PROVIDER_TIMEOUT", "The speech service took too long.");
        if (kind === "rejected") return fail(400, "INVALID_REQUEST", "The speech service could not use this input.");
        return fail(503, "PROVIDER_UNAVAILABLE", "The speech service is not available.");
      }
      default:
        break;
    }
  }
  return fail(500, "INTERNAL_ERROR", "Something went wrong while processing the request.");
}

/** True when a provider call failed before anything reached the provider (so nothing was billed). */
function isUnsent(error: unknown): boolean {
  return error instanceof NammaVazhiError && (error.code === "CREDENTIAL_MISSING" || error.code === "PROVIDER_INPUT_INVALID");
}

/** Reads Content-Length; null when it is missing or not a number. */
export function contentLength(request: Request): number | null {
  const header = request.headers.get("content-length");
  if (header === null || !/^\d+$/.test(header.trim())) return null;
  return Number(header);
}

/**
 * Only this app's own pages may call the speech API. Browsers send Origin (and
 * Sec-Fetch-Site) on every POST; a request from another site is refused, so no other page
 * can use the endpoints (or, later, spend provider credit). Clients without these headers
 * (tests, curl) are allowed: the endpoints hold nothing secret.
 */
export function fromAnotherSite(request: Request): boolean {
  if (request.headers.get("sec-fetch-site") === "cross-site") return true;
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host !== request.headers.get("host");
  } catch {
    return true;
  }
}

/**
 * Reads the body but never more than `limit` bytes, whatever Content-Length claims (a proxy
 * in front of the app may not enforce it). Null when the body is larger than the limit.
 */
export async function readLimited(request: Request, limit: number): Promise<Uint8Array | null> {
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

/** At most audio + language + purpose + durationMs, with a little room. */
const MAX_FORM_PARTS = 8;

export async function handleSpeechToText(request: Request): Promise<Response> {
  if (fromAnotherSite(request)) return fail(403, "FORBIDDEN_ORIGIN", "Requests from other sites are not accepted.");
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data")) {
    return fail(415, "UNSUPPORTED_CONTENT_TYPE", "Send the recording as multipart/form-data.");
  }
  const length = contentLength(request);
  const bodyLimit = AUDIO_LIMITS.maxBytes + AUDIO_LIMITS.formOverheadBytes;
  if (length === null) return fail(411, "LENGTH_REQUIRED", "A Content-Length header is required.");
  if (length > bodyLimit) {
    return fail(413, "AUDIO_TOO_LARGE", `Recordings must be at most ${AUDIO_LIMITS.maxBytes} bytes.`);
  }

  let form: FormData;
  try {
    const body = await readLimited(request, bodyLimit);
    if (!body) return fail(413, "AUDIO_TOO_LARGE", `Recordings must be at most ${AUDIO_LIMITS.maxBytes} bytes.`);
    form = await new Response(body as BodyInit, { headers: { "content-type": contentType } }).formData();
  } catch {
    return fail(400, "INVALID_REQUEST", "The form data could not be read.");
  }
  if ([...form.keys()].length > MAX_FORM_PARTS) {
    return fail(400, "INVALID_REQUEST", "The form has unexpected fields.");
  }

  const fields = sttFieldsSchema.safeParse({
    language: form.get("language"),
    purpose: form.get("purpose"),
    durationMs: form.get("durationMs"),
    turn: form.get("turn") ?? undefined,
  });
  if (!fields.success) {
    const durationIssue = fields.error.issues.some((issue) => issue.path[0] === "durationMs" && issue.code === "too_big");
    return durationIssue
      ? fail(400, "AUDIO_TOO_LONG", `Recordings must be at most ${AUDIO_LIMITS.maxDurationMs} ms long.`)
      : fail(400, "INVALID_REQUEST", "language, purpose and durationMs are required and must be valid.");
  }

  const audio = form.get("audio");
  if (!(audio instanceof Blob)) return fail(400, "AUDIO_MISSING", "Attach the recording as the audio field.");
  if (audio.size === 0) return fail(400, "AUDIO_EMPTY", "The recording is empty.");
  if (audio.size > AUDIO_LIMITS.maxBytes) {
    return fail(413, "AUDIO_TOO_LARGE", `Recordings must be at most ${AUDIO_LIMITS.maxBytes} bytes.`);
  }

  const declared = baseMimeType(audio.type);
  if (!isAcceptedAudioType(declared)) {
    return fail(415, "UNSUPPORTED_AUDIO_FORMAT", "Use WebM, Ogg, MP4 or WAV audio.");
  }
  const bytes = new Uint8Array(await audio.arrayBuffer());
  // The bytes must really be the declared container, not just labelled as one.
  if (sniffAudioType(bytes) !== declared) {
    return fail(415, "UNSUPPORTED_AUDIO_FORMAT", "The audio content does not match its declared format.");
  }
  if (declared === "audio/wav") {
    const wav = parseWavHeader(bytes);
    if (!wav) return fail(415, "UNSUPPORTED_AUDIO_FORMAT", "Only 16-bit PCM WAV audio is accepted.");
    if (wav.durationMs > AUDIO_LIMITS.maxDurationMs) {
      return fail(400, "AUDIO_TOO_LONG", `Recordings must be at most ${AUDIO_LIMITS.maxDurationMs} ms long.`);
    }
  }

  try {
    const providers = getProviders();
    // LIVE: quota per client, then reserve the estimated cost before anything is sent.
    let reserved = 0;
    if (providers.speechToText.source === "live") {
      const guards = liveGuards(getRuntimeConfig().liveCreditLimit);
      if (!guards.stt.take(clientKey(request))) return fail(429, "RATE_LIMITED", "Too many recordings. Wait a few minutes.");
      // The client's durationMs cannot be trusted for compressed audio, so reserve the
      // longest recording the API accepts (the provider bills what it actually receives).
      reserved = (AUDIO_LIMITS.maxDurationMs / 1000) * SARVAM_RATES.sttPerSecond;
      if (!guards.budget.reserve(reserved)) return fail(503, "PROVIDER_UNAVAILABLE", "The live credit limit has been reached.");
    }
    let result;
    try {
      result = await providers.speechToText.transcribe({
        audio: bytes,
        mimeType: declared,
        languageHint: fields.data.language,
        purpose: fields.data.purpose,
        turn: fields.data.turn,
      });
    } catch (error) {
      // Rejected before anything was sent (no key, unusable input): give the reservation back.
      // Network failures keep it, because the provider may already have billed the call.
      if (reserved > 0 && isUnsent(error)) liveGuards(getRuntimeConfig().liveCreditLimit).budget.release(reserved);
      throw error;
    }
    const simulated = result.source === "mock";
    const body = sttResponseSchema.parse({
      transcript: result.transcript,
      language: result.detectedLanguage ?? fields.data.language,
      source: result.source,
      providerId: result.providerId,
      simulated,
      notice: simulated
        ? "Simulated transcript: the recording was received and checked, but no speech recognition was performed."
        : null,
      audio: { bytes: bytes.byteLength, mimeType: declared, durationMs: fields.data.durationMs },
    });
    return json(body);
  } catch (error) {
    return providerFailure(error);
  }
}

export async function handleTextToSpeech(request: Request): Promise<Response> {
  const started = performance.now();
  if (fromAnotherSite(request)) return fail(403, "FORBIDDEN_ORIGIN", "Requests from other sites are not accepted.");
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("application/json")) {
    return fail(415, "UNSUPPORTED_CONTENT_TYPE", "Send the text as application/json.");
  }
  const length = contentLength(request);
  if (length === null) return fail(411, "LENGTH_REQUIRED", "A Content-Length header is required.");
  if (length > TTS_MAX_BODY_BYTES) return fail(413, "BODY_TOO_LARGE", `The request must be at most ${TTS_MAX_BODY_BYTES} bytes.`);

  let payload: unknown;
  try {
    const body = await readLimited(request, TTS_MAX_BODY_BYTES);
    if (!body) return fail(413, "BODY_TOO_LARGE", `The request must be at most ${TTS_MAX_BODY_BYTES} bytes.`);
    payload = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body));
  } catch {
    return fail(400, "INVALID_REQUEST", "The body must be valid JSON.");
  }

  const parsed = ttsRequestSchema.safeParse(payload);
  if (!parsed.success) {
    const tooLong = parsed.error.issues.some((issue) => issue.path[0] === "text" && issue.code === "too_big");
    return tooLong
      ? fail(413, "TEXT_TOO_LONG", `Text must be at most ${TTS_MAX_CHARACTERS} characters.`)
      : fail(400, "INVALID_REQUEST", "text and language are required and must be valid.");
  }

  try {
    const providers = getProviders();
    const live = providers.textToSpeech.source === "live";
    if (live && !isReviewedText(ACTIVE_PACK, parsed.data.text)) {
      return fail(400, "INVALID_REQUEST", "In live mode only reviewed app text can be spoken.");
    }
    // LIVE: the same text is synthesised once and then served from the local cache (free replays).
    let result = live ? cachedSpeech(parsed.data.text, parsed.data.language) : null;
    // Server-Timing (no content, only durations) lets the browser and tests see where time goes.
    const timing = [result ? "cache;desc=hit" : ""];
    if (!result) {
      // What is spoken: amounts in words of the language (see core/voice/speech-text.ts).
      const spoken = { ...parsed.data, text: toSpeechText(parsed.data.text, localeForSpeechLanguage(parsed.data.language)) };
      let reserved = 0;
      if (live) {
        const guards = liveGuards(getRuntimeConfig().liveCreditLimit);
        if (!guards.tts.take(clientKey(request))) return fail(429, "RATE_LIMITED", "Too many requests. Wait a few minutes.");
        reserved = spoken.text.length * SARVAM_RATES.ttsPerCharacter;
        if (!guards.budget.reserve(reserved)) return fail(503, "PROVIDER_UNAVAILABLE", "The live credit limit has been reached.");
      }
      try {
        const providerStarted = performance.now();
        result = await providers.textToSpeech.synthesize(spoken);
        timing.push(`provider;dur=${Math.round(performance.now() - providerStarted)}`);
      } catch (error) {
        if (reserved > 0 && isUnsent(error)) liveGuards(getRuntimeConfig().liveCreditLimit).budget.release(reserved);
        throw error;
      }
      if (live) rememberSpeech(parsed.data.text, parsed.data.language, result);
    }
    const wav = parseWavHeader(result.audio);
    if (result.mimeType !== "audio/wav" || !wav) {
      return fail(500, "INTERNAL_ERROR", "The provider returned audio in an unexpected format.");
    }
    const demonstration = result.kind === "demonstrationTone";
    const body = ttsResponseSchema.parse({
      source: result.source,
      providerId: result.providerId,
      kind: result.kind,
      mimeType: "audio/wav",
      durationMs: wav.durationMs,
      audioBase64: bytesToBase64(result.audio),
      notice: demonstration
        ? "Demonstration sound, not speech: real text-to-speech is not connected in this phase."
        : null,
    });
    const response = json(body);
    timing.push(`total;dur=${Math.round(performance.now() - started)}`);
    response.headers.set("Server-Timing", timing.filter(Boolean).join(", "));
    return response;
  } catch (error) {
    return providerFailure(error);
  }
}
