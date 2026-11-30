"use client";

import { recordStartIntent } from "@/browser/voice/answer-store";
import { Button } from "@/ui/primitives/Button";

/**
 * "Start speaking" on the welcome screen. The tap is the explicit action that allows the
 * next screen to ask for the microphone once; the link alone (reload, shared URL) does not.
 */
export function StartSpeakingButton({ href, label }: { readonly href: string; readonly label: string }) {
  return (
    <Button href={href} variant="accent" size="lg" icon="mic" onClick={() => recordStartIntent(href)}>
      {label}
    </Button>
  );
}
