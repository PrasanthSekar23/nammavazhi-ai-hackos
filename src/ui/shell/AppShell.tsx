import Link from "next/link";
import type { ReactNode } from "react";
import { KolamMark } from "@/ui/brand/KolamMark";
import { DocumentLang } from "./DocumentLang";
import { BarClearance } from "./BarClearance";
import { KeyboardInset } from "./KeyboardInset";
import styles from "./AppShell.module.css";

export interface TopBarProps {
  readonly homeHref: string;
  readonly homeLabel: string;
  readonly wordmark: string;
  /** Journey path for flow screens; below 1024 px it replaces the wordmark. */
  readonly journey?: ReactNode;
  readonly badge?: ReactNode;
  readonly languageSwitcher?: ReactNode;
}

export function TopBar({ homeHref, homeLabel, wordmark, journey, badge, languageSwitcher }: TopBarProps) {
  return (
    <header className={styles.topBar} data-print="hide" data-nv-fixed="top-bar">
      <div className={styles.topBarInner}>
        <Link href={homeHref} className={styles.brand} aria-label={homeLabel} data-has-journey={journey ? "true" : undefined}>
          <KolamMark />
          <span className={styles.wordmark} lang="en">
            {wordmark}
          </span>
        </Link>
        {journey ? <div className={styles.journey}>{journey}</div> : <span className={styles.flex} />}
        {badge ? <div className={styles.badge}>{badge}</div> : null}
        {languageSwitcher}
      </div>
    </header>
  );
}

export interface AppShellProps {
  /** Language of the whole screen ("ta", "hi" or "en"). */
  readonly lang: string;
  readonly skipLabel: string;
  /** Prototype notice above the top bar (design preview only), as a labelled landmark. */
  readonly ribbon?: { readonly text: string; readonly label: string };
  readonly topBar: ReactNode;
  /** Reference pane: beside the main column from 1024 px, below it on smaller screens. */
  readonly aside?: ReactNode;
  readonly asideLabel?: string;
  /** Sticky voice bar: docked full-width on phones and tablets, floating in the main column on desktop. */
  readonly voiceBar?: ReactNode;
  /** Full-bleed content (no page padding or column width), e.g. the welcome screen. */
  readonly bleed?: boolean;
  readonly children: ReactNode;
}

/**
 * Page frame for flow screens. The journey path lives in the top bar at every width.
 * The voice bar is sticky at the bottom of the whole page (not of the main column), so it
 * stays reachable while reading the reference pane on a phone; on desktop the bar row
 * reuses the content grid so the bar floats over the main column only.
 */
export function AppShell({
  lang,
  skipLabel,
  ribbon,
  topBar,
  aside,
  asideLabel,
  voiceBar,
  bleed = false,
  children,
}: AppShellProps) {
  return (
    <div className={styles.shell} lang={lang}>
      <DocumentLang lang={lang} />
      <KeyboardInset />
      <BarClearance />
      <a href="#main" className={styles.skip}>
        {skipLabel}
      </a>
      {ribbon ? (
        <section className={styles.ribbon} aria-label={ribbon.label} data-print="hide">
          <p>{ribbon.text}</p>
        </section>
      ) : null}
      {topBar}
      <div className={styles.body} data-has-aside={aside ? "true" : undefined} data-bleed={bleed ? "true" : undefined}>
        <main id="main" className={styles.main} tabIndex={-1}>
          {children}
        </main>
        {aside ? (
          <aside className={styles.aside} aria-label={asideLabel}>
            {aside}
          </aside>
        ) : null}
      </div>
      {voiceBar ? (
        <div className={styles.barRow} data-has-aside={aside ? "true" : undefined}>
          <div className={styles.barSlot}>{voiceBar}</div>
        </div>
      ) : null}
    </div>
  );
}
