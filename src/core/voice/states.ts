/**
 * Voice interface states and error kinds: display contracts shared by the web app and
 * (later) the mobile app. The state machine that moves between them is in `machine.ts`.
 */
export const VOICE_STATES = [
  "idle",
  "requestingPermission",
  "recording",
  "tooQuiet",
  "processing",
  "review",
  "speaking",
  "error",
] as const;
export type VoiceState = (typeof VOICE_STATES)[number];

export const VOICE_ERRORS = [
  // Capturing audio
  "micDenied",
  "noMic",
  "micBusy",
  "unsupported",
  "captureFailed",
  // Sending audio or text to the speech service
  "uploadFailed",
  "offline",
  "timeout",
  "rateLimited",
  "providerUnavailable",
  "invalidResponse",
] as const;
export type VoiceError = (typeof VOICE_ERRORS)[number];

const CAPTURE_ERRORS: ReadonlySet<VoiceError> = new Set(["micDenied", "noMic", "micBusy", "unsupported", "captureFailed"]);

/** True for errors raised by the microphone or recorder (before anything is sent). */
export function isCaptureError(error: VoiceError): boolean {
  return CAPTURE_ERRORS.has(error);
}

/**
 * The main recovery action for each error. Every error also offers typing instead.
 * - retryMic: ask for the microphone again
 * - sendAgain: resend the recording that is still kept on the device
 * - recordAgain: the recording itself was rejected, so record a new one
 * - typeOnly: voice cannot work in this browser
 */
export type VoiceRecovery = "retryMic" | "sendAgain" | "recordAgain" | "typeOnly";

export const VOICE_ERROR_RECOVERY: Readonly<Record<VoiceError, VoiceRecovery>> = {
  micDenied: "retryMic",
  noMic: "retryMic",
  micBusy: "retryMic",
  unsupported: "typeOnly",
  captureFailed: "retryMic",
  uploadFailed: "recordAgain",
  offline: "sendAgain",
  timeout: "sendAgain",
  rateLimited: "sendAgain",
  providerUnavailable: "sendAgain",
  invalidResponse: "sendAgain",
};

/** Maximum length of one recording, in seconds. Recording stops automatically here. */
export const RECORDING_LIMIT_SECONDS = 25;
/** A one-time warning is announced this many seconds before the limit. */
export const RECORDING_WARNING_SECONDS = 5;

export function isVoiceState(value: unknown): value is VoiceState {
  return typeof value === "string" && (VOICE_STATES as readonly string[]).includes(value);
}

export function isVoiceError(value: unknown): value is VoiceError {
  return typeof value === "string" && (VOICE_ERRORS as readonly string[]).includes(value);
}

/** Formats seconds as m:ss, e.g. 7 → "0:07". */
export function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/**
 * Maps a getUserMedia / MediaRecorder failure (a DOMException name) to a voice error.
 * See https://developer.mozilla.org/docs/Web/API/MediaDevices/getUserMedia#exceptions
 */
export function classifyCaptureError(name: string | undefined): VoiceError {
  switch (name) {
    case "NotAllowedError":
    case "SecurityError":
    case "PermissionDeniedError": // older Chrome
      return "micDenied";
    case "NotFoundError":
    case "OverconstrainedError":
    case "DevicesNotFoundError": // older Chrome
      return "noMic";
    case "NotReadableError":
    case "AbortError":
    case "TrackStartError": // older Chrome
      return "micBusy";
    case "NotSupportedError":
    case "TypeError":
      return "unsupported";
    default:
      return "captureFailed";
  }
}
