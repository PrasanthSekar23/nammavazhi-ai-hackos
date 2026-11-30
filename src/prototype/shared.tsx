import { format, formatDate, translator, type Locale } from "@/core/i18n";
import { JourneyPath } from "@/ui/journey/JourneyPath";
import { TopBar } from "@/ui/shell/AppShell";
import { LanguageSwitcher } from "@/ui/shell/LanguageSwitcher";
import { languageHrefs, screenHref, type PrototypeOptions, type ScreenId } from "./options";
import { SAMPLE_PACK } from "./sample-content";

export { SCREENS, isScreen, parseOptions, screenHref, languageHrefs } from "./options";
export type { PrototypeOptions, ScreenId, SearchParams } from "./options";
export { voiceLabels } from "@/journey/voice/labels";

/** Journey stages for the Explain → Say it back → Act flow, in the screen's language. */
export function journeyStages(locale: Locale) {
  const t = translator(locale);
  return [
    { id: "explain", label: t("journey.explain") },
    { id: "teach-back", label: t("journey.teachBack") },
    { id: "act", label: t("journey.act") },
  ];
}

export function Journey({
  locale,
  current,
  orientation,
}: {
  readonly locale: Locale;
  readonly current: number;
  readonly orientation: "horizontal" | "vertical";
}) {
  const t = translator(locale);
  return (
    <JourneyPath
      stages={journeyStages(locale)}
      current={current}
      orientation={orientation}
      compact={orientation === "horizontal"}
      label={t("journey.label")}
      statusLabels={{
        done: t("journey.status.done"),
        current: t("journey.status.current"),
        upcoming: t("journey.status.upcoming"),
      }}
    />
  );
}

/**
 * Top bar for prototype screens. The ribbon already labels the prototype, so there is no
 * extra badge here. The welcome screen asks for the language in its content, so it hides
 * the switcher (`showLanguage={false}`) rather than asking twice.
 */
export function PrototypeTopBar({
  screen,
  options,
  journeyIndex,
  showLanguage = true,
}: {
  readonly screen: ScreenId;
  readonly options: PrototypeOptions;
  readonly journeyIndex?: number;
  readonly showLanguage?: boolean;
}) {
  const t = translator(options.locale);
  return (
    <TopBar
      homeHref={screenHref("welcome", { locale: options.locale })}
      homeLabel={t("brand.home")}
      wordmark={t("brand.name")}
      journey={
        journeyIndex === undefined ? undefined : (
          <Journey locale={options.locale} current={journeyIndex} orientation="horizontal" />
        )
      }
      languageSwitcher={
        showLanguage ? (
          <LanguageSwitcher
            current={options.locale}
            hrefs={languageHrefs(screen, options)}
            label={t("lang.label")}
            changeLabel={t("lang.change")}
          />
        ) : null
      }
    />
  );
}

/** Prototype ribbon text and its landmark label, in the screen's language. */
export function ribbon(locale: Locale): { readonly text: string; readonly label: string } {
  const t = translator(locale);
  return { text: t("prototype.ribbon"), label: t("prototype.label") };
}

/** Localised document title for a prototype screen. */
export function screenTitle(locale: Locale, screen: ScreenId): string {
  const t = translator(locale);
  const page = { welcome: "page.welcome", conversation: "page.conversation", "teach-back": "page.teachBack", summary: "page.summary" } as const;
  return format(t("page.titleTemplate"), { page: t(page[screen]) });
}

/** Source and reviewed-date metadata for a fact or step, fully localised. */
export function sourceMeta(locale: Locale, sourceId: string): string {
  const t = translator(locale);
  const source = SAMPLE_PACK.sources.find((item) => item.id === sourceId);
  if (!source) return "";
  return `${t("facts.source", { source: source.title[locale] })}. ${t("facts.reviewedOn", {
    date: formatDate(locale, source.reviewedOn),
  })}`;
}

/** Design preview of a voice state from the URL (?state=…&error=…&mode=…), or undefined. */
export function voicePreview(options: PrototypeOptions) {
  if (options.state === "idle" && options.mode === "voice") return undefined;
  return { state: options.state, error: options.error, mode: options.mode };
}
