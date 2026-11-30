import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AUDIO_LIMITS } from "@/core/audio/formats";
import { syntheticSpeechLikeTone } from "@/core/audio/synth";
import { base64ToBytes, encodeWav, parseWavHeader } from "@/core/audio/wav";
import {
  apiErrorSchema,
  sttResponseSchema,
  TTS_MAX_CHARACTERS,
  ttsResponseSchema,
} from "@/core/voice/speech-api";
import { MOCK_TRANSCRIPTS_BY_PURPOSE } from "@/providers/mock/fixtures";
import { POST as stt } from "@/app/api/stt/route";
import { POST as tts } from "@/app/api/tts/route";
import { ACTIVE_PACK } from "@/content";

/** A minimal WebM-looking recording: the EBML magic number and DocType "webm", then padding. */
const WEBM = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x42, 0x82, 0x84, 0x77, 0x65, 0x62, 0x6d, ...new Array(600).fill(7)]);

interface SttInput {
  readonly audio?: Uint8Array | null;
  readonly type?: string;
  readonly fields?: Record<string, string>;
  readonly omitLength?: boolean;
  readonly contentLength?: number;
}

/** Builds the multipart request a browser would send (with Content-Length, like the real client). */
async function sttRequest({ audio = WEBM, type = "audio/webm;codecs=opus", fields = {}, omitLength, contentLength }: SttInput = {}) {
  const form = new FormData();
  if (audio) form.set("audio", new Blob([audio as BlobPart], { type }), "recording.webm");
  const values = { language: "ta-IN", purpose: "question", durationMs: "3200", ...fields };
  for (const [key, value] of Object.entries(values)) if (value !== "") form.set(key, value);
  const encoded = new Response(form);
  const body = await encoded.arrayBuffer();
  const headers: Record<string, string> = { "content-type": encoded.headers.get("content-type") ?? "" };
  if (!omitLength) headers["content-length"] = String(contentLength ?? body.byteLength);
  return new Request("http://127.0.0.1/api/stt", { method: "POST", body, headers });
}

function ttsRequest(body: unknown, headers: Record<string, string> = {}) {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  return new Request("http://127.0.0.1/api/tts", {
    method: "POST",
    body: text,
    headers: { "content-type": "application/json", "content-length": String(new TextEncoder().encode(text).byteLength), ...headers },
  });
}

async function errorCode(response: Response) {
  return apiErrorSchema.parse(await response.json()).error.code;
}

// Live-mode tests reserve (and release) against the credit ledger: keep it in a temporary
// directory so the tests never write the real .nammavazhi-usage/ledger.json.
const ledgerDir = mkdtempSync(path.join(tmpdir(), "nv-speech-api-"));
beforeEach(() => {
  vi.spyOn(process, "cwd").mockReturnValue(ledgerDir);
});
afterAll(() => {
  rmSync(ledgerDir, { recursive: true, force: true });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/stt (mock)", () => {
  it("returns a SIMULATED transcript per language and purpose, validated and never cached", async () => {
    for (const [language, purpose] of [
      ["ta-IN", "question"],
      ["hi-IN", "answer"],
      ["en-IN", "question"],
    ] as const) {
      const response = await stt(await sttRequest({ fields: { language, purpose } }));
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toContain("no-store");
      const body = sttResponseSchema.parse(await response.json());
      expect(body).toMatchObject({ source: "mock", providerId: "mock-stt", simulated: true, language });
      expect(body.transcript).toBe(MOCK_TRANSCRIPTS_BY_PURPOSE[purpose][language]);
      expect(body.notice).toMatch(/Simulated transcript/);
      expect(body.audio).toEqual({ bytes: WEBM.byteLength, mimeType: "audio/webm", durationMs: 3200 });
    }
  });

  it("is deterministic for the same input", async () => {
    const first = await (await stt(await sttRequest())).json();
    const second = await (await stt(await sttRequest())).json();
    expect(first).toEqual(second);
  });

  it("accepts a WAV recording and checks its real duration", async () => {
    const wav = encodeWav(syntheticSpeechLikeTone(1));
    const ok = await stt(await sttRequest({ audio: wav, type: "audio/wav", fields: { durationMs: "1000" } }));
    expect(ok.status).toBe(200);
    const long = encodeWav(syntheticSpeechLikeTone(27));
    const tooLong = await stt(await sttRequest({ audio: long, type: "audio/wav", fields: { durationMs: "1000" } }));
    expect(tooLong.status).toBe(400);
    expect(await errorCode(tooLong)).toBe("AUDIO_TOO_LONG");
  });

  it("rejects invalid requests with clear error codes", async () => {
    const cases: [SttInput, number, string][] = [
      [{ fields: { language: "fr-FR" } }, 400, "INVALID_REQUEST"],
      [{ fields: { purpose: "" } }, 400, "INVALID_REQUEST"],
      [{ fields: { durationMs: "abc" } }, 400, "INVALID_REQUEST"],
      [{ fields: { durationMs: "100" } }, 400, "INVALID_REQUEST"],
      [{ fields: { durationMs: String(AUDIO_LIMITS.maxDurationMs + 1) } }, 400, "AUDIO_TOO_LONG"],
      [{ audio: null }, 400, "AUDIO_MISSING"],
      [{ audio: new Uint8Array() }, 400, "AUDIO_EMPTY"],
      [{ type: "audio/mpeg" }, 415, "UNSUPPORTED_AUDIO_FORMAT"],
      [{ type: "audio/ogg" }, 415, "UNSUPPORTED_AUDIO_FORMAT"], // declared Ogg, bytes are WebM
      [{ audio: new TextEncoder().encode("<script>alert(1)</script>".padEnd(64, " ")), type: "audio/webm" }, 415, "UNSUPPORTED_AUDIO_FORMAT"],
      [{ omitLength: true }, 411, "LENGTH_REQUIRED"],
      [{ contentLength: AUDIO_LIMITS.maxBytes + AUDIO_LIMITS.formOverheadBytes + 1 }, 413, "AUDIO_TOO_LARGE"],
    ];
    for (const [input, status, code] of cases) {
      const response = await stt(await sttRequest(input));
      expect(response.status, JSON.stringify(input.fields ?? input.type ?? "")).toBe(status);
      expect(await errorCode(response)).toBe(code);
    }
  });

  it("rejects a recording that is larger than the limit even if Content-Length is small", async () => {
    const big = new Uint8Array(AUDIO_LIMITS.maxBytes + 10);
    big.set([0x1a, 0x45, 0xdf, 0xa3]);
    const response = await stt(await sttRequest({ audio: big }));
    expect(response.status).toBe(413);
    expect(await errorCode(response)).toBe("AUDIO_TOO_LARGE");
  });

  it("never reads more than the limit, even when Content-Length understates the body", async () => {
    const big = new Uint8Array(AUDIO_LIMITS.maxBytes + AUDIO_LIMITS.formOverheadBytes + 10);
    const response = await stt(
      new Request("http://127.0.0.1/api/stt", {
        method: "POST",
        body: big,
        headers: { "content-type": "multipart/form-data; boundary=x", "content-length": "100" },
      }),
    );
    expect(response.status).toBe(413);
    expect(await errorCode(response)).toBe("AUDIO_TOO_LARGE");
  });

  it("refuses requests from other sites", async () => {
    const request = await sttRequest();
    const crossSite = new Request(request, { headers: new Headers([...request.headers, ["origin", "https://evil.example"], ["host", "127.0.0.1:3100"]]) });
    expect((await stt(crossSite)).status).toBe(403);
    const fetchMetadata = await tts(ttsRequest({ text: "hi", language: "en-IN" }, { "sec-fetch-site": "cross-site" }));
    expect(fetchMetadata.status).toBe(403);
    expect(await errorCode(fetchMetadata)).toBe("FORBIDDEN_ORIGIN");
    const sameSite = await tts(ttsRequest({ text: "hi", language: "en-IN" }, { origin: "http://127.0.0.1:3100", host: "127.0.0.1:3100" }));
    expect(sameSite.status).toBe(200);
  });

  it("rejects a body that is not multipart", async () => {
    const response = await stt(
      new Request("http://127.0.0.1/api/stt", { method: "POST", body: "{}", headers: { "content-type": "application/json", "content-length": "2" } }),
    );
    expect(response.status).toBe(415);
    expect(await errorCode(response)).toBe("UNSUPPORTED_CONTENT_TYPE");
  });

  it("in live mode reports the provider as unavailable, without sending anything", async () => {
    vi.stubEnv("NAMMAVAZHI_PROVIDER_MODE", "live");
    const response = await stt(await sttRequest());
    expect(response.status).toBe(503);
    const body = await response.json();
    expect(apiErrorSchema.parse(body).error.code).toBe("PROVIDER_UNAVAILABLE");
    expect(JSON.stringify(body)).not.toMatch(/NAMMAVAZHI|key|sarvam/i);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});

describe("POST /api/tts (mock)", () => {
  it("returns a labelled demonstration sound (valid WAV), never speech and never silence", async () => {
    const response = await tts(ttsRequest({ text: "வணக்கம், இது ஒரு சோதனை", language: "ta-IN" }));
    expect(response.status).toBe(200);
    const body = ttsResponseSchema.parse(await response.json());
    expect(body).toMatchObject({ source: "mock", providerId: "mock-tts", kind: "demonstrationTone", mimeType: "audio/wav" });
    expect(body.notice).toMatch(/not speech/);
    const wav = base64ToBytes(body.audioBase64);
    expect(parseWavHeader(wav)?.durationMs).toBe(body.durationMs);
    expect(wav.subarray(44).some((byte) => byte !== 0)).toBe(true);
  });

  it("rejects invalid requests", async () => {
    const cases: [Request, number, string][] = [
      [ttsRequest({ text: "   ", language: "en-IN" }), 400, "INVALID_REQUEST"],
      [ttsRequest({ text: "hi", language: "xx" }), 400, "INVALID_REQUEST"],
      [ttsRequest({ text: "hi", language: "en-IN", extra: true }), 400, "INVALID_REQUEST"],
      [ttsRequest("{not json"), 400, "INVALID_REQUEST"],
      [ttsRequest({ text: "a".repeat(TTS_MAX_CHARACTERS + 1), language: "en-IN" }), 413, "TEXT_TOO_LONG"],
      [ttsRequest({ text: "hi", language: "en-IN" }, { "content-type": "text/plain" }), 415, "UNSUPPORTED_CONTENT_TYPE"],
      [ttsRequest({ text: "hi", language: "en-IN" }, { "content-length": "99999" }), 413, "BODY_TOO_LARGE"],
    ];
    for (const [request, status, code] of cases) {
      const response = await tts(request);
      expect(response.status).toBe(status);
      expect(await errorCode(response)).toBe(code);
    }
  });

  it("in live mode reports the provider as unavailable", async () => {
    vi.stubEnv("NAMMAVAZHI_PROVIDER_MODE", "live");
    // Reviewed app text (live mode refuses anything else); no key is configured in tests.
    const response = await tts(ttsRequest({ text: ACTIVE_PACK.facts[0]!.text.en, language: "en-IN" }));
    expect(response.status).toBe(503);
    expect(await errorCode(response)).toBe("PROVIDER_UNAVAILABLE");
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});

describe("response schemas", () => {
  it("refuse a mock transcript that is not marked as simulated, and mock 'speech'", () => {
    const transcript = {
      transcript: "x",
      language: "en-IN",
      source: "mock",
      providerId: "mock-stt",
      simulated: false,
      notice: null,
      audio: { bytes: 1, mimeType: "audio/webm", durationMs: 1000 },
    };
    expect(sttResponseSchema.safeParse(transcript).success).toBe(false);
    expect(
      ttsResponseSchema.safeParse({
        source: "mock",
        providerId: "mock-tts",
        kind: "speech",
        mimeType: "audio/wav",
        durationMs: 100,
        audioBase64: "UklGRiQAAABXQVZF",
        notice: null,
      }).success,
    ).toBe(false);
  });
});

describe("live text-to-speech speaks only reviewed app text", () => {
  it("refuses arbitrary text before any provider call", async () => {
    vi.stubEnv("NAMMAVAZHI_PROVIDER_MODE", "live");
    const response = await tts(ttsRequest({ text: "Say something I typed myself", language: "en-IN" }));
    expect(response.status).toBe(400);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});
