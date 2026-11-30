"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { LOCALES, LOCALE_INFO, type Locale } from "@/core/i18n/locales";
import { Icon } from "@/ui/primitives/Icon";
import styles from "./LanguageSwitcher.module.css";

export interface LanguageSwitcherProps {
  readonly current: Locale;
  /** Link for each language (keeps the user on the same screen and state). */
  readonly hrefs: Readonly<Record<Locale, string>>;
  /** "Language", in the current language. */
  readonly label: string;
  /** "Change language", in the current language. */
  readonly changeLabel: string;
}

/**
 * Segmented control on wider screens, disclosure menu on phones. Each language name is
 * written in its own script and tagged with its language. Names in a script other than
 * the page's use system fonts, so showing "हिन्दी" on a Tamil page does not download
 * the Devanagari web fonts.
 */
export function LanguageSwitcher({ current, hrefs, label, changeLabel }: LanguageSwitcherProps) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        // Handled here: other Escape handlers (e.g. stopping playback) skip prevented events.
        event.preventDefault();
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    // Capture phase: the menu handles Escape before page-level handlers (e.g. the voice
    // bar's "Escape cancels recording"), which skip events that are already handled.
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  const option = (locale: Locale, className: string | undefined) => {
    const info = LOCALE_INFO[locale];
    const isCurrent = locale === current;
    return (
      <Link
        href={hrefs[locale]}
        lang={locale}
        hrefLang={info.tag}
        aria-current={isCurrent ? "true" : undefined}
        className={[className, isCurrent ? undefined : styles.foreign].filter(Boolean).join(" ")}
        onClick={() => setOpen(false)}
      >
        {info.nativeName}
        {isCurrent ? <Icon name="check" className={styles.check} /> : null}
      </Link>
    );
  };

  return (
    <div
      ref={rootRef}
      className={styles.root}
      onBlur={(event) => {
        // Close the menu when keyboard focus moves outside it, so it never covers content.
        if (open && !rootRef.current?.contains(event.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <nav aria-label={label} className={styles.segmented}>
        <ul role="list" className={styles.segmentList}>
          {LOCALES.map((locale) => (
            <li key={locale}>{option(locale, styles.segment)}</li>
          ))}
        </ul>
      </nav>

      <div className={styles.menuWrap}>
        <button
          ref={buttonRef}
          type="button"
          className={styles.menuButton}
          aria-expanded={open}
          aria-controls={menuId}
          aria-label={`${changeLabel}: ${LOCALE_INFO[current].nativeName}`}
          onClick={() => setOpen((value) => !value)}
        >
          <Icon name="language" className={styles.globe} />
          <span lang={current}>{LOCALE_INFO[current].nativeName}</span>
          <Icon name="chevronDown" className={styles.chevron} />
        </button>
        <ul id={menuId} role="list" className={styles.menu} hidden={!open}>
          {LOCALES.map((locale) => (
            <li key={locale}>{option(locale, styles.menuItem)}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
