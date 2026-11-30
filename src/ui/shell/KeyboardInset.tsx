"use client";

import { useEffect } from "react";

const OPEN_THRESHOLD_PX = 80;

/**
 * Tracks the on-screen keyboard through the Visual Viewport API. iOS Safari overlays the
 * keyboard without resizing the page, so the sticky voice bar is lifted by
 * `--nv-keyboard-inset`. Android Chrome resizes the page instead (interactive-widget),
 * which makes the inset zero. Also sets `data-keyboard-open` on <html>.
 */
export function KeyboardInset() {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const root = document.documentElement;
    const update = () => {
      const inset = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      root.style.setProperty("--nv-keyboard-inset", `${Math.round(inset)}px`);
      root.toggleAttribute("data-keyboard-open", inset > OPEN_THRESHOLD_PX);
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      root.style.removeProperty("--nv-keyboard-inset");
      root.removeAttribute("data-keyboard-open");
    };
  }, []);
  return null;
}
