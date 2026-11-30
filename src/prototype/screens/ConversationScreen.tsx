import { translator } from "@/core/i18n";
import type { SpeechSource } from "@/core/voice/speech-api";
import { Badge } from "@/ui/primitives/Badge";
import { Button } from "@/ui/primitives/Button";
import { FactList } from "@/ui/journey/Lists";
import { Explanation, Turn } from "@/ui/journey/Turn";
import { AppShell } from "@/ui/shell/AppShell";
import { SAMPLE_EXPLANATION, SAMPLE_HEARD, SAMPLE_LABEL, SAMPLE_PACK, SAMPLE_QUESTION } from "../sample-content";
import { PrototypeTopBar, ribbon, screenHref, sourceMeta, voiceLabels, voicePreview, type PrototypeOptions } from "../shared";
import {
  LabAction,
  LabConfirmedAnswers,
  LabVoiceBar,
  LabVoiceNotice,
  PlaybackCaption,
  VoiceLabProvider,
} from "@/journey/voice/VoiceLab";
import styles from "./Screens.module.css";

/** Screen 2: voice conversation (Explain), connected to the Voice Lab. */
export function ConversationScreen({
  options,
  speechMode,
}: {
  readonly options: PrototypeOptions;
  readonly speechMode: SpeechSource;
}) {
  const { locale } = options;
  const t = translator(locale);
  const facts = SAMPLE_PACK.facts.map((fact, index) => ({
    number: index + 1,
    text: fact.text[locale],
    meta: sourceMeta(locale, fact.sourceId),
  }));
  const explanationText = SAMPLE_EXPLANATION[locale].map((segment) => segment.text).join(" ");

  return (
    <VoiceLabProvider
      // A new language is a new session controller (the microphone of the old one is released).
      key={locale}
      locale={locale}
      purpose="question"
      storeKey="conversation"
      speechMode={speechMode}
      labels={voiceLabels(locale, "question")}
      preview={voicePreview(options)}
      previewTranscript={SAMPLE_HEARD[locale].text}
      frozen={options.frozen}
      autoStart={options.startVoice}
      replayText={explanationText}
    >
      <AppShell
        lang={locale}
        skipLabel={t("nav.skip")}
        ribbon={ribbon(locale)}
        topBar={<PrototypeTopBar screen="conversation" options={options} journeyIndex={0} />}
        aside={<FactList title={t("facts.title")} facts={facts} />}
        asideLabel={t("facts.title")}
        voiceBar={<LabVoiceBar compact={options.compact} />}
      >
        <div className={styles.flow}>
          <header className={styles.pageHeader}>
            <div className={styles.titleRow}>
              <h1 className={styles.title}>{SAMPLE_PACK.topic[locale]}</h1>
              <Badge tone="sample">{SAMPLE_LABEL[locale]}</Badge>
            </div>
          </header>

          <LabVoiceNotice />

          <Turn speaker="you" label={t("turn.you")}>
            {SAMPLE_QUESTION[locale]}
          </Turn>

          <Turn speaker="assistant" label={t("turn.assistant")}>
            <Explanation segments={SAMPLE_EXPLANATION[locale]} refTemplate={t("facts.ref")} />
            <div className={styles.actionsRow}>
              <LabAction action="play" text={explanationText} variant="quiet" icon="play">
                {t("explain.listen")}
              </LabAction>
              <Button variant="quiet" icon="document" href="#facts-title">
                {t("explain.sources")}
              </Button>
            </div>
            <PlaybackCaption />
          </Turn>

          <LabConfirmedAnswers note={t("answers.notAnswered")} />

          <div className={styles.handoff}>
            <p className={styles.handoffText}>{t("explain.readyPrompt")}</p>
            <Button href={screenHref("teach-back", { locale })} variant="primary">
              {t("explain.ready")}
            </Button>
          </div>
        </div>
      </AppShell>
    </VoiceLabProvider>
  );
}
