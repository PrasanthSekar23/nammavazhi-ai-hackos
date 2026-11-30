import { useEffect, useState, useSyncExternalStore, type RefObject } from "react";
import type { Locale } from "@/core/i18n/locales";
import { CAPTURE_BUSY_STATES, type VoiceSnapshot } from "@/core/voice/machine";
import type { SpeechPurpose } from "@/core/voice/speech-api";
import { BrowserCapture } from "@/browser/audio/capture";
import { BrowserPlayer } from "@/browser/audio/player";
import { HttpSpeechService } from "@/browser/speech/http-speech-service";
import { consumeStartIntent, SessionAnswerStore } from "./answer-store";
import { VoiceController } from "./controller";

export interface UseVoiceSessionOptions {
  readonly locale: Locale;
  readonly purpose: SpeechPurpose;
  /** Where this screen's confirmed answers are kept (sessionStorage key suffix); null keeps them in memory only. */
  readonly storeKey: string | null;
  /** Design preview: start in this state, without hardware. */
  readonly preview?: Partial<VoiceSnapshot>;
  /** Start recording on arrival if the user has just pressed "Start speaking". */
  readonly autoStart?: boolean;
  /** Element whose `--nv-level` drives the kolam ring. */
  readonly levelHost: RefObject<HTMLElement | null>;
  /** Screenshots: keep a fixed level instead of live updates. */
  readonly frozen?: boolean;
}

/**
 * Connects a VoiceController to React and to the page lifecycle: releases the microphone
 * and stops audio on unmount and page hide, cancels recording when the page is hidden,
 * and handles Escape (stop playback, or cancel a recording) without interfering with
 * dialogs, menus or text composition.
 */
export function useVoiceSession(options: UseVoiceSessionOptions) {
  const { locale, purpose, storeKey, preview, autoStart = false, levelHost, frozen = false } = options;
  const [controller] = useState(
    () =>
      new VoiceController({
        locale,
        purpose,
        capture: new BrowserCapture(),
        speech: new HttpSpeechService(),
        player: new BrowserPlayer(),
        store: storeKey ? new SessionAnswerStore(storeKey) : undefined,
        preview,
      }),
  );
  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);

  useEffect(() => {
    controller.attach();
    controller.restore();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") controller.interrupt();
    };
    const onPageHide = () => controller.detach();
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) controller.attach(); // restored from the back/forward cache
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
      if (document.querySelector("dialog[open]")) return; // the dialog handles its own Escape
      const { state } = controller.getSnapshot();
      if (state === "speaking") {
        event.preventDefault();
        controller.stopPlayback();
      } else if (CAPTURE_BUSY_STATES.has(state)) {
        event.preventDefault();
        controller.cancel();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onPageShow);
      document.removeEventListener("keydown", onKeyDown);
      controller.detach();
    };
  }, [controller]);

  // Live level → CSS variable, without React re-renders. Reduced motion: fewer updates.
  // The host is looked up on every update: the voice bar may appear after this mounts.
  useEffect(() => {
    if (frozen) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let last = 0;
    let written: HTMLElement | null = null;
    const off = controller.onLevel((level) => {
      const host = levelHost.current;
      if (!host) return;
      written = host;
      const now = performance.now();
      if (reduced && level > 0 && now - last < 150) return;
      last = now;
      host.style.setProperty("--nv-level", level.toFixed(3));
    });
    return () => {
      off();
      written?.style.setProperty("--nv-level", "0");
    };
  }, [controller, levelHost, frozen]);

  // "Start speaking" on the welcome screen: the tap there is the explicit action. Deferred
  // by a tick so React Strict Mode's extra mount does not consume the intent.
  useEffect(() => {
    if (!autoStart) return;
    const timer = window.setTimeout(() => {
      if (consumeStartIntent()) void controller.startRecording();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [controller, autoStart]);

  return { controller, snapshot };
}
