import type { PcmAudio } from "./wav";

/*
 * Deterministic, locally generated sounds. None of them is speech:
 * - demonstrationChime: what the mock text-to-speech returns, clearly labelled as a demo sound;
 * - syntheticSpeechLikeTone and syntheticRoomSilence: SYNTHETIC test fixtures fed to Chrome's
 *   fake microphone in automated tests. They contain no human voice.
 */

const TAU = Math.PI * 2;

/** Sa, Ri, Ga, Pa (C major pentatonic from C5): a soft, recognisably non-speech motif. */
const CHIME_NOTES_HZ = [523.25, 587.33, 659.25, 783.99] as const;
const CHIME_NOTE_SECONDS = 0.34;
const CHIME_GAP_SECONDS = 0.06;

/**
 * A short chime whose length grows with the text (one to three phrases), so a longer
 * "spoken" passage visibly plays for longer. It is a demonstration sound, not speech.
 */
export function demonstrationChime(textLength: number, sampleRate = 16_000): PcmAudio {
  const phrases = Math.max(1, Math.min(3, Math.ceil(textLength / 120)));
  const noteSamples = Math.round(CHIME_NOTE_SECONDS * sampleRate);
  const gapSamples = Math.round(CHIME_GAP_SECONDS * sampleRate);
  const notes = phrases * CHIME_NOTES_HZ.length;
  const samples = new Float32Array(notes * (noteSamples + gapSamples) + Math.round(0.2 * sampleRate));
  let cursor = 0;
  for (let phrase = 0; phrase < phrases; phrase += 1) {
    CHIME_NOTES_HZ.forEach((frequency, index) => {
      // Alternate the direction of each phrase so repeats are not identical.
      const pitch = phrase % 2 === 0 ? frequency : (CHIME_NOTES_HZ[CHIME_NOTES_HZ.length - 1 - index] ?? frequency);
      for (let i = 0; i < noteSamples; i += 1) {
        const t = i / sampleRate;
        const attack = Math.min(1, t / 0.012);
        const decay = Math.exp(-t * 7);
        const tone = Math.sin(TAU * pitch * t) + 0.3 * Math.sin(TAU * pitch * 2 * t);
        samples[cursor + i] = 0.22 * attack * decay * tone;
      }
      cursor += noteSamples + gapSamples;
    });
  }
  return { sampleRate, channels: 1, samples };
}

/**
 * SYNTHETIC test fixture: a voiced, amplitude-modulated harmonic tone that rises and falls
 * like syllables (about four per second). Loud enough to pass speech detection; not speech.
 */
export function syntheticSpeechLikeTone(seconds = 4, sampleRate = 16_000): PcmAudio {
  const samples = new Float32Array(Math.round(seconds * sampleRate));
  for (let i = 0; i < samples.length; i += 1) {
    const t = i / sampleRate;
    const f0 = 170 + 25 * Math.sin(TAU * 0.6 * t);
    const voiced = Math.sin(TAU * f0 * t) + 0.5 * Math.sin(TAU * 2 * f0 * t) + 0.25 * Math.sin(TAU * 3 * f0 * t);
    const syllable = Math.max(0, Math.sin(TAU * 4 * t)) ** 0.6;
    samples[i] = 0.3 * syllable * voiced;
  }
  return { sampleRate, channels: 1, samples };
}

/** SYNTHETIC test fixture: a very quiet, deterministic noise floor (like a silent room). */
export function syntheticRoomSilence(seconds = 4, sampleRate = 16_000): PcmAudio {
  const samples = new Float32Array(Math.round(seconds * sampleRate));
  let seed = 0x2545f491;
  for (let i = 0; i < samples.length; i += 1) {
    // xorshift32: reproducible pseudo-random noise
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    samples[i] = ((seed >>> 0) / 0xffffffff - 0.5) * 0.001;
  }
  return { sampleRate, channels: 1, samples };
}
