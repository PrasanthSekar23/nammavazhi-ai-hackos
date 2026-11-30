/**
 * 16-bit PCM WAV encoding and parsing, plus base64 helpers. Framework-free: used by the
 * mock text-to-speech provider, the speech API checks, the browser player and the
 * synthetic test fixtures.
 */

export interface PcmAudio {
  readonly sampleRate: number;
  readonly channels: number;
  /** Interleaved samples in the range -1…1. */
  readonly samples: Float32Array;
}

export interface WavInfo {
  readonly sampleRate: number;
  readonly channels: number;
  readonly bitsPerSample: number;
  readonly dataOffset: number;
  readonly dataBytes: number;
  readonly durationMs: number;
}

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let index = 0; index < text.length; index += 1) view.setUint8(offset + index, text.charCodeAt(index));
}

function readAscii(view: DataView, offset: number, length: number): string {
  let text = "";
  for (let index = 0; index < length; index += 1) text += String.fromCharCode(view.getUint8(offset + index));
  return text;
}

/** Encodes samples as a 16-bit PCM WAV file. */
export function encodeWav({ sampleRate, channels, samples }: PcmAudio): Uint8Array {
  const dataBytes = samples.length * 2;
  const view = new DataView(new ArrayBuffer(44 + dataBytes));
  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true); // PCM header size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * 2, true); // byte rate
  view.setUint16(32, channels * 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeAscii(view, 36, "data");
  view.setUint32(40, dataBytes, true);
  for (let index = 0; index < samples.length; index += 1) {
    const value = Math.max(-1, Math.min(1, samples[index] ?? 0));
    view.setInt16(44 + index * 2, Math.round(value < 0 ? value * 0x8000 : value * 0x7fff), true);
  }
  return new Uint8Array(view.buffer);
}

/**
 * Reads a PCM WAV header (walking the chunks, so extra chunks such as LIST are fine).
 * Returns null if the bytes are not a PCM WAV file this project can use.
 */
export function parseWavHeader(bytes: Uint8Array): WavInfo | null {
  if (bytes.byteLength < 44) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (readAscii(view, 0, 4) !== "RIFF" || readAscii(view, 8, 4) !== "WAVE") return null;
  let offset = 12;
  let format: { channels: number; sampleRate: number; bitsPerSample: number } | null = null;
  while (offset + 8 <= bytes.byteLength) {
    const id = readAscii(view, offset, 4);
    const size = view.getUint32(offset + 4, true);
    const body = offset + 8;
    if (id === "fmt ") {
      if (size < 16 || body + 16 > bytes.byteLength) return null;
      if (view.getUint16(body, true) !== 1) return null; // PCM only
      const channels = view.getUint16(body + 2, true);
      const sampleRate = view.getUint32(body + 4, true);
      const byteRate = view.getUint32(body + 8, true);
      const blockAlign = view.getUint16(body + 12, true);
      const bitsPerSample = view.getUint16(body + 14, true);
      // Plausible speech audio only, with a self-consistent header (a forged sample rate
      // could otherwise make a long file report a tiny duration).
      if (channels < 1 || channels > 2 || sampleRate < 8_000 || sampleRate > 48_000) return null;
      if (blockAlign !== channels * (bitsPerSample / 8) || byteRate !== sampleRate * blockAlign) return null;
      format = { channels, sampleRate, bitsPerSample };
    } else if (id === "data") {
      if (!format || format.channels < 1 || format.sampleRate < 1 || format.bitsPerSample !== 16) return null;
      const dataBytes = Math.min(size, bytes.byteLength - body);
      const frames = dataBytes / (format.channels * 2);
      return { ...format, dataOffset: body, dataBytes, durationMs: Math.round((frames / format.sampleRate) * 1000) };
    }
    offset = body + size + (size % 2); // chunks are word-aligned
  }
  return null;
}

/** Decodes a 16-bit PCM WAV file to samples, or null if it is not one. */
export function decodeWav(bytes: Uint8Array): PcmAudio | null {
  const info = parseWavHeader(bytes);
  if (!info) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset + info.dataOffset, info.dataBytes);
  const samples = new Float32Array(Math.floor(info.dataBytes / 2));
  for (let index = 0; index < samples.length; index += 1) samples[index] = view.getInt16(index * 2, true) / 0x8000;
  return { sampleRate: info.sampleRate, channels: info.channels, samples };
}

/** Base64 without Node's Buffer (works in browsers, Node and React Native). */
export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}
