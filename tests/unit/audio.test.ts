import { describe, expect, it } from "vitest";
import {
  AUDIO_LIMITS,
  baseMimeType,
  isAcceptedAudioType,
  pickRecordingFormat,
  sniffAudioType,
} from "@/core/audio/formats";
import { levelEnvelope, levelFromRms, NO_SPEECH, rms, SPEECH_DETECTION, trackSpeech } from "@/core/audio/level";
import { demonstrationChime, syntheticRoomSilence, syntheticSpeechLikeTone } from "@/core/audio/synth";
import { base64ToBytes, bytesToBase64, decodeWav, encodeWav, parseWavHeader } from "@/core/audio/wav";
import { classifyCaptureError } from "@/core/voice/states";

const bytes = (...values: number[]) => new Uint8Array([...values, ...new Array(16).fill(0)]);
const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));

describe("audio formats", () => {
  it("normalises MIME types and accepts only the supported containers", () => {
    expect(baseMimeType("audio/webm;codecs=opus")).toBe("audio/webm");
    expect(baseMimeType(" Audio/X-WAV ")).toBe("audio/wav");
    expect(isAcceptedAudioType("audio/ogg; codecs=opus")).toBe(true);
    expect(isAcceptedAudioType("audio/mpeg")).toBe(false);
    expect(isAcceptedAudioType("text/plain")).toBe(false);
  });

  it("picks the first supported recording format, tolerating browsers that throw", () => {
    expect(pickRecordingFormat((type) => type === "audio/mp4")).toBe("audio/mp4");
    expect(pickRecordingFormat((type) => type.startsWith("audio/webm"))).toBe("audio/webm;codecs=opus");
    expect(
      pickRecordingFormat(() => {
        throw new Error("unknown type");
      }),
    ).toBeNull();
    expect(pickRecordingFormat(() => false)).toBeNull();
  });

  it("recognises containers by their bytes, not their declared type", () => {
    expect(sniffAudioType(bytes(0x1a, 0x45, 0xdf, 0xa3, 0x42, 0x82, 0x84, ...ascii("webm")))).toBe("audio/webm");
    expect(sniffAudioType(bytes(0x1a, 0x45, 0xdf, 0xa3, 0x42, 0x82, 0x88, ...ascii("matroska")))).toBeNull();
    expect(sniffAudioType(bytes(...ascii("OggS"), ...new Array(24).fill(0), ...ascii("OpusHead")))).toBe("audio/ogg");
    expect(sniffAudioType(bytes(...ascii("OggS"), ...new Array(24).fill(0), ...ascii("theora")))).toBeNull();
    expect(sniffAudioType(bytes(0, 0, 0, 0x18, ...ascii("ftypM4A ")))).toBe("audio/mp4");
    expect(sniffAudioType(bytes(0, 0, 0, 0x18, ...ascii("ftypheic")))).toBeNull();
    expect(sniffAudioType(encodeWav(syntheticRoomSilence(0.1)))).toBe("audio/wav");
    expect(sniffAudioType(bytes(...ascii("<html>")))).toBeNull();
    expect(sniffAudioType(new Uint8Array(4))).toBeNull();
  });

  it("limits leave room for 25 seconds of speech", () => {
    expect(AUDIO_LIMITS.maxDurationMs).toBeGreaterThanOrEqual(25_000);
    // 25 s of 256 kbit/s audio (the largest common recorder setting) fits.
    expect(AUDIO_LIMITS.maxBytes).toBeGreaterThan((25 * 256_000) / 8);
  });
});

describe("WAV encoding", () => {
  it("round-trips samples and reports the duration", () => {
    const audio = syntheticSpeechLikeTone(1.5);
    const encoded = encodeWav(audio);
    const header = parseWavHeader(encoded);
    expect(header).toMatchObject({ sampleRate: 16_000, channels: 1, bitsPerSample: 16, durationMs: 1500 });
    const decoded = decodeWav(encoded);
    expect(decoded?.samples.length).toBe(audio.samples.length);
    expect(Math.abs((decoded?.samples[1234] ?? 0) - (audio.samples[1234] ?? 0))).toBeLessThan(1e-3);
  });

  it("rejects files that are not 16-bit PCM WAV, or whose header is implausible", () => {
    expect(parseWavHeader(new Uint8Array(100))).toBeNull();
    const forged = encodeWav(syntheticRoomSilence(0.5)).slice();
    new DataView(forged.buffer).setUint32(24, 4_000_000_000, true); // sample rate: makes 0.5 s look like 0 ms
    expect(parseWavHeader(forged)).toBeNull();
    const inconsistent = encodeWav(syntheticRoomSilence(0.5)).slice();
    new DataView(inconsistent.buffer).setUint32(28, 1, true); // byte rate that disagrees with the format
    expect(parseWavHeader(inconsistent)).toBeNull();
    const encoded = encodeWav(syntheticRoomSilence(0.1));
    const float = encoded.slice();
    new DataView(float.buffer).setUint16(20, 3, true); // IEEE float format
    expect(parseWavHeader(float)).toBeNull();
  });

  it("base64 round-trips binary data without Node's Buffer", () => {
    const data = new Uint8Array(70_000).map((_, index) => (index * 31) % 256);
    expect(base64ToBytes(bytesToBase64(data))).toEqual(data);
  });
});

describe("demonstration sound and synthetic fixtures", () => {
  it("the mock's demo chime is deterministic, never silent, and grows with the text", () => {
    const short = demonstrationChime(20);
    const long = demonstrationChime(400);
    expect(encodeWav(short)).toEqual(encodeWav(demonstrationChime(20)));
    expect(long.samples.length).toBeGreaterThan(short.samples.length);
    expect(rms(short.samples)).toBeGreaterThan(0.02);
  });

  it("the speech-like fixture passes speech detection and the silence fixture does not", () => {
    const window = (audio: Float32Array, index: number) => audio.subarray(index * 800, (index + 1) * 800); // 50 ms
    let tone = NO_SPEECH;
    let quiet = NO_SPEECH;
    const toneAudio = syntheticSpeechLikeTone(2).samples;
    const quietAudio = syntheticRoomSilence(2).samples;
    for (let index = 0; index < 40; index += 1) {
      tone = trackSpeech(tone, rms(window(toneAudio, index)), 50);
      quiet = trackSpeech(quiet, rms(window(quietAudio, index)), 50);
    }
    expect(tone.heardSpeech).toBe(true);
    expect(quiet.heardSpeech).toBe(false);
    expect(quiet.peakRms).toBeLessThan(SPEECH_DETECTION.rmsThreshold);
  });
});

describe("levels", () => {
  it("maps RMS to a 0–1 decibel scale", () => {
    expect(levelFromRms(0)).toBe(0);
    expect(levelFromRms(0.001)).toBe(0); // -60 dBFS
    expect(levelFromRms(1)).toBe(1);
    expect(levelFromRms(0.03)).toBeGreaterThan(0.3);
    expect(levelFromRms(0.03)).toBeLessThan(0.7);
  });

  it("needs a minimum amount of sound before counting it as speech", () => {
    const blip = trackSpeech(NO_SPEECH, 0.5, 100);
    expect(blip.heardSpeech).toBe(false);
    expect(trackSpeech(blip, 0.5, SPEECH_DETECTION.minVoicedMs).heardSpeech).toBe(true);
  });

  it("builds a playback envelope with one level per window", () => {
    const chime = demonstrationChime(10);
    const envelope = levelEnvelope(chime.samples, chime.sampleRate, 50);
    expect(envelope.length).toBe(Math.ceil(chime.samples.length / 800));
    expect(Math.max(...envelope)).toBeGreaterThan(0.5);
  });
});

describe("microphone errors", () => {
  it("maps browser exceptions to errors the user can act on", () => {
    expect(classifyCaptureError("NotAllowedError")).toBe("micDenied");
    expect(classifyCaptureError("SecurityError")).toBe("micDenied");
    expect(classifyCaptureError("NotFoundError")).toBe("noMic");
    expect(classifyCaptureError("OverconstrainedError")).toBe("noMic");
    expect(classifyCaptureError("NotReadableError")).toBe("micBusy");
    expect(classifyCaptureError("NotSupportedError")).toBe("unsupported");
    expect(classifyCaptureError("SomethingNew")).toBe("captureFailed");
    expect(classifyCaptureError(undefined)).toBe("captureFailed");
  });
});
