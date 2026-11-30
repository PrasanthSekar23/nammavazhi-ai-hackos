"use client";

import { useEffect } from "react";

const BAR = "[data-nv-fixed='voice-bar']";

/**
 * Keeps content clear of the sticky voice bar:
 * - `--nv-bar-clearance` on <html> is the bar's real height (it grows with long Tamil
 *   status text, large text sizes and safe areas), used by `scroll-padding-bottom`, so the
 *   browser scrolls focused or revealed content above the bar, never under it;
 * - when a focused control's row (a checkbox or radio is operated through its whole label)
 *   would still sit under the bar, the row is scrolled into view.
 */
export function BarClearance() {
  useEffect(() => {
    const root = document.documentElement;
    let observed: Element | null = null;
    const resize = new ResizeObserver(() => measure());
    function measure() {
      const bar = document.querySelector(BAR);
      if (bar !== observed) {
        if (observed) resize.unobserve(observed);
        if (bar) resize.observe(bar);
        observed = bar;
      }
      // The band around the bar (desktop padding) also covers content: measure from its top.
      let slot: Element | null = bar?.parentElement ?? null;
      while (slot && getComputedStyle(slot).display === "contents") slot = slot.parentElement;
      const height = slot ? slot.getBoundingClientRect().height : 0;
      if (bar && height > 0) root.style.setProperty("--nv-bar-clearance", `${Math.ceil(height)}px`);
      else root.style.removeProperty("--nv-bar-clearance");
    }
    // The bar appears and disappears with the screen; watch for it.
    const mutations = new MutationObserver(() => measure());
    mutations.observe(document.body, { childList: true, subtree: true });

    const onFocus = (event: FocusEvent) => {
      const target = event.target;
      const bar = document.querySelector(BAR);
      if (!(target instanceof HTMLElement) || !bar || bar.contains(target) || target.closest("dialog")) return;
      // Keyboard focus only: scrolling under a pointer between press and release would cancel
      // the click (a tapped radio would not be chosen).
      if (!target.matches(":focus-visible")) return;
      const row = (target.closest("label") as HTMLElement | null) ?? target;
      const rect = row.getBoundingClientRect();
      const barTop = bar.getBoundingClientRect().top;
      const topBar = document.querySelector("[data-nv-fixed='top-bar']")?.getBoundingClientRect().bottom ?? 0;
      if (rect.bottom > barTop || rect.top < topBar) {
        row.scrollIntoView({ block: "nearest", behavior: "instant" });
      }
    };
    document.addEventListener("focusin", onFocus);
    window.addEventListener("resize", measure);
    measure();
    return () => {
      document.removeEventListener("focusin", onFocus);
      window.removeEventListener("resize", measure);
      mutations.disconnect();
      resize.disconnect();
      root.style.removeProperty("--nv-bar-clearance");
    };
  }, []);
  return null;
}
