import type { ReactNode } from "react";
import { translator, type MessageKey } from "@/core/i18n";
import type { EvidenceStatus, Verdict } from "@/core/teachback/types";
import type { SpeechSource } from "@/core/voice/speech-api";
import { Badge } from "@/ui/primitives/Badge";
import { Button } from "@/ui/primitives/Button";
import { FactList } from "@/ui/journey/Lists";
import { Turn } from "@/ui/journey/Turn";
import { VerdictPanel } from "@/ui/journey/VerdictPanel";
import { AppShell } from "@/ui/shell/AppShell";
import { SAMPLE_LABEL, SAMPLE_PACK, SAMPLE_TEACH_BACK, SAMPLE_TEACH_QUESTION } from "../sample-content";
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

const VERDICT_KEY: Readonly<Record<Verdict, "understood" | "partial" | "misunderstood" | "unclear">> = {
  UNDERSTOOD: "understood",
  PARTIAL: "partial",
  MISUNDERSTOOD: "misunderstood",
  UNCLEAR: "unclear",
};

const EVIDENCE_KEY: Readonly<Record<EvidenceStatus, MessageKey>> = {
  supported: "evidence.supported",
  missing: "evidence.missing",
  contradicted: "evidence.contradicted",
  notChecked: "evidence.notChecked",
};

/** Screen 3: teach-back comprehension and correction, for each of the four verdicts. */
export function TeachBackScreen({
  options,
  speechMode,
}: {
  readonly options: PrototypeOptions;
  readonly speechMode: SpeechSource;
}) {
  const { locale, verdict } = options;
  const t = translator(locale);
  const sample = SAMPLE_TEACH_BACK[verdict];
  const key = VERDICT_KEY[verdict];
  const factNumber = (factId: string) => SAMPLE_PACK.facts.findIndex((fact) => fact.id === factId) + 1;
  const statusOf = (factId: string) => sample.evidence.find((item) => item.factId === factId)?.status;

  const evidence = sample.evidence.map((item) => ({
    factNumber: factNumber(item.factId),
    text: SAMPLE_PACK.facts.find((fact) => fact.id === item.factId)?.text[locale] ?? "",
    status: item.status,
    statusLabel: t(EVIDENCE_KEY[item.status]),
  }));

  const facts = SAMPLE_PACK.facts.map((fact, index) => {
    const status = statusOf(fact.id);
    return {
      number: index + 1,
      text: fact.text[locale],
      meta: sourceMeta(locale, fact.sourceId),
      evidence: status ? { status, label: t(EVIDENCE_KEY[status]) } : undefined,
    };
  });

  const correctedFact = sample.correctedFactId
    ? SAMPLE_PACK.facts.find((fact) => fact.id === sample.correctedFactId)
    : undefined;

  // One filled button per verdict: turmeric ("accent") only when it starts the voice.
  const actions: Record<Verdict, ReactNode> = {
    UNDERSTOOD: (
      <>
        <Button href={screenHref("summary", { locale })} variant="primary">
          {t("teach.goToSteps")}
        </Button>
        <Button href={screenHref("conversation", { locale })} variant="secondary" icon="replay">
          {t("teach.explainAgain")}
        </Button>
      </>
    ),
    PARTIAL: (
      <>
        <LabAction action="record" variant="accent" icon="mic">
          {t("teach.answerByVoice")}
        </LabAction>
        <Button href={screenHref("conversation", { locale })} variant="secondary" icon="replay">
          {t("teach.explainAgain")}
        </Button>
      </>
    ),
    MISUNDERSTOOD: (
      <>
        <LabAction action="play" text={correctedFact?.text[locale]} variant="primary" icon="play">
          {t("teach.hearCorrect")}
        </LabAction>
        <LabAction action="record" variant="secondary" icon="mic">
          {t("teach.tryAgain")}
        </LabAction>
      </>
    ),
    UNCLEAR: (
      <>
        <LabAction action="record" variant="accent" icon="mic">
          {t("teach.tryAgain")}
        </LabAction>
        <Button href="#answer" variant="secondary" icon="edit">
          {t("teach.seeWhatWeHeard")}
        </Button>
      </>
    ),
  };

  return (
    <VoiceLabProvider
      key={locale}
      locale={locale}
      purpose="answer"
      storeKey="teach-back"
      speechMode={speechMode}
      labels={voiceLabels(locale, "answer")}
      preview={voicePreview(options)}
      previewTranscript={sample.answer[locale]}
      frozen={options.frozen}
    >
      <AppShell
        lang={locale}
        skipLabel={t("nav.skip")}
        ribbon={ribbon(locale)}
        topBar={<PrototypeTopBar screen="teach-back" options={options} journeyIndex={1} />}
        aside={<FactList title={t("facts.title")} badge={<Badge tone="sample">{SAMPLE_LABEL[locale]}</Badge>} facts={facts} />}
        asideLabel={t("facts.title")}
        voiceBar={<LabVoiceBar compact={options.compact} />}
      >
        <div className={styles.flow}>
          <header className={styles.pageHeader}>
            <h1 className={styles.title}>{SAMPLE_TEACH_QUESTION[locale]}</h1>
            <p className={styles.lede}>{t("teach.title")}</p>
          </header>

          <LabVoiceNotice />

          <div id="answer">
            <Turn speaker="you" label={t("teach.yourWords")}>
              {sample.answer[locale]}
            </Turn>
          </div>

          <VerdictPanel
            verdict={verdict}
            label={t(`verdict.${key}.label`)}
            title={t(`verdict.${key}.title`)}
            body={t(`verdict.${key}.body`)}
            evidence={verdict === "MISUNDERSTOOD" ? evidence.filter((item) => item.status !== "contradicted") : evidence}
            refTemplate={t("facts.ref")}
            followUp={sample.followUp ? { label: t("teach.followUp"), question: sample.followUp[locale] } : undefined}
            correction={
              sample.incorrectClaim && correctedFact
                ? {
                    youSaidLabel: t("teach.youSaid"),
                    youSaid: sample.incorrectClaim[locale],
                    factLabel: t("teach.factSays"),
                    fact: correctedFact.text[locale],
                  }
                : undefined
            }
            actions={actions[verdict]}
            footer={
              <>
                <span>{t("teach.checked")}</span>
                <a href="#facts-title" className={styles.footerLink}>
                  {t("teach.howChecked")}
                </a>
              </>
            }
          />
          {verdict === "MISUNDERSTOOD" ? <PlaybackCaption /> : null}

          <LabConfirmedAnswers note={t("answers.notChecked")} />
        </div>
      </AppShell>
    </VoiceLabProvider>
  );
}
