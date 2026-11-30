import Link from "next/link";
import { LOCALES, LOCALE_INFO, translator } from "@/core/i18n";
import { KolamPattern } from "@/ui/brand/KolamPattern";
import { Badge } from "@/ui/primitives/Badge";
import { Button } from "@/ui/primitives/Button";
import { Icon } from "@/ui/primitives/Icon";
import { AppShell } from "@/ui/shell/AppShell";
import { SAMPLE_LABEL, SAMPLE_PACK } from "../sample-content";
import { PrototypeTopBar, ribbon, screenHref, type PrototypeOptions } from "../shared";
import { StartSpeakingButton } from "./StartSpeakingButton";
import styles from "./Welcome.module.css";

/**
 * Screen 1: welcome and language selection. The language is asked once, here (the top
 * bar's switcher is hidden on this screen). "Start speaking" opens the conversation and,
 * because the user just tapped it, asks for the microphone there and starts recording;
 * "Type instead" opens it with the keyboard.
 */
export function WelcomeScreen({ options }: { readonly options: PrototypeOptions }) {
  const { locale } = options;
  const t = translator(locale);

  return (
    <AppShell
      lang={locale}
      skipLabel={t("nav.skip")}
      ribbon={ribbon(locale)}
      topBar={<PrototypeTopBar screen="welcome" options={options} showLanguage={false} />}
      bleed
    >
      <div className={styles.welcome}>
        <section className={styles.hero} data-surface="dawn" aria-labelledby="promise">
          <div className={styles.pattern} aria-hidden="true">
            <KolamPattern animated={!options.frozen} />
          </div>
          <div className={styles.heroText}>
            <h1 id="promise" className={styles.promise}>
              <span>{t("welcome.promise.understand")}</span>
              <span>{t("welcome.promise.sayBack")}</span>
              <span>{t("welcome.promise.act")}</span>
            </h1>
            <p className={styles.intro}>{t("welcome.intro")}</p>
          </div>
        </section>

        <div className={styles.panel}>
          <section aria-labelledby="choose-language" className={styles.block}>
            <h2 id="choose-language" className={styles.blockTitle}>
              {t("welcome.chooseLanguage")}
            </h2>
            <ul role="list" className={styles.languages}>
              {LOCALES.map((code) => {
                const info = LOCALE_INFO[code];
                const current = code === locale;
                return (
                  <li key={code}>
                    <Link
                      href={screenHref("welcome", { ...options, locale: code })}
                      lang={code}
                      hrefLang={info.tag}
                      aria-current={current ? "true" : undefined}
                      className={`${styles.language} ${current ? "" : styles.foreign}`}
                    >
                      <span className={styles.languageName}>{info.nativeName}</span>
                      {code !== "en" ? (
                        <span className={styles.languageEnglish} lang="en">
                          {info.englishName}
                        </span>
                      ) : null}
                      {current ? <Icon name="check" className={styles.languageCheck} /> : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>

          <section aria-labelledby="topic" className={styles.block}>
            <h2 id="topic" className={styles.blockLabel}>
              {t("welcome.topicIntro")}
            </h2>
            <div className={styles.topic}>
              <p className={styles.topicName}>{SAMPLE_PACK.topic[locale]}</p>
              <Badge tone="sample">{SAMPLE_LABEL[locale]}</Badge>
              <p className={styles.topicSummary}>{SAMPLE_PACK.summary[locale]}</p>
            </div>
          </section>

          <div className={styles.cta}>
            <StartSpeakingButton
              href={screenHref("conversation", { locale, startVoice: true })}
              label={t("welcome.start")}
            />
            <Button href={screenHref("conversation", { locale, mode: "compose" })} variant="secondary" size="lg" icon="keyboard">
              {t("welcome.typeInstead")}
            </Button>
          </div>

          <p className={styles.privacy}>
            <Icon name="info" />
            <span>{t("welcome.privacy")}</span>
          </p>
        </div>
      </div>
    </AppShell>
  );
}
