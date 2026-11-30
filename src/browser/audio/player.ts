import { levelEnvelope } from "@/core/audio/level";
import { base64ToBytes, bytesToBase64, decodeWav, encodeWav } from "@/core/audio/wav";
import type { TtsResponse } from "@/core/voice/speech-api";
import type { PlaybackAdapter, PlaybackCallbacks } from "@/browser/voice/controller";

/*
 * One audio element for the whole session, so two clips can never overlap. Clips come
 * from /api/tts as WAV and play from a blob: URL that is revoked when playback stops.
 * The ring level follows a precomputed loudness envelope of the clip (no extra audio
 * routing, so playback works even when an AudioContext would be suspended).
 */

const ENVELOPE_WINDOW_MS = 50;
/** 50 ms of silence, played muted inside the user's tap to unlock audio (Safari). */
let unlockSource: string | null = null;
function silentUnlockSource(): string {
  unlockSource ??= `data:audio/wav;base64,${bytesToBase64(encodeWav({ sampleRate: 8_000, channels: 1, samples: new Float32Array(400) }))}`;
  return unlockSource;
}

export class BrowserPlayer implements PlaybackAdapter {
  #audio: HTMLAudioElement | null = null;
  #url: string | null = null;
  #frame = 0;
  #token = 0;
  #unlocked = false;

  #element(): HTMLAudioElement {
    if (!this.#audio) {
      this.#audio = new Audio();
      this.#audio.preload = "auto";
      this.#audio.setAttribute("data-nv-player", "");
    }
    return this.#audio;
  }

  /**
   * Safari only allows audio that starts inside a user gesture. Playing a muted, silent
   * sound during the tap unlocks the element for the clip that arrives a moment later.
   */
  prime(): void {
    if (this.#unlocked || typeof window === "undefined") return;
    this.#unlocked = true;
    const audio = this.#element();
    const token = this.#token;
    audio.muted = true;
    audio.src = silentUnlockSource();
    audio
      .play()
      .then(() => {
        if (token === this.#token) audio.pause();
      })
      .catch(() => undefined)
      .finally(() => {
        if (token === this.#token) audio.muted = false;
      });
  }

  async play(clip: TtsResponse, callbacks: PlaybackCallbacks): Promise<"playing" | "blocked" | "superseded"> {
    this.stop();
    const token = this.#token;
    const bytes = base64ToBytes(clip.audioBase64);
    const pcm = decodeWav(bytes);
    const envelope = pcm ? levelEnvelope(pcm.samples, pcm.sampleRate, ENVELOPE_WINDOW_MS) : null;
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: clip.mimeType }));
    this.#url = url;

    const audio = this.#element();
    audio.muted = false;
    audio.onended = () => {
      if (token !== this.#token) return;
      this.#release();
      callbacks.onEnded();
    };
    audio.onerror = () => {
      if (token !== this.#token) return;
      this.#release();
      callbacks.onError();
    };
    audio.src = url;

    try {
      await audio.play();
    } catch (error) {
      if (token !== this.#token) return "superseded";
      this.#release();
      if ((error as { name?: string } | null)?.name === "NotAllowedError") return "blocked";
      throw error;
    }
    if (token !== this.#token) return "superseded";

    const tick = () => {
      if (token !== this.#token) return;
      const index = Math.floor((audio.currentTime * 1000) / ENVELOPE_WINDOW_MS);
      callbacks.onLevel(envelope?.[index] ?? 0);
      this.#frame = window.requestAnimationFrame(tick);
    };
    this.#frame = window.requestAnimationFrame(tick);
    return "playing";
  }

  stop(): void {
    this.#token += 1;
    this.#release();
  }

  dispose(): void {
    this.stop();
    this.#audio = null;
  }

  #release(): void {
    if (typeof window !== "undefined") window.cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    const audio = this.#audio;
    if (audio) {
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
      if (this.#url) {
        audio.removeAttribute("src");
        audio.load();
      }
    }
    if (this.#url) URL.revokeObjectURL(this.#url);
    this.#url = null;
  }
}
