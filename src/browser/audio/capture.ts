import { pickRecordingFormat, RECORDING_BITS_PER_SECOND } from "@/core/audio/formats";
import { rms } from "@/core/audio/level";
import { classifyCaptureError, type VoiceError } from "@/core/voice/states";
import {
  CaptureError,
  type CaptureAdapter,
  type CaptureCallbacks,
  type CaptureSession,
} from "@/browser/voice/controller";

/*
 * Browser microphone capture: getUserMedia + MediaRecorder + an AnalyserNode level meter.
 * Nothing here runs until `start()` is called from a user action. Every path that ends a
 * recording (stop, cancel, failure) stops all microphone tracks, so the browser's
 * recording indicator goes off.
 */

const LEVEL_INTERVAL_MS = 50;
const STOP_TIMEOUT_MS = 3_000;

function supportedFormat(): string | null {
  if (typeof MediaRecorder === "undefined") return null;
  return pickRecordingFormat((mimeType) => MediaRecorder.isTypeSupported(mimeType));
}

interface LevelMeter {
  measuring(): boolean;
  stop(): void;
}

/** Reads the microphone level every 50 ms. Never connects to the speakers. */
function startLevelMeter(stream: MediaStream, onLevel: CaptureCallbacks["onLevel"]): LevelMeter {
  const AudioContextClass =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) return { measuring: () => false, stop: () => undefined };
  let context: AudioContext | null = null;
  let source: MediaStreamAudioSourceNode;
  let analyser: AnalyserNode;
  try {
    context = new AudioContextClass();
    // Some browsers throw here (e.g. Firefox when the microphone and the context use different
    // sample rates, common with Bluetooth headsets). Recording still works without a meter.
    source = context.createMediaStreamSource(stream);
    analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    source.connect(analyser);
  } catch {
    void context?.close().catch(() => undefined);
    return { measuring: () => false, stop: () => undefined };
  }
  const running = context;
  void running.resume().catch(() => undefined);
  const buffer = new Float32Array(analyser.fftSize);
  let last = performance.now();
  const timer = window.setInterval(() => {
    const now = performance.now();
    analyser.getFloatTimeDomainData(buffer);
    onLevel(rms(buffer), now - last);
    last = now;
  }, LEVEL_INTERVAL_MS);
  return {
    measuring: () => running.state === "running",
    stop: () => {
      window.clearInterval(timer);
      source.disconnect();
      void running.close().catch(() => undefined);
    },
  };
}

class BrowserCaptureSession implements CaptureSession {
  readonly #stream: MediaStream;
  readonly #recorder: MediaRecorder;
  readonly #requestedType: string;
  readonly #callbacks: CaptureCallbacks;
  #meter: LevelMeter | null = null;
  #chunks: Blob[] = [];
  #finished = false;
  #released = false;

  constructor(stream: MediaStream, mimeType: string, callbacks: CaptureCallbacks) {
    this.#stream = stream;
    this.#requestedType = mimeType;
    this.#callbacks = callbacks;
    try {
      this.#recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: RECORDING_BITS_PER_SECOND });
    } catch {
      this.#release();
      throw new CaptureError("unsupported");
    }
    this.#recorder.ondataavailable = (event) => {
      if (event.data.size > 0) this.#chunks.push(event.data);
    };
    this.#recorder.onerror = () => this.#fail("captureFailed");
    for (const track of stream.getAudioTracks()) {
      // Fires when the device disappears (unplugged, or revoked by the system), not on our own stop().
      track.onended = () => this.#fail("noMic");
    }
    // The meter never throws (it degrades to "not measuring"), and the recorder starts last:
    // if starting fails, nothing is left running and the microphone is released.
    this.#meter = startLevelMeter(stream, callbacks.onLevel);
    try {
      this.#recorder.start(250); // deliver data every 250 ms, so nothing is lost on stop
    } catch {
      this.#release();
      throw new CaptureError("captureFailed");
    }
  }

  get mimeType(): string {
    return this.#recorder.mimeType || this.#requestedType;
  }

  readonly levelAvailable = (): boolean => this.#meter?.measuring() ?? false;

  stop(): Promise<Blob> {
    if (this.#finished) return Promise.reject(new CaptureError("captureFailed"));
    this.#finished = true;
    return new Promise<Blob>((resolve, reject) => {
      const done = () => {
        window.clearTimeout(timeout);
        this.#release();
        resolve(new Blob(this.#chunks, { type: this.mimeType }));
      };
      const timeout = window.setTimeout(() => {
        this.#release();
        reject(new CaptureError("captureFailed"));
      }, STOP_TIMEOUT_MS);
      this.#recorder.onstop = done;
      this.#recorder.onerror = () => {
        window.clearTimeout(timeout);
        this.#release();
        reject(new CaptureError("captureFailed"));
      };
      try {
        if (this.#recorder.state === "inactive") done();
        else this.#recorder.stop();
      } catch {
        window.clearTimeout(timeout);
        this.#release();
        reject(new CaptureError("captureFailed"));
      }
    });
  }

  cancel(): void {
    this.#finished = true;
    this.#recorder.ondataavailable = null;
    this.#recorder.onstop = null;
    try {
      if (this.#recorder.state !== "inactive") this.#recorder.stop();
    } catch {
      // Already stopped.
    }
    this.#chunks = [];
    this.#release();
  }

  #fail(error: VoiceError): void {
    if (this.#finished) return;
    this.#finished = true;
    this.#chunks = [];
    this.#release();
    this.#callbacks.onFailure(error);
  }

  #release(): void {
    if (this.#released) return;
    this.#released = true;
    this.#meter?.stop();
    for (const track of this.#stream.getTracks()) {
      track.onended = null;
      track.stop();
    }
  }
}

export class BrowserCapture implements CaptureAdapter {
  check(): VoiceError | null {
    if (typeof window === "undefined" || !window.isSecureContext) return "unsupported";
    if (!navigator.mediaDevices?.getUserMedia) return "unsupported";
    return supportedFormat() ? null : "unsupported";
  }

  async start(callbacks: CaptureCallbacks): Promise<CaptureSession> {
    const mimeType = supportedFormat();
    if (!mimeType) throw new CaptureError("unsupported");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
        video: false,
      });
    } catch (error) {
      throw new CaptureError(classifyCaptureError((error as { name?: string } | null)?.name));
    }
    if (stream.getAudioTracks().length === 0) {
      for (const track of stream.getTracks()) track.stop();
      throw new CaptureError("noMic");
    }
    try {
      return new BrowserCaptureSession(stream, mimeType, callbacks);
    } catch (error) {
      // Whatever went wrong while setting up, never leave the microphone on.
      for (const track of stream.getTracks()) track.stop();
      throw error instanceof CaptureError ? error : new CaptureError("captureFailed");
    }
  }
}
