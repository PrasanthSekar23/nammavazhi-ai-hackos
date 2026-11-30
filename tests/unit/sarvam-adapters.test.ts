import { afterEach, describe, expect, it, vi } from "vitest";
import { syntheticSpeechLikeTone } from "@/core/audio/synth";
import { encodeWav } from "@/core/audio/wav";
import { ENV_VARS, loadRuntimeConfig } from "@/core/config/runtime-config";
import { ProviderRequestError, StructuredOutputError } from "@/core/errors";
import { SarvamSpeechToText, SarvamTextToSpeech } from "@/providers/live/sarvam";
import { SarvamReasoningModel } from "@/providers/live/sarvam-reasoning";
import { LiveBudget, RequestQuota } from "@/server/live-budget";
import { z } from "zod";

/*
 * The live Sarvam adapters with fetch intercepted: no request leaves the machine. These
 * check the exact request shape (from the official docs), that the key travels only in the
 * header, and that errors never contain the key or the provider's response body.
 */

const FAKE_KEY = "test-only-fake-sarvam-key";
const config = loadRuntimeConfig({
  [ENV_VARS.providerMode]: "live",
  [ENV_VARS.sarvamApiKey]: FAKE_KEY,
  [ENV_VARS.reasoningProvider]: "sarvam",
  [ENV_VARS.reasoningModel]: "sarvam-105b",
});

function respond(status: number, body: unknown) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe("Sarvam speech-to-text (saaras:v4)", () => {
  it("sends multipart with model, mode and language, and the key only in the header", async () => {
    const fetchMock = respond(200, { request_id: "r1", transcript: "  வணக்கம்  ", language_code: "ta-IN" });
    const result = await new SarvamSpeechToText(config).transcribe({
      audio: new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3]),
      mimeType: "audio/webm",
      languageHint: "ta-IN",
    });
    expect(result).toMatchObject({ transcript: "வணக்கம்", detectedLanguage: "ta-IN", source: "live", providerId: "sarvam-stt" });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.sarvam.ai/speech-to-text");
    expect((init.headers as Record<string, string>)["api-subscription-key"]).toBe(FAKE_KEY);
    const form = init.body as FormData;
    expect(form.get("model")).toBe("saaras:v4");
    expect(form.get("mode")).toBe("codemix");
    expect(form.get("language_code")).toBe("ta-IN");
    expect(form.get("file")).toBeInstanceOf(Blob);
  });

  it.each([
    [429, "rateLimited"],
    [400, "rejected"],
    [402, "unavailable"],
    [403, "unavailable"],
    [503, "unavailable"],
  ] as const)("maps HTTP %i to %s without echoing the key or body", async (status, kind) => {
    respond(status, { error: { message: `secret detail ${FAKE_KEY}` } });
    const failure = new SarvamSpeechToText(config).transcribe({ audio: new Uint8Array([1]), mimeType: "audio/webm", languageHint: "en-IN" });
    await expect(failure).rejects.toBeInstanceOf(ProviderRequestError);
    await expect(failure).rejects.toMatchObject({ kind });
    const error = (await failure.catch((caught: unknown) => caught)) as Error;
    expect(error.message).not.toContain(FAKE_KEY);
    expect(error.message).not.toContain("secret detail");
  });

  it("treats an empty transcript as unusable audio", async () => {
    respond(200, { transcript: "   " });
    await expect(
      new SarvamSpeechToText(config).transcribe({ audio: new Uint8Array([1]), mimeType: "audio/webm", languageHint: "hi-IN" }),
    ).rejects.toMatchObject({ kind: "rejected" });
  });
});

describe("Sarvam text-to-speech (bulbul:v3)", () => {
  it("requests 16 kHz WAV for the language and returns real speech labelled live", async () => {
    const wav = encodeWav(syntheticSpeechLikeTone(0.2));
    const fetchMock = respond(200, { request_id: "t1", audios: [Buffer.from(wav).toString("base64")] });
    const result = await new SarvamTextToSpeech(config).synthesize({ text: "வணக்கம்", language: "ta-IN" });
    expect(result).toMatchObject({ kind: "speech", source: "live", mimeType: "audio/wav" });
    expect(result.audio).toEqual(wav);
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({
      text: "வணக்கம்",
      language_code: "ta-IN",
      model: "bulbul:v3",
      speech_sample_rate: 16000,
      output_audio_codec: "wav",
    });
  });

  it("rejects a malformed response", async () => {
    respond(200, { audios: [] });
    await expect(new SarvamTextToSpeech(config).synthesize({ text: "hi", language: "en-IN" })).rejects.toBeInstanceOf(ProviderRequestError);
  });
});

describe("Sarvam reasoning (only when configured)", () => {
  const request = { task: "t", instructions: "trusted", input: "untrusted answer", schema: z.object({ claims: z.array(z.string()) }) };

  it("keeps instructions and the learner's answer in separate messages and validates the JSON", async () => {
    const fetchMock = respond(200, { choices: [{ message: { content: '```json\n{"claims":["a"]}\n```' } }] });
    const result = await new SarvamReasoningModel(config).generateStructured(request);
    expect(result.data).toEqual({ claims: ["a"] });
    const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body.model).toBe("sarvam-105b");
    expect(body.messages).toEqual([
      { role: "system", content: "trusted" },
      { role: "user", content: "untrusted answer" },
    ]);
  });

  it("rejects output that does not match the schema", async () => {
    respond(200, { choices: [{ message: { content: '{"claims":[1]}' } }] });
    await expect(new SarvamReasoningModel(config).generateStructured(request)).rejects.toBeInstanceOf(StructuredOutputError);
  });
});

describe("live budget and quotas", () => {
  it("refuses a reservation that would exceed the limit, and never goes negative", () => {
    const budget = new LiveBudget(1, null);
    expect(budget.reserve(0.6)).toBe(true);
    expect(budget.reserve(0.6)).toBe(false);
    expect(budget.status()).toMatchObject({ limitCredits: 1, usedCredits: 0.6, calls: 1 });
    budget.release(5);
    expect(budget.status().usedCredits).toBe(0);
  });

  it("limits requests per client in a sliding window", () => {
    const quota = new RequestQuota(2, 1_000);
    expect(quota.take("a", 0)).toBe(true);
    expect(quota.take("a", 10)).toBe(true);
    expect(quota.take("a", 20)).toBe(false);
    expect(quota.take("b", 20)).toBe(true);
    expect(quota.take("a", 1_500)).toBe(true);
  });
});
