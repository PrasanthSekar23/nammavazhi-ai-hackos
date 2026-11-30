import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import { color } from "@/core/design/tokens";
import { isLocale } from "@/core/i18n/locales";
import { fontVariableClassNames } from "@/ui/theme/fonts";
import "@/ui/theme/tokens.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "NammaVazhi AI",
  description: "Voice-first Explain → Teach-Back → Act assistant (development build).",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Lets the bottom voice bar use the phone's safe area (home indicator).
  viewportFit: "cover",
  // On Android Chrome the layout shrinks when the keyboard opens, so the voice bar
  // and composer stay above it. iOS Safari is handled by useKeyboardInset.
  interactiveWidget: "resizes-content",
  themeColor: color.canvas,
};

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  // Prototype screens pass their language through src/proxy.ts; everything else is English.
  const requested = (await headers()).get("x-nv-lang");
  const lang = isLocale(requested) ? requested : "en";
  return (
    <html lang={lang} className={fontVariableClassNames}>
      <body>{children}</body>
    </html>
  );
}
