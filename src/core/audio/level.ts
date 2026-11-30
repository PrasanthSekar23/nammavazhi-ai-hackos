/**
 * Audio level and speech-activity detection (framework-free, unit-tested). The browser
 * feeds RMS values from an analyser; these functions decide what the ring shows and
 * whether any speech was heard.
 */

/** Root mean square of a block of samples in the range -1…1. */
export function rms(samples: ArrayLike<number>): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const value = samples[index] ?? 0;
    sum += value * value;
  }
  return Math.sqrt(sum / samples.length);
}

const FLOOR_DB = -60;
const CEILING_DB = -12;

/** Maps RMS to a 0–1 display level on a decibel scale (-60 dBFS → 0, -12 dBFS → 1). */
export function levelFromRms(value: number): number {
  if (!(value > 0)) return 0;
  const db = 20 * Math.log10(value);
  return Math.max(0, Math.min(1, (db - FLOOR_DB) / (CEILING_DB - FLOOR_DB)));
}

/**
 * Thresholds for deciding whether someone spoke. Provisional: calibrated on synthetic
 * fixtures only, and to be checked with real microphones (see the manual test guide).
 */
export const SPEECH_DETECTION = {
  /** About -42 dBFS. Browser noise suppression keeps a quiet room well below this. */
  rmsThreshold: 0.008,
  /** At least this much sound above the threshold counts as speech. */
  minVoicedMs: 250,
  /** Show "we can't hear you yet" after this long without speech. */
  quietHintAfterMs: 3_000,
  /** Stop and discard a recording that has heard nothing for this long. */
  giveUpAfterMs: 8_000,
} as const;

export interface SpeechActivity {
  readonly voicedMs: number;
  readonly peakRms: number;
  readonly heardSpeech: boolean;
}

export const NO_SPEECH: SpeechActivity = { voicedMs: 0, peakRms: 0, heardSpeech: false };

/** Adds one analyser reading (`rmsValue` measured over the last `elapsedMs`). */
export function trackSpeech(activity: SpeechActivity, rmsValue: number, elapsedMs: number): SpeechActivity {
  const voicedMs = activity.voicedMs + (rmsValue >= SPEECH_DETECTION.rmsThreshold ? Math.max(0, elapsedMs) : 0);
  return {
    voicedMs,
    peakRms: Math.max(activity.peakRms, rmsValue),
    heardSpeech: voicedMs >= SPEECH_DETECTION.minVoicedMs,
  };
}

/** Display levels (0–1) for consecutive windows of a clip, used to animate playback. */
export function levelEnvelope(samples: Float32Array, sampleRate: number, windowMs = 50): Float32Array {
  const size = Math.max(1, Math.round((sampleRate * windowMs) / 1000));
  const levels = new Float32Array(Math.ceil(samples.length / size));
  for (let index = 0; index < levels.length; index += 1) {
    levels[index] = levelFromRms(rms(samples.subarray(index * size, (index + 1) * size)));
  }
  return levels;
}
