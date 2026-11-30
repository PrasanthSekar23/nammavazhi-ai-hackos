import { formatDate, translator } from "@/core/i18n";
import type { SpeechSource } from "@/core/voice/speech-api";
import { Badge } from "@/ui/primitives/Badge";
import { Icon } from "@/ui/primitives/Icon";
import { Notice } from "@/ui/primitives/Notice";
import { SourceList, StepList } from "@/ui/journey/Lists";
import { AppShell } from "@/ui/shell/AppShell";
import { SAMPLE_HEARD, SAMPLE_LABEL, SAMPLE_PACK, SAMPLE_TEACH_BACK } from "../sample-content";
import { PrototypeTopBar, ribbon, voiceLabels, voicePreview, type PrototypeOptions } from "../shared";
import {
  ClearAnswersButton,
  LabAction,
  LabConfirmedAnswers,
  LabVoiceBar,
  LabVoiceNotice,
  PlaybackCaption,
  VoiceLabProvider,
} from "@/journey/voice/VoiceLab";
import { CopyStepsButton, PrintButton } from "./SummaryActions";
import styles from "./Screens.module.css";

/** Screen 4: action summary with sources and next steps. */
export function SummaryScreen({
  options,
  speechMode,
}: {
  readonly options: PrototypeOptions;
  readonly speechMode: SpeechSource;
}) {
  const { locale } = options;
  const t = translator(locale);
  const sourceTitle = (sourceId: string) => SAMPLE_PACK.sources.find((source) => source.id === sourceId)?.title[locale] ?? "";

  const steps = SAMPLE_PACK.steps.map((step, index) => ({
    id: step.id,
    number: index + 1,
    title: step.title[locale],
    detail: step.detail[locale],
    source: t("facts.source", { source: sourceTitle(step.sourceId) }),
  }));
  const stepsAsText = steps.map((step) => `${step.number}. ${step.title}\n${step.detail}`).join("\n\n");

  const understood = SAMPLE_TEACH_BACK.UNDERSTOOD.evidence
    .map((item) => SAMPLE_PACK.facts.find((fact) => fact.id === item.factId)?.text[locale])
    .filter((text): text is string => Boolean(text));

  const sources = SAMPLE_PACK.sources.map((source) => ({
    id: source.id,
    title: source.title[locale],
    meta: `${source.publisher[locale]}. ${t("facts.reviewedOn", { date: formatDate(locale, source.reviewedOn) })}`,
  }));

  return (
    <VoiceLabProvider
      key={locale}
      locale={locale}
      purpose="question"
      storeKey="summary"
      speechMode={speechMode}
      labels={voiceLabels(locale, "question")}
      preview={voicePreview(options)}
      previewTranscript={SAMPLE_HEARD[locale].text}
      frozen={options.frozen}
    >
      <AppShell
        lang={locale}
        skipLabel={t("nav.skip")}
        ribbon={ribbon(locale)}
        topBar={<PrototypeTopBar screen="summary" options={options} journeyIndex={2} />}
        aside={
          <div className={styles.asideStack}>
            <div>
              <h2 className={styles.asideTitle}>{t("summary.understoodTitle")}</h2>
              <ul role="list" className={styles.understoodList}>
                {understood.map((text) => (
                  <li key={text} className={styles.understoodItem}>
                    <Icon name="check" />
                    <span>{text}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h2 className={styles.asideTitle}>{t("summary.sourcesTitle")}</h2>
              <SourceList sources={sources} />
            </div>
          </div>
        }
        asideLabel={t("aside.reference")}
        voiceBar={<LabVoiceBar compact={options.compact} />}
      >
        <div className={styles.flow}>
          <header className={styles.pageHeader}>
            <div className={styles.titleRow}>
              <h1 className={styles.title}>{t("summary.title")}</h1>
              <Badge tone="sample">{SAMPLE_LABEL[locale]}</Badge>
            </div>
            <p className={styles.lede}>{t("summary.context", { topic: SAMPLE_PACK.topic[locale] })}</p>
          </header>

          <LabVoiceNotice />

          <StepList steps={steps} doneLabel={t("summary.markDone")} headingLevel={2} />

          <div className={styles.actionsRow}>
            <LabAction action="play" text={stepsAsText} variant="secondary" icon="play">
              {t("summary.listen")}
            </LabAction>
            <CopyStepsButton
              label={t("summary.copy")}
              text={stepsAsText}
              copiedMessage={t("summary.copied")}
              failedMessage={t("summary.copyFailed")}
            />
            <PrintButton label={t("summary.print")} />
          </div>
          <PlaybackCaption />

          <LabConfirmedAnswers note={t("answers.notAnswered")} />

          <Notice tone="caution" title={t("summary.safetyTitle")}>
            <p>{t("summary.safety")}</p>
          </Notice>

          <div className={styles.clear}>
            <ClearAnswersButton />
            <p className={styles.clearNote}>{t("summary.clearNote")}</p>
          </div>
        </div>
      </AppShell>
    </VoiceLabProvider>
  );
}
