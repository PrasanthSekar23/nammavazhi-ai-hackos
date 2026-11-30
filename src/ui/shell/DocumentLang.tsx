"use client";

import { useEffect } from "react";

/**
 * Sets <html lang> for the current screen. The screen's own wrapper also carries `lang`,
 * so server-rendered HTML is already correct for assistive technology; this keeps the
 * document language in step for the page title and browser features (e.g. translation).
 */
export function DocumentLang({ lang }: { readonly lang: string }) {
  useEffect(() => {
    const root = document.documentElement;
    const previous = root.lang;
    root.lang = lang;
    // Marks that client components are interactive (used by end-to-end tests).
    root.setAttribute("data-nv-hydrated", "true");
    return () => {
      root.lang = previous;
    };
  }, [lang]);
  return null;
}
