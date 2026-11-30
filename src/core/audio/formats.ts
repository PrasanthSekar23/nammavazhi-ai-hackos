/**
 * Audio formats and upload limits shared by the browser recorder and the speech API, so
 * both sides agree on what a valid recording is.
 */

/** Container formats the speech API accepts, by base MIME type (parameters removed). */
export const ACCEPTED_AUDIO_TYPES = ["audio/webm", "audio/ogg", "audio/mp4", "audio/wav"] as const;
export type AcceptedAudioType = (typeof ACCEPTED_AUDIO_TYPES)[number];

/**
 * Recording formats in order of preference. Chrome, Edge and Firefox record Opus in WebM
 * or Ogg; Safari records AAC in MP4. The first one the browser supports is used.
 */
export const RECORDING_FORMAT_PREFERENCE = [
  "audio/webm;codecs=opus",
  "audio/ogg;codecs=opus",
  "audio/mp4;codecs=mp4a.40.2",
  "audio/mp4",
  "audio/webm",
] as const;

/** Opus at 48 kbit/s is clear for speech and keeps 25 seconds well under the size limit. */
export const RECORDING_BITS_PER_SECOND = 48_000;

export const AUDIO_LIMITS = {
  /** Largest accepted recording. 25 s of 256 kbit/s AAC is about 0.8 MB; Opus is far smaller. */
  maxBytes: 2_000_000,
  /** Extra allowance for the multipart form around the file. */
  formOverheadBytes: 64_000,
  /** Recordings shorter than this cannot contain a useful answer. */
  minDurationMs: 300,
  /** The recording limit plus a little tolerance for timer jitter. */
  maxDurationMs: 26_000,
} as const;

/** "audio/webm;codecs=opus" → "audio/webm". Lower-cased, parameters removed, x-wav → wav. */
export function baseMimeType(mimeType: string): string {
  const base = (mimeType.split(";")[0] ?? "").trim().toLowerCase();
  return base === "audio/x-wav" || base === "audio/wave" ? "audio/wav" : base;
}

export function isAcceptedAudioType(mimeType: string): mimeType is AcceptedAudioType {
  return (ACCEPTED_AUDIO_TYPES as readonly string[]).includes(baseMimeType(mimeType));
}

/** Picks the first recording format the browser supports, or null if none is supported. */
export function pickRecordingFormat(isTypeSupported: (mimeType: string) => boolean): string | null {
  for (const candidate of RECORDING_FORMAT_PREFERENCE) {
    try {
      if (isTypeSupported(candidate)) return candidate;
    } catch {
      // Some browsers throw for unknown types instead of returning false.
    }
  }
  return null;
}

const ascii = (bytes: Uint8Array, start: number, length: number): string =>
  String.fromCharCode(...bytes.subarray(start, start + length));

/** ISO-BMFF brands that are images or raw camera files, never recordings. */
const IMAGE_BRANDS = new Set(["heic", "heix", "heim", "heis", "hevc", "hevx", "mif1", "msf1", "avif", "avis", "crx "]);

/**
 * Identifies the container from its first bytes ("magic numbers"), so a file cannot claim
 * to be audio just by its declared type. This checks the container (WebM, Ogg with an Opus
 * or Vorbis stream, MP4 that is not an image, PCM WAV), not every track inside it.
 */
export function sniffAudioType(bytes: Uint8Array): AcceptedAudioType | null {
  if (bytes.length < 12) return null;
  const head = ascii(bytes, 0, Math.min(bytes.length, 128));
  // WebM: EBML header 1A 45 DF A3 with DocType "webm" (plain Matroska files are refused).
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    return head.includes("webm") ? "audio/webm" : null;
  }
  // Ogg: the first page must carry an Opus or Vorbis audio stream (not, e.g., Theora video).
  if (head.startsWith("OggS")) return head.includes("OpusHead") || head.includes("vorbis") ? "audio/ogg" : null;
  if (head.startsWith("RIFF") && ascii(bytes, 8, 4) === "WAVE") return "audio/wav";
  // ISO base media (MP4 / M4A): a box of type "ftyp" at offset 4, with a non-image brand.
  if (ascii(bytes, 4, 4) === "ftyp") return IMAGE_BRANDS.has(ascii(bytes, 8, 4)) ? null : "audio/mp4";
  return null;
}
