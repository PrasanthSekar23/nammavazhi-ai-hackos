import { translator, type Locale } from "@/core/i18n";
import { CRITICAL_DETAIL_KINDS, type CriticalDetailKind } from "@/core/voice/critical-details";
import type { SpeechPurpose } from "@/core/voice/speech-api";
import {
  RECORDING_LIMIT_SECONDS,
  RECORDING_WARNING_SECONDS,
  VOICE_ERRORS,
  VOICE_STATES,
  type VoiceError,
  type VoiceState,
} from "@/core/voice/states";
import type { VoiceLabLabels } from "./VoiceLab";

/** Every string the Voice Lab needs, resolved for one language (serialisable for client components). */
export function voiceLabels(locale: Locale, purpose: SpeechPurpose = "question"): VoiceLabLabels {
  const t = translator(locale);
  const status = Object.fromEntries(VOICE_STATES.map((state) => [state, t(`voice.status.${state}`)])) as Record<
    VoiceState,
    string
  >;
  const errorTitles = Object.fromEntries(VOICE_ERRORS.map((error) => [error, t(`error.${error}.title`)])) as Record<
    VoiceError,
    string
  >;
  const errorBodies = Object.fromEntries(VOICE_ERRORS.map((error) => [error, t(`error.${error}.body`)])) as Record<
    VoiceError,
    string
  >;
  const detailKinds = Object.fromEntries(CRITICAL_DETAIL_KINDS.map((kind) => [kind, t(`detail.${kind}`)])) as Record<
    CriticalDetailKind,
    string
  >;
  return {
    region: t("voice.region"),
    status,
    errorTitles,
    errorBodies,
    timer: t("voice.timer"),
    limit: t("voice.limit", { seconds: RECORDING_LIMIT_SECONDS }),
    micHelp: t("voice.micHelp"),
    recordingEnding: t("voice.status.recordingEnding", { seconds: RECORDING_WARNING_SECONDS }),
    quiet: t("voice.quiet"),
    warmingUp: t("voice.status.warmingUp"),
    processingSimulated: t("voice.status.processingSimulated"),
    reviewSimulated: t("voice.status.reviewSimulated"),
    loadingAudio: t("voice.status.loadingAudio"),
    speakingDemo: t("voice.status.speakingDemo"),
    sendError: t("voice.status.sendError"),
    saved: t("voice.status.saved"),
    cancelled: t("voice.status.cancelled"),
    interrupted: t("voice.status.interrupted"),
    micStart: t("voice.mic.start"),
    micStop: t("voice.mic.stop"),
    micRetry: t("voice.mic.retry"),
    micInterrupt: t("voice.mic.interrupt"),
    micBusy: t("voice.mic.busy"),
    type: t("voice.type"),
    stop: t("voice.stop"),
    cancel: t("voice.cancel"),
    replay: t("voice.replay"),
    composerLabel: t(purpose === "answer" || purpose === "teachback" ? "composer.labelAnswer" : "composer.label"),
    composerPlaceholder: t("composer.placeholder"),
    send: t("composer.send"),
    useVoice: t("composer.useVoice"),
    tooQuietHint: t("voice.hint.tooQuiet"),
    retry: t("error.retry"),
    sendAgain: t("error.sendAgain"),
    recordAgain: t("review.recordAgain"),
    typeInstead: t("error.typeInstead"),
    repeated: t("error.repeated"),
    playbackBlockedTitle: t("playback.blocked.title"),
    playbackBlockedBody: t("playback.blocked.body"),
    play: t("playback.play"),
    playbackFailedTitle: t("playback.failed.title"),
    playbackFailedBody: t("playback.failed.body"),
    demoCaption: t("playback.demoCaption"),
    review: {
      title: t("review.title"),
      hint: t("review.hint"),
      simulatedTitle: t("review.simulatedTitle"),
      simulatedHint: t("review.simulatedHint"),
      fieldLabel: t("review.field"),
      edit: t("review.edit"),
      confirm: t("review.confirm"),
      recordAgain: t("review.recordAgain"),
      cancel: t("review.cancel"),
      simulatedBadge: t("review.simulatedBadge"),
      detailsTitle: t("review.details.title"),
      detailsHint: t("review.details.hint"),
      detailsConfirm: t("review.details.confirm"),
      detailsRequired: t("review.details.required"),
      detailKinds,
      empty: t("review.empty"),
      limitReached: t("review.limitReached", { seconds: RECORDING_LIMIT_SECONDS }),
    },
    answers: {
      title: t("answers.title"),
      spoken: t("answers.spoken"),
      corrected: t("answers.corrected"),
      typed: t("answers.typed"),
    },
    clear: {
      label: t("summary.clear"),
      cleared: t("summary.cleared"),
      nothing: t("summary.nothingToClear"),
    },
  };
}
