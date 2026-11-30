"use client";

import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState, type ReactNode } from "react";
import { z } from "zod";
import { scopeOf, stepsFor, type JourneyPack } from "@/core/content/journey-pack";
import { formatDate, LOCALE_INFO, LOCALES, translator, type Locale } from "@/core/i18n";
import { teachBackResponseSchema, type TeachBackResponse } from "@/core/teachback/api";
import type { EvidenceStatus } from "@/core/teachback/types";
import type { ConfirmedAnswer } from "@/core/voice/machine";
import { speechLanguageFor, type SpeechSource } from "@/core/voice/speech-api";
import { KolamPattern } from "@/ui/brand/KolamPattern";
import { clearAllSavedAnswers } from "@/browser/voice/answer-store";
import { FactList, StepList } from "@/ui/journey/Lists";
import { JourneyPath } from "@/ui/journey/JourneyPath";
import { Explanation, Turn } from "@/ui/journey/Turn";
import { VerdictPanel } from "@/ui/journey/VerdictPanel";
import { Badge } from "@/ui/primitives/Badge";
import { Button } from "@/ui/primitives/Button";
import { Icon } from "@/ui/primitives/Icon";
import { Notice } from "@/ui/primitives/Notice";
import { AppShell, TopBar } from "@/ui/shell/AppShell";
import { LanguageSwitcher } from "@/ui/shell/LanguageSwitcher";
import { voiceLabels } from "./voice/labels";
import { LabAction, LabVoiceBar, LabVoiceNotice, PlaybackCaption, useVoiceLab, VoiceLabProvider } from "./voice/VoiceLab";
import styles from "./Journey.module.css";

/*
 * The Round 2 journey (one page): welcome → ask (voice or typing) → confirm the topic →
 * three intake questions → explanation from reviewed facts (text + speech) → teach-back
 * (voice) with a verdict and correction → next steps, contacts and documents.
 *
 * Everything about the topic comes from the content pack; nothing here names a scheme.
 * Speech is live (Sarvam) or mock depending on the server mode, and every screen says which.
 */

type Stage = "welcome" | "ask" | "topic" | "details" | "explain" | "teach" | "act";

interface Attempt {
  readonly answer: ConfirmedAnswer;
  readonly result: TeachBackResponse | null;
  readonly failed: boolean;
}

interface State {
  readonly stage: Stage;
  /** The inline eligibility result is a history stop, without changing the layout. */
  readonly detailsResult: boolean;
  readonly question: ConfirmedAnswer | null;
  readonly details: Readonly<Record<string, string>>;
  readonly attempts: readonly Attempt[];
  readonly checking: boolean;
  /** Ticked items on the action screen: step ids, and "doc:<id>" for documents. */
  readonly done: readonly string[];
  /** Changes on "Start again" so the voice sessions restart clean. */
  readonly run: number;
  /** Counts screen moves, including Back/Forward (not a refresh restore). */
  readonly nav: number;
  readonly ready: boolean;
  /** Restoring history starts an idle voice session, never a recording or request. */
  readonly visit: number;
}

type Action =
  | { readonly type: "go"; readonly stage: Stage }
  | { readonly type: "question"; readonly answer: ConfirmedAnswer }
  | { readonly type: "detail"; readonly questionId: string; readonly optionId: string; readonly complete?: boolean }
  | { readonly type: "checking"; readonly answer: ConfirmedAnswer }
  | { readonly type: "cancel-check" }
  | { readonly type: "checked"; readonly answer: ConfirmedAnswer; readonly result: TeachBackResponse | null }
  | { readonly type: "restart" }
  | { readonly type: "toggle"; readonly item: string; readonly checked: boolean }
  | { readonly type: "restore"; readonly state: SavedJourney; readonly navigation?: boolean };

const initial: State = { stage: "welcome", detailsResult: false, question: null, details: {}, attempts: [], checking: false, done: [], run: 0, nav: 0, ready: false, visit: 0 };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "go":
      return { ...state, stage: action.stage, detailsResult: false, checking: false, nav: state.nav + 1 };
    case "question":
      return { ...state, question: action.answer, stage: "topic", detailsResult: false, checking: false, nav: state.nav + 1 };
    case "detail":
      return { ...state, details: { ...state.details, [action.questionId]: action.optionId }, detailsResult: action.complete ?? state.detailsResult };
    case "checking":
      return { ...state, checking: true };
    case "cancel-check":
      return state.checking ? { ...state, checking: false } : state;
    case "checked":
      return {
        ...state,
        checking: false,
        attempts: [...state.attempts, { answer: action.answer, result: action.result, failed: action.result === null }],
      };
    case "restart":
      return { ...initial, ready: true, run: state.run + 1, nav: state.nav + 1, visit: state.visit + 1 };
    case "toggle":
      return {
        ...state,
        done: action.checked ? [...new Set([...state.done, action.item])] : state.done.filter((item) => item !== action.item),
      };
    case "restore":
      return { ...state, ...action.state, checking: false, ready: true, visit: state.visit + 1, nav: state.nav + (action.navigation ? 1 : 0) };
  }
}

export interface JourneyAppProps {
  readonly locale: Locale;
  readonly pack: JourneyPack;
  readonly speechMode: SpeechSource;
}

const STAGE_INDEX: Readonly<Record<Stage, number>> = { welcome: 0, ask: 0, topic: 0, details: 0, explain: 0, teach: 1, act: 2 };

/*
 * The journey survives a page refresh: its state is kept in sessionStorage for this tab only
 * (deleted when the tab closes, or by "Start again"). It is schema-checked when restored.
 */
const STORAGE_KEY = "nammavazhi.journey.v1";
const answerSchema = z.object({
  id: z.string().max(80),
  text: z.string().min(1).max(2_500),
  language: z.enum(LOCALES),
  origin: z.enum(["voice", "typed"]),
  simulated: z.boolean(),
  edited: z.boolean(),
  confirmedAt: z.number(),
});
const savedSchema = z.object({
  stage: z.enum(["welcome", "ask", "topic", "details", "explain", "teach", "act"]),
  detailsResult: z.boolean().default(false),
  question: answerSchema.nullable(),
  details: z.record(z.string().max(40), z.string().max(40)),
  attempts: z.array(z.object({ answer: answerSchema, result: teachBackResponseSchema.nullable(), failed: z.boolean() })).max(20),
  done: z.array(z.string().max(60)).max(50).default([]),
});

type SavedJourney = z.infer<typeof savedSchema>;
const HISTORY_KEY = "nammavazhiJourney";
const HISTORY_STORAGE_KEY = "nammavazhi.history.v1";
const historySchema = z.record(z.string(), savedSchema);
const markerSchema = z.object({ version: z.literal(1), id: z.string() });

/**
 * An opaque, random history-entry ID. crypto.randomUUID exists only in secure contexts
 * (https, localhost), so it would crash the page on a plain-HTTP network address;
 * crypto.getRandomValues is available everywhere.
 */
function newEntryId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Where the reader was on a screen before following an in-page link (e.g. Sources). */
const SCROLL_KEY = "nammavazhiScrollY";

/** Browser history state without the saved scroll position, so it is never copied to other entries. */
function withoutScroll(state: unknown): Record<string, unknown> {
  const copy: Record<string, unknown> = { ...(state as Record<string, unknown> | null) };
  delete copy[SCROLL_KEY];
  return copy;
}

function savedJourney(state: State): SavedJourney {
  const { stage, detailsResult, question, details, attempts, done } = state;
  return { stage, detailsResult, question, details: { ...details }, attempts: [...attempts], done: [...done] };
}

/** Keep only opaque IDs in browser history, so clearing answers also clears old snapshots. */
function useSavedJourney(state: State, dispatch: (action: Action) => void, cancelPending: () => void) {
  const history = useRef<{
    entries: Record<string, SavedJourney>;
    id: string;
    restoring: boolean;
    previous: SavedJourney | null;
    run: number;
    browserState: Record<string, unknown>;
  } | null>(null);

  useLayoutEffect(() => {
    // These screens share a URL. Native scroll restoration would otherwise overwrite
    // the question/result positioning after our popstate handler has restored the view.
    const scrollRestoration = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    if (!history.current) {
      let entries: Record<string, SavedJourney> = {};
      let legacy: SavedJourney | null = null;
      try {
        const parsed = historySchema.safeParse(JSON.parse(window.sessionStorage.getItem(HISTORY_STORAGE_KEY) ?? "null"));
        if (parsed.success) entries = parsed.data;
        const saved = savedSchema.safeParse(JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) ?? "null"));
        if (saved.success) legacy = saved.data;
      } catch {
        // Storage disabled or corrupt: history still works in memory for this document.
      }
      const marker = markerSchema.safeParse(window.history.state?.[HISTORY_KEY]);
      // An old/cleared history entry must never resurrect the latest unrelated journey.
      const restored = marker.success ? entries[marker.data.id] : legacy;
      history.current = { entries, id: marker.success ? marker.data.id : newEntryId(), restoring: true, previous: null, run: 0, browserState: { ...window.history.state } };
      dispatch({ type: "restore", state: restored ?? savedJourney(initial) });
    }
    // Manual restoration above also stops the browser from restoring the position for
    // in-page links on the same screen, so remember it before such a link is followed...
    const onClick = (event: MouseEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest("a[href^='#']")) return;
      window.history.replaceState({ ...window.history.state, [SCROLL_KEY]: window.scrollY }, "");
    };
    // ...and put the reader back there (or at the link's target) when Back/Forward stays on this screen.
    const restoreSameScreenScroll = () => {
      const saved = (window.history.state as Record<string, unknown> | null)?.[SCROLL_KEY];
      if (typeof saved === "number") window.scrollTo({ top: saved, behavior: "instant" });
      else if (window.location.hash) {
        document.getElementById(decodeURIComponent(window.location.hash.slice(1)))?.scrollIntoView({ block: "start", behavior: "instant" });
      }
    };
    const onPopState = () => {
      const current = history.current!;
      const marker = markerSchema.safeParse(window.history.state?.[HISTORY_KEY]);
      // Fragment links (including Next's sources link) may omit custom state. They
      // remain on this screen; adopt the current marker without adding an entry.
      if (!marker.success) {
        window.history.replaceState({ ...withoutScroll(current.browserState), ...window.history.state, [HISTORY_KEY]: { version: 1, id: current.id } }, "");
        restoreSameScreenScroll();
        return;
      }
      if (marker.data.id === current.id) {
        restoreSameScreenScroll();
        return;
      }
      cancelPending();
      current.id = marker.success ? marker.data.id : newEntryId();
      current.restoring = true;
      let restored = current.entries[current.id] ?? savedJourney(initial);
      // Questions and their inline result share the same editable answers. Edits made
      // while looking at the result must also survive a return to the questions.
      if (restored.stage === "details" && current.previous?.stage === "details") {
        restored = { ...restored, details: current.previous.details };
      }
      dispatch({ type: "restore", state: restored, navigation: true });
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      const current = history.current!;
      // Another document (e.g. a language switch) may have cleared this tab's answers
      // while this one was frozen in the browser's back/forward cache.
      try {
        const parsed = historySchema.safeParse(JSON.parse(window.sessionStorage.getItem(HISTORY_STORAGE_KEY) ?? "null"));
        current.entries = parsed.success ? parsed.data : {};
      } catch {
        // Storage disabled: retain the in-memory entries for this document.
      }
      cancelPending();
      const marker = markerSchema.safeParse(window.history.state?.[HISTORY_KEY]);
      current.id = marker.success ? marker.data.id : newEntryId();
      current.restoring = true;
      dispatch({ type: "restore", state: current.entries[current.id] ?? savedJourney(initial), navigation: true });
    };
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPopState);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("pageshow", onPageShow);
      window.history.scrollRestoration = scrollRestoration;
    };
  }, [dispatch, cancelPending]);

  useLayoutEffect(() => {
    const current = history.current;
    // Hydration must not overwrite a saved snapshot with the initial welcome state.
    if (!current || !state.ready) return;
    const saved = savedJourney(state);
    let push = false;
    if (state.run !== current.run) {
      current.entries = {};
      current.id = newEntryId();
      current.run = state.run;
    } else if (!current.restoring && current.previous) {
      push = saved.stage !== current.previous.stage || saved.detailsResult !== current.previous.detailsResult;
      if (push && saved.stage === "details" && current.previous.stage === "details") {
        // The question entry must include the final answer before opening the inline result.
        current.entries[current.id] = { ...saved, detailsResult: false };
      }
      if (push) {
        // A fragment visit may have happened since the last state change. Label the
        // outgoing entry before pushing so Back still knows which screen it belongs to.
        window.history.replaceState({ ...current.browserState, ...window.history.state, [HISTORY_KEY]: { version: 1, id: current.id } }, "");
        current.id = newEntryId();
      }
    }
    current.entries[current.id] = saved;
    current.previous = saved;
    current.restoring = false;
    // Preserve Next's history metadata and the existing URL/query/hash.
    // A new screen's entry must not inherit the previous screen's saved scroll position.
    const entry = { ...(push ? withoutScroll(window.history.state) : window.history.state), [HISTORY_KEY]: { version: 1, id: current.id } };
    if (push) window.history.pushState(entry, "");
    else window.history.replaceState(entry, "");
    current.browserState = entry;
    try {
      window.sessionStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(current.entries));
      if (saved.stage === "welcome") window.sessionStorage.removeItem(STORAGE_KEY);
      else window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    } catch {
      // Back/Forward still work in memory; reload restoration requires sessionStorage.
    }
  }, [state]);
}

/** Clear space kept between a decision screen's buttons and the voice bar. */
const DECISION_CLEARANCE_PX = 16;

/**
 * A new screen opens at its top, with focus on its heading so screen readers announce it.
 * Focus is left alone when the user is deliberately in the voice bar (recording, typing) or
 * a dialog. A refresh restore does not move focus.
 */
function useOpenAtTop(nav: number) {
  useLayoutEffect(() => {
    if (nav === 0) return;
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    // A decision screen (e.g. "Yes, continue" / "Ask something else") must show its buttons
    // fully above the voice bar, measured as rendered: scroll only as far as that needs.
    const actions = document.querySelector<HTMLElement>("main [data-stage-actions]");
    const bar = document.querySelector("[data-nv-fixed='voice-bar']");
    if (actions && bar) {
      const need = actions.getBoundingClientRect().bottom - (bar.getBoundingClientRect().top - DECISION_CLEARANCE_PX);
      if (need > 0) window.scrollTo({ top: need, left: 0, behavior: "instant" });
    }
    const frame = window.requestAnimationFrame(() => {
      const active = document.activeElement;
      if (active?.closest("[data-nv-fixed='voice-bar'], dialog")) return;
      // Focus the heading; if the screen had to scroll past it, focus the question asked instead.
      const topBar = document.querySelector("[data-nv-fixed='top-bar']")?.getBoundingClientRect().bottom ?? 0;
      const heading = document.querySelector<HTMLElement>("main h1");
      const target =
        heading && heading.getBoundingClientRect().top >= topBar
          ? heading
          : (document.querySelector<HTMLElement>("main [data-stage-focus]") ?? heading);
      if (!target) return;
      target.setAttribute("tabindex", "-1");
      target.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [nav]);
}

export function JourneyApp({ locale, pack, speechMode }: JourneyAppProps) {
  const [state, dispatch] = useReducer(reducer, initial);
  const pending = useRef<AbortController | null>(null);
  const evaluated = useRef(new Set<string>());
  const cancelPending = useCallback(() => {
    pending.current?.abort();
    pending.current = null;
  }, []);
  useSavedJourney(state, dispatch, cancelPending);
  useLayoutEffect(() => cancelPending, [state.stage, state.run, state.visit, cancelPending]);
  useEffect(() => {
    const onPageHide = () => {
      cancelPending();
      dispatch({ type: "cancel-check" });
    };
    window.addEventListener("pagehide", onPageHide);
    return () => window.removeEventListener("pagehide", onPageHide);
  }, [cancelPending]);
  useOpenAtTop(state.nav);
  const t = translator(locale);
  const group = state.stage === "teach" ? "teach" : "ask";

  const evaluate = useCallback(
    async (answer: ConfirmedAnswer) => {
      if (evaluated.current.has(answer.id)) return;
      cancelPending();
      evaluated.current.add(answer.id);
      const request = new AbortController();
      pending.current = request;
      dispatch({ type: "checking", answer });
      let result: TeachBackResponse | null = null;
      try {
        const body = JSON.stringify({ answer: answer.text, language: speechLanguageFor(answer.language) });
        const response = await fetch("/api/teach-back", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
          cache: "no-store",
          signal: request.signal,
        });
        const parsed = teachBackResponseSchema.safeParse(response.ok ? await response.json() : null);
        result = parsed.success ? parsed.data : null;
      } catch {
        result = null;
      }
      if (request.signal.aborted || pending.current !== request) return;
      pending.current = null;
      dispatch({ type: "checked", answer, result });
    },
    [cancelPending],
  );

  const onConfirmed = useCallback(
    (answer: ConfirmedAnswer) => {
      if (state.stage === "teach") void evaluate(answer);
      else dispatch({ type: "question", answer });
    },
    [state.stage, evaluate],
  );

  const explanationText = pack.explanation.map((segment) => segment.text[locale]).join(" ");
  const modeLabel = speechMode === "live" ? t("journey.mode.live") : t("journey.mode.demo");

  const topBar = (
    <TopBar
      homeHref={`/?lang=${locale}`}
      homeLabel={t("brand.home")}
      wordmark={t("brand.name")}
      journey={
        state.stage === "welcome" ? undefined : (
          <JourneyPath
            stages={[
              { id: "explain", label: t("journey.explain") },
              { id: "teach-back", label: t("journey.teachBack") },
              { id: "act", label: t("journey.act") },
            ]}
            current={STAGE_INDEX[state.stage]}
            orientation="horizontal"
            compact
            label={t("journey.label")}
            statusLabels={{ done: t("journey.status.done"), current: t("journey.status.current"), upcoming: t("journey.status.upcoming") }}
          />
        )
      }
      badge={
        <span data-testid="provider-mode" data-mode={speechMode}>
          <Badge tone={speechMode === "live" ? "live" : "mock"}>{modeLabel}</Badge>
        </span>
      }
      languageSwitcher={
        <LanguageSwitcher
          current={locale}
          hrefs={Object.fromEntries(LOCALES.map((code) => [code, `/?lang=${code}`])) as Record<Locale, string>}
          label={t("lang.label")}
          changeLabel={t("lang.change")}
        />
      }
    />
  );

  const facts = <FactsAside pack={pack} locale={locale} result={state.stage === "teach" ? state.attempts.at(-1)?.result ?? null : null} />;

  return (
    <VoiceLabProvider
      key={`${locale}-${group}-${state.run}-${state.visit}`}
      locale={locale}
      purpose={group === "teach" ? "teachback" : "intake"}
      storeKey={`journey-${group}`}
      persist={false}
      speechMode={speechMode}
      labels={voiceLabels(locale, group === "teach" ? "teachback" : "question")}
      frozen={false}
      replayText={state.stage === "explain" ? explanationText : undefined}
      onConfirmed={onConfirmed}
    >
      <AppShell
        lang={locale}
        skipLabel={t("nav.skip")}
        ribbon={{ text: speechMode === "live" ? t("journey.ribbon.live") : t("journey.ribbon.demo"), label: t("journey.ribbon.label") }}
        topBar={topBar}
        aside={state.stage === "explain" || state.stage === "teach" || state.stage === "act" ? facts : undefined}
        asideLabel={t("facts.title")}
        voiceBar={state.stage === "welcome" ? undefined : <LabVoiceBar />}
        bleed={state.stage === "welcome"}
      >
        <div className={state.stage === "welcome" ? styles.welcomeStage : styles.flow} data-stage={state.stage} data-details-view={state.stage === "details" ? (state.detailsResult ? "result" : "questions") : undefined}>
          {state.stage === "welcome" ? (
            <Welcome locale={locale} pack={pack} onType={() => dispatch({ type: "go", stage: "ask" })} onStart={() => dispatch({ type: "go", stage: "ask" })} />
          ) : null}
          {state.stage !== "welcome" ? <LabVoiceNotice /> : null}
          {state.stage === "ask" ? <Ask locale={locale} /> : null}
          {state.stage === "topic" && state.question ? (
            <TopicCheck
              locale={locale}
              pack={pack}
              question={state.question}
              onContinue={() => dispatch({ type: "go", stage: "details" })}
              onAskAgain={() => dispatch({ type: "go", stage: "ask" })}
            />
          ) : null}
          {state.stage === "details" ? (
            <Details
              locale={locale}
              pack={pack}
              details={state.details}
              showResult={state.detailsResult}
              onChoose={(questionId, optionId) => dispatch({ type: "detail", questionId, optionId, complete: pack.intake.every((question) => question.id === questionId || Boolean(state.details[question.id])) })}
              onNext={() => dispatch({ type: "go", stage: "explain" })}
            />
          ) : null}
          {state.stage === "explain" ? (
            <Explain locale={locale} pack={pack} text={explanationText} onReady={() => dispatch({ type: "go", stage: "teach" })} />
          ) : null}
          {state.stage === "teach" ? (
            <TeachBack
              locale={locale}
              pack={pack}
              attempts={state.attempts}
              checking={state.checking}
              onExplainAgain={() => dispatch({ type: "go", stage: "explain" })}
              onNext={() => dispatch({ type: "go", stage: "act" })}
            />
          ) : null}
          {state.stage === "act" ? (
            <Act
              locale={locale}
              pack={pack}
              state={state}
              onRestart={() => dispatch({ type: "restart" })}
              onToggle={(item, checked) => dispatch({ type: "toggle", item, checked })}
              onChoose={(questionId, optionId) => dispatch({ type: "detail", questionId, optionId })}
            />
          ) : null}
        </div>
      </AppShell>
    </VoiceLabProvider>
  );
}

// ---- Welcome ----

function Welcome({
  locale,
  pack,
  onStart,
  onType,
}: {
  readonly locale: Locale;
  readonly pack: JourneyPack;
  readonly onStart: () => void;
  readonly onType: () => void;
}) {
  const t = translator(locale);
  const { controller } = useVoiceLab();
  return (
    <div className={styles.welcome}>
      <section className={styles.hero} data-surface="dawn" aria-labelledby="promise">
        <div className={styles.pattern} aria-hidden="true">
          <KolamPattern animated />
        </div>
        <div className={styles.heroText}>
          <h1 id="promise" className={styles.promise}>
            <span>{t("welcome.promise.understand")}</span>
            <span>{t("welcome.promise.sayBack")}</span>
            <span>{t("welcome.promise.act")}</span>
          </h1>
          <p className={styles.intro}>{t("journey.welcome.intro", { topic: pack.topic[locale] })}</p>
        </div>
      </section>
      <div className={styles.panel}>
        <section aria-labelledby="choose-language" className={styles.block}>
          <h2 id="choose-language" className={styles.blockTitle}>
            {t("welcome.chooseLanguage")}
          </h2>
          <ul role="list" className={styles.languages}>
            {LOCALES.map((code) => (
              <li key={code}>
                <a
                  href={`/?lang=${code}`}
                  lang={code}
                  hrefLang={LOCALE_INFO[code].tag}
                  aria-current={code === locale ? "true" : undefined}
                  className={styles.language}
                >
                  <span className={styles.languageName}>{LOCALE_INFO[code].nativeName}</span>
                  {code !== "en" ? (
                    <span className={styles.languageEnglish} lang="en">
                      {LOCALE_INFO[code].englishName}
                    </span>
                  ) : null}
                  {code === locale ? <Icon name="check" /> : null}
                </a>
              </li>
            ))}
          </ul>
        </section>
        <div className={styles.cta}>
          <LabAction action="record" variant="accent" size="lg" icon="mic" before={onStart}>
            {t("welcome.start")}
          </LabAction>
          <Button
            variant="secondary"
            size="lg"
            icon="keyboard"
            onClick={() => {
              onType();
              controller.setMode("compose");
              // The bar appears in this same update, so move focus once it is there.
              window.requestAnimationFrame(() =>
                document.querySelector<HTMLInputElement>("[data-nv-fixed='voice-bar'] input[name='message']")?.focus({ preventScroll: true }),
              );
            }}
          >
            {t("welcome.typeInstead")}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ---- Ask ----

function Ask({ locale }: { readonly locale: Locale }) {
  const t = translator(locale);
  return (
    <>
      <header className={styles.pageHeader}>
        <h1 className={styles.title}>{t("journey.ask.title")}</h1>
      </header>
      <Turn speaker="assistant" label={t("turn.assistant")}>
        <p className={styles.reading}>{t("journey.ask.prompt")}</p>
      </Turn>
    </>
  );
}

function YourWords({ locale, answer, label }: { readonly locale: Locale; readonly answer: ConfirmedAnswer; readonly label: string }) {
  const t = translator(locale);
  return (
    <section className={styles.yourWords} aria-label={label}>
      <Turn speaker="you" label={label} lang={answer.language}>
        {answer.text}
      </Turn>
      <p className={styles.meta}>
        {answer.origin === "voice" && answer.simulated ? <Badge tone="mock">{t("review.simulatedBadge")}</Badge> : null}
        <span>{answer.origin === "typed" ? t("answers.typed") : answer.edited ? t("answers.corrected") : t("answers.spoken")}</span>
      </p>
    </section>
  );
}

// ---- Topic check ----

function TopicCheck({
  locale,
  pack,
  question,
  onContinue,
  onAskAgain,
}: {
  readonly locale: Locale;
  readonly pack: JourneyPack;
  readonly question: ConfirmedAnswer;
  readonly onContinue: () => void;
  readonly onAskAgain: () => void;
}) {
  const t = translator(locale);
  const scope = scopeOf(pack, question.text);
  const topic = pack.topic[locale];
  const only = t("journey.scope.only", { topic, region: pack.scope.region[locale] });
  // Another state or scheme: say what is covered and where to ask; never this pack's rules.
  if (scope === "otherRegion" || scope === "otherScheme") {
    return (
      <>
        <header className={styles.pageHeader}>
          <h1 className={styles.title}>{t("journey.scope.title")}</h1>
        </header>
        <YourWords locale={locale} answer={question} label={t("turn.you")} />
        <Turn speaker="assistant" label={t("turn.assistant")}>
          <div data-scope={scope}>
            <p className={styles.reading} data-stage-focus>
              {t(scope === "otherRegion" ? "journey.scope.otherRegion" : "journey.scope.otherScheme")} {only}
            </p>
            <p className={styles.reading}>{t("journey.scope.where")}</p>
            <div className={styles.actions} data-stage-actions>
              <Button variant="primary" icon="mic" onClick={onAskAgain}>
                {t("journey.topic.askAgain")}
              </Button>
            </div>
          </div>
        </Turn>
      </>
    );
  }
  const message =
    scope === "inScope"
      ? `${t("journey.topic.matched", { topic })} ${t("journey.topic.next")}`
      : `${only} ${t("journey.topic.unmatched", { topic })} ${t("journey.scope.where")}`;
  return (
    <>
      <header className={styles.pageHeader}>
        <h1 className={styles.title}>{topic}</h1>
        <p className={styles.lede}>{pack.summary[locale]}</p>
      </header>
      <YourWords locale={locale} answer={question} label={t("turn.you")} />
      <Turn speaker="assistant" label={t("turn.assistant")}>
        <p className={styles.reading} data-scope={scope} data-stage-focus>
          {message}
        </p>
        <div className={styles.actions} data-stage-actions>
          <Button variant="primary" icon="check" onClick={onContinue}>
            {t("journey.topic.continue")}
          </Button>
          <Button variant="secondary" icon="mic" onClick={onAskAgain}>
            {t("journey.topic.askAgain")}
          </Button>
        </div>
      </Turn>
    </>
  );
}

// ---- Intake questions ----

function outcomeOf(pack: JourneyPack, details: Readonly<Record<string, string>>) {
  const chosen = pack.intake
    .map((question) => question.options.find((option) => option.id === details[question.id]))
    .filter((option): option is NonNullable<typeof option> => Boolean(option));
  const outcome = chosen.some((option) => option.outcome === "notEligible")
    ? "notEligible"
    : chosen.some((option) => option.outcome === "check")
      ? "check"
      : "eligible";
  return { outcome, notes: chosen.filter((option) => option.note) } as const;
}

function Details({
  locale,
  pack,
  details,
  showResult,
  onChoose,
  onNext,
}: {
  readonly locale: Locale;
  readonly pack: JourneyPack;
  readonly details: Readonly<Record<string, string>>;
  readonly showResult: boolean;
  readonly onChoose: (questionId: string, optionId: string) => void;
  readonly onNext: () => void;
}) {
  const t = translator(locale);
  const complete = pack.intake.every((question) => details[question.id]);
  const { outcome, notes } = outcomeOf(pack, details);
  const result = useRef<HTMLElement>(null);
  useEffect(() => {
    if (complete && showResult) result.current?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [complete, showResult]);
  return (
    <>
      <header className={styles.pageHeader}>
        <h1 className={styles.title}>{t("journey.details.title")}</h1>
      </header>
      {pack.intake.map((question, index) => (
        <IntakeQuestion key={question.id} locale={locale} question={question} number={index + 1} value={details[question.id]} onChoose={onChoose} />
      ))}
      {complete ? (
        <section ref={result} className={styles.outcome} data-outcome={outcome} aria-live="polite">
          <h2 className={styles.outcomeTitle}>
            {outcome === "eligible" ? t("journey.details.eligible") : outcome === "check" ? t("journey.details.check") : t("journey.details.notEligible")}
          </h2>
          {notes.length > 0 ? (
            <ul className={styles.notes}>
              {notes.map((option) => (
                <li key={option.id}>{option.note?.[locale]}</li>
              ))}
            </ul>
          ) : null}
          <p className={styles.small}>{t("journey.details.disclaimer")}</p>
          <div className={styles.actions}>
            <Button variant="primary" icon="document" onClick={onNext}>
              {t("journey.details.explain")}
            </Button>
          </div>
        </section>
      ) : null}
    </>
  );
}

// ---- Explanation ----

function Explain({
  locale,
  pack,
  text,
  onReady,
}: {
  readonly locale: Locale;
  readonly pack: JourneyPack;
  readonly text: string;
  readonly onReady: () => void;
}) {
  const t = translator(locale);
  const segments = pack.explanation.map((segment) => ({
    text: segment.text[locale],
    fact: pack.facts.findIndex((fact) => fact.id === segment.factId) + 1,
  }));
  return (
    <>
      <header className={styles.pageHeader}>
        <h1 className={styles.title}>{t("journey.explain.title", { topic: pack.topic[locale] })}</h1>
      </header>
      <Turn speaker="assistant" label={t("turn.assistant")}>
        <Explanation segments={segments} refTemplate={t("facts.ref")} />
        <div className={styles.actions}>
          <LabAction action="play" text={text} variant="quiet" icon="play" again={t("explain.listen")}>
            {t("explain.listenFirst")}
          </LabAction>
          <Button variant="quiet" icon="document" href="#facts-title">
            {t("explain.sources")}
          </Button>
        </div>
        <PlaybackCaption />
      </Turn>
      <div className={styles.handoff}>
        <p>{t("explain.readyPrompt")}</p>
        <Button variant="primary" onClick={onReady}>
          {t("explain.ready")}
        </Button>
      </div>
    </>
  );
}

// ---- Teach-back ----

const EVIDENCE: Readonly<Record<string, EvidenceStatus>> = {
  supported: "supported",
  contradicted: "contradicted",
  missing: "missing",
  unclear: "notChecked",
};

const VERDICT_KEY = { UNDERSTOOD: "understood", PARTIAL: "partial", MISUNDERSTOOD: "misunderstood", UNCLEAR: "unclear" } as const;

function TeachBack({
  locale,
  pack,
  attempts,
  checking,
  onExplainAgain,
  onNext,
}: {
  readonly locale: Locale;
  readonly pack: JourneyPack;
  readonly attempts: readonly Attempt[];
  readonly checking: boolean;
  readonly onExplainAgain: () => void;
  readonly onNext: () => void;
}) {
  const t = translator(locale);
  const latest = attempts.at(-1);
  const result = latest?.result ?? null;
  const { snapshot } = useVoiceLab();
  // A new answer (being checked, then its verdict) is brought into view, unless she is busy
  // recording, checking a transcript or typing a new answer. Focus is never moved.
  const answer = useRef<HTMLDivElement>(null);
  const shown = `${attempts.length}:${checking ? "checking" : "done"}`;
  const lastShown = useRef(shown);
  useEffect(() => {
    if (lastShown.current === shown) return;
    lastShown.current = shown;
    if (snapshot.state === "recording" || snapshot.state === "processing" || snapshot.state === "review") return;
    const active = document.activeElement;
    if (active instanceof HTMLInputElement && active.value.trim() !== "") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    answer.current?.scrollIntoView({ block: "start", behavior: reduced ? "instant" : "smooth" });
  }, [shown, snapshot.state]);
  const factText = (factId: string) => pack.facts.find((fact) => fact.id === factId)?.text[locale] ?? "";
  const factNumber = (factId: string) => pack.facts.findIndex((fact) => fact.id === factId) + 1;
  const statusLabel = (status: string) =>
    status === "supported"
      ? t("evidence.supported")
      : status === "contradicted"
        ? t("evidence.contradicted")
        : status === "missing"
          ? t("evidence.missing")
          : t("journey.evidence.unclear");

  let panel: ReactNode = null;
  if (result && latest) {
    const key = VERDICT_KEY[result.verdict];
    const contradicted = result.results.find((item) => item.status === "contradicted");
    const correctionFact = result.correctionFactIds[0];
    const method =
      result.method === "model"
        ? t("journey.teach.method.model", { model: result.model ?? "" })
        : result.fallback
          ? t("journey.teach.method.fallback")
          : t("journey.teach.method.rules");
    // The correction card shows the contradicted point; optional points appear only when she mentioned them.
    const required = new Set(pack.teachBack.checkpoints.filter((c) => c.required).map((c) => c.id));
    const evidence = result.results
      .filter((item) => !(result.verdict === "MISUNDERSTOOD" && item.status === "contradicted"))
      .filter((item) => required.has(item.checkpointId) || item.status !== "missing")
      .map((item) => {
        const checkpoint = pack.teachBack.checkpoints.find((c) => c.id === item.checkpointId);
        return {
          factNumber: factNumber(item.factId),
          text: `${checkpoint?.label[locale] ?? ""}: ${factText(item.factId)}`,
          status: EVIDENCE[item.status] ?? "notChecked",
          statusLabel: statusLabel(item.status),
        };
      });
    const tryAgain = (
      <LabAction action="record" variant={result.verdict === "MISUNDERSTOOD" ? "secondary" : "accent"} icon="mic">
        {t("teach.tryAgain")}
      </LabAction>
    );
    panel = (
      <div data-verdict-result={result.verdict} data-method={result.method}>
        <VerdictPanel
          verdict={result.verdict}
          label={t(`verdict.${key}.label`)}
          title={t(`verdict.${key}.title`)}
          body={t(`verdict.${key}.body`)}
          evidence={evidence}
          refTemplate={t("facts.ref")}
          correction={
            result.verdict === "MISUNDERSTOOD" && contradicted && correctionFact
              ? {
                  youSaidLabel: t("teach.youSaid"),
                  youSaid: contradicted.quote ?? latest.answer.text,
                  factLabel: t("teach.factSays"),
                  fact: factText(correctionFact),
                }
              : undefined
          }
          actions={
            result.verdict === "UNDERSTOOD" ? (
              <Button variant="primary" onClick={onNext}>
                {t("teach.goToSteps")}
              </Button>
            ) : result.verdict === "MISUNDERSTOOD" && correctionFact ? (
              <>
                <LabAction action="play" text={factText(correctionFact)} variant="primary" icon="play" again={t("explain.listen")}>
                  {t("teach.hearCorrect")}
                </LabAction>
                {tryAgain}
              </>
            ) : (
              <>
                {tryAgain}
                <Button variant="secondary" icon="replay" onClick={onExplainAgain}>
                  {t("teach.explainAgain")}
                </Button>
              </>
            )
          }
          footer={<span data-teachback-method>{method}</span>}
        />
      </div>
    );
  }

  return (
    <>
      <header className={styles.pageHeader}>
        <h1 className={styles.title}>{pack.teachBack.question[locale]}</h1>
        <p className={styles.lede}>{t("teach.title")}</p>
      </header>
      {attempts.length === 0 && !checking ? (
        <Turn speaker="assistant" label={t("turn.assistant")}>
          <p className={styles.reading}>{t("journey.teach.answerPrompt")}</p>
          <div className={styles.actions}>
            <LabAction action="record" variant="accent" icon="mic">
              {t("teach.answerByVoice")}
            </LabAction>
            <LabAction action="play" text={pack.teachBack.question[locale]} variant="quiet" icon="play" again={t("explain.listen")}>
              {t("journey.listenQuestion")}
            </LabAction>
          </div>
        </Turn>
      ) : null}
      {latest || checking ? (
        <div ref={answer} className={styles.answer}>
          {latest ? <YourWords locale={locale} answer={latest.answer} label={t("teach.yourWords")} /> : null}
          {checking ? (
            <p className={styles.checking} role="status">
              {t("journey.teach.checking")}
            </p>
          ) : null}
          {latest?.failed && !checking ? (
            <Notice tone="error" title={t("journey.teach.error")}>
              <div className={styles.actions}>
                <LabAction action="record" variant="primary" icon="mic">
                  {t("teach.tryAgain")}
                </LabAction>
              </div>
            </Notice>
          ) : null}
          {!checking ? panel : null}
        </div>
      ) : null}
      {/* Screen readers hear the verdict when it arrives (the region stays in the page). */}
      <p className="nv-visually-hidden" role="status">
        {result && !checking ? `${t(`verdict.${VERDICT_KEY[result.verdict]}.label`)}: ${t(`verdict.${VERDICT_KEY[result.verdict]}.title`)}` : ""}
      </p>
    </>
  );
}

// ---- Act ----

function Act({
  locale,
  pack,
  state,
  onRestart,
  onToggle,
  onChoose,
}: {
  readonly locale: Locale;
  readonly pack: JourneyPack;
  readonly state: State;
  readonly onRestart: () => void;
  readonly onToggle: (item: string, checked: boolean) => void;
  readonly onChoose: (questionId: string, optionId: string) => void;
}) {
  const t = translator(locale);
  const [copied, setCopied] = useState("");
  const sourceTitle = (ids: readonly string[]) =>
    ids
      .map((id) => pack.sources.find((source) => source.id === id)?.title[locale])
      .filter(Boolean)
      .join("; ");
  // The steps follow her answers: an account she already has is checked, not opened again.
  const visibleSteps = stepsFor(pack, state.details);
  const steps = visibleSteps.map((step, index) => ({
    id: step.id,
    number: index + 1,
    title: step.title[locale],
    detail: step.detail[locale],
    source: t("facts.source", { source: sourceTitle(step.sourceIds) }),
  }));
  const stepsText = steps.map((step) => `${step.number}. ${step.title}. ${step.detail}`).join("\n");
  const spokenSteps = visibleSteps.map((step) => `${step.title[locale]}. ${step.detail[locale]}`).join(" ");
  // A question she was not sure about (or skipped) is asked again here, never assumed. It
  // stays on screen once answered (so the choice she just made, and focus, do not vanish).
  const [open] = useState(() =>
    pack.intake.filter((question) => {
      const chosen = question.options.find((option) => option.id === state.details[question.id]);
      return !chosen || chosen.id === "not-sure";
    }),
  );
  const done = new Set(state.done);
  return (
    <>
      <header className={styles.pageHeader}>
        <h1 className={styles.title}>{t("summary.title")}</h1>
        <p className={styles.lede}>{pack.summary[locale]}</p>
      </header>

      <StepList steps={steps} doneLabel={t("summary.markDone")} headingLevel={2} checked={done} onToggle={onToggle} />

      {open.map((question) => (
        <IntakeQuestion key={question.id} locale={locale} question={question} value={state.details[question.id]} onChoose={onChoose} />
      ))}

      <div className={styles.actions}>
        <LabAction action="play" text={spokenSteps} variant="secondary" icon="play" again={t("explain.listen")}>
          {t("summary.listen")}
        </LabAction>
        <span className={styles.withStatus}>
          <Button
            variant="secondary"
            icon="copy"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(stepsText);
                setCopied(t("summary.copied"));
              } catch {
                setCopied(t("summary.copyFailed"));
              }
            }}
          >
            {t("summary.copy")}
          </Button>
          <span role="status" className={styles.statusText}>
            {copied}
          </span>
        </span>
        <Button variant="secondary" icon="print" onClick={() => window.print()}>
          {t("summary.print")}
        </Button>
      </div>
      <PlaybackCaption />

      <section aria-labelledby="contacts-title" className={styles.block}>
        <h2 id="contacts-title" className={styles.sectionTitle}>
          {t("journey.act.contactsTitle")}
        </h2>
        <ul role="list" className={styles.cards}>
          {pack.contacts.map((contact) => (
            <li key={contact.id} className={styles.contact}>
              <p className={styles.contactName}>
                {contact.name[locale]} <StatusBadge locale={locale} status={contact.status} />
              </p>
              <p className={styles.small}>{contact.detail[locale]}</p>
              {contact.url ? (
                <a href={contact.url} target="_blank" rel="noopener noreferrer" className={styles.link}>
                  {t("journey.act.website")}: {contact.url.replace(/^https?:\/\//, "")}
                </a>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="documents-title" className={styles.block}>
        <h2 id="documents-title" className={styles.sectionTitle}>
          {t("journey.act.documentsTitle")}
        </h2>
        <p className={styles.small}>{t("journey.act.documentsNote")}</p>
        <ul role="list" className={styles.checklist}>
          {pack.documents.map((document) => (
            <li key={document.id} className={styles.docItem}>
              <label className={styles.check}>
                <input
                  type="checkbox"
                  checked={done.has(`doc:${document.id}`)}
                  onChange={(event) => onToggle(`doc:${document.id}`, event.target.checked)}
                  aria-describedby={`doc-status-${document.id}`}
                />
                <span>{document.text[locale]}</span>
              </label>
              {/* Her tick never changes the source's status: an unverified requirement stays unverified. */}
              <p id={`doc-status-${document.id}`} className={styles.docStatus}>
                <span className={styles.docPrepared} data-prepared={done.has(`doc:${document.id}`) ? "true" : "false"}>
                  {done.has(`doc:${document.id}`) ? <Icon name="check" /> : null}
                  {done.has(`doc:${document.id}`) ? t("journey.doc.prepared") : t("journey.doc.notPrepared")}
                </span>
                <span className={styles.docOfficial}>
                  <span className={styles.docOfficialLabel}>{t("journey.doc.official")}</span>{" "}
                  <StatusBadge locale={locale} status={document.status} />
                </span>
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="answers-title" className={styles.block}>
        <h2 id="answers-title" className={styles.sectionTitle}>
          {t("journey.act.answersTitle")}
        </h2>
        <ul className={styles.notes}>
          {state.question ? <li lang={state.question.language}>{state.question.text}</li> : null}
          {pack.intake.map((question) => {
            const option = question.options.find((item) => item.id === state.details[question.id]);
            return option ? (
              <li key={question.id}>
                {question.question[locale]} <strong>{option.label[locale]}</strong>
              </li>
            ) : null;
          })}
        </ul>
      </section>

      <Notice tone="caution" title={t("summary.safetyTitle")}>
        <p>{t("summary.safety")}</p>
      </Notice>

      <div className={styles.actions}>
        <Button variant="secondary" icon="replay" onClick={onRestart}>
          {t("journey.act.restart")}
        </Button>
        <Button
          variant="secondary"
          icon="erase"
          onClick={() => {
            // Deletes what this device kept for the journey (and any saved Voice Lab answers).
            try {
              window.sessionStorage.removeItem(STORAGE_KEY);
            } catch {
              // Storage disabled: nothing was saved.
            }
            clearAllSavedAnswers();
            onRestart();
          }}
        >
          {t("summary.clear")}
        </Button>
      </div>
      <p className={styles.small}>{t("summary.clearNote")}</p>
    </>
  );
}

/** One intake question: large radio rows, and a button that reads the question aloud. */
function IntakeQuestion({
  locale,
  question,
  value,
  number,
  onChoose,
}: {
  readonly locale: Locale;
  readonly question: JourneyPack["intake"][number];
  readonly value: string | undefined;
  readonly number?: number;
  readonly onChoose: (questionId: string, optionId: string) => void;
}) {
  const t = translator(locale);
  return (
    <fieldset className={styles.question}>
      <legend className={styles.questionText}>
        {number ? <span className={styles.questionNumber}>{number}</span> : null}
        {question.question[locale]}
      </legend>
      <div className={styles.options}>
        {question.options.map((option) => (
          <label key={option.id} className={styles.option} data-selected={value === option.id ? "true" : undefined}>
            <input type="radio" name={question.id} value={option.id} checked={value === option.id} onChange={() => onChoose(question.id, option.id)} />
            <span>{option.label[locale]}</span>
          </label>
        ))}
      </div>
      <LabAction action="play" text={question.question[locale]} variant="quiet" icon="play" again={t("explain.listen")}>
        {t("journey.listenQuestion")}
      </LabAction>
    </fieldset>
  );
}

function StatusBadge({ locale, status }: { readonly locale: Locale; readonly status: "verified" | "unverified" }) {
  const t = translator(locale);
  return <Badge tone={status === "verified" ? "live" : "draft"}>{status === "verified" ? t("journey.badge.verified") : t("journey.badge.unverified")}</Badge>;
}

// ---- Facts aside ----

/**
 * Compact citations: each fact says once whether it is verified and which numbered source
 * backs it; the numbered source list gives each source's link, publisher, kind and date.
 */
function FactsAside({ pack, locale, result }: { readonly pack: JourneyPack; readonly locale: Locale; readonly result: TeachBackResponse | null }) {
  const t = translator(locale);
  const sourceNumber = (id: string) => pack.sources.findIndex((source) => source.id === id) + 1;
  const facts = pack.facts.map((fact, index) => {
    const checked = result?.results.find((item) => item.factId === fact.id && item.status !== "missing");
    return {
      number: index + 1,
      text: fact.text[locale],
      meta: [
        fact.status === "verified" ? t("journey.badge.verified") : t("journey.badge.unverified"),
        ...fact.sourceIds.map((id) => t("journey.sourceRef", { n: sourceNumber(id) })),
      ].join(" · "),
      evidence: checked
        ? {
            status: EVIDENCE[checked.status] ?? "notChecked",
            label:
              checked.status === "supported"
                ? t("evidence.supported")
                : checked.status === "contradicted"
                  ? t("evidence.contradicted")
                  : t("journey.evidence.unclear"),
          }
        : undefined,
    };
  });
  return (
    <div className={styles.aside}>
      <FactList title={t("facts.title")} facts={facts} />
      <p className={styles.small}>{t("journey.sourceDateNote")}</p>
      <h2 className={styles.asideTitle}>{t("summary.sourcesTitle")}</h2>
      <ol className={styles.sourceList}>
        {pack.sources.map((source, index) => (
          <li key={source.id} className={styles.sourceEntry}>
            <span className={styles.sourceNumber}>{t("journey.sourceRef", { n: index + 1 })}</span>
            <a href={source.url} target="_blank" rel="noopener noreferrer" className={styles.sourceLink}>
              {source.title[locale]}
            </a>
            <span className={styles.small}>
              {source.publisher[locale]} · {source.kind === "official" ? t("journey.officialSource") : t("journey.newsSource")} ·{" "}
              {t("facts.reviewedOn", { date: formatDate(locale, source.reviewedOn) })}
            </span>
          </li>
        ))}
      </ol>
      <p className={styles.small}>{t("journey.unverifiedNote")}</p>
    </div>
  );
}
