import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ConversationScreen } from "@/prototype/screens/ConversationScreen";
import { SummaryScreen } from "@/prototype/screens/SummaryScreen";
import { TeachBackScreen } from "@/prototype/screens/TeachBackScreen";
import { WelcomeScreen } from "@/prototype/screens/WelcomeScreen";
import { isScreen, parseOptions, screenTitle, type SearchParams } from "@/prototype/shared";
import { getRuntimeConfig } from "@/server/runtime";
import { requireDesignPreview } from "../../guard";

// Reads the runtime configuration (preview flag) on every request.
export const dynamic = "force-dynamic";

interface ScreenPageProps {
  readonly params: Promise<{ screen: string }>;
  readonly searchParams: Promise<SearchParams>;
}

/** Localised titles, so the title is read in the same voice as the page's language. */
export async function generateMetadata({ params, searchParams }: ScreenPageProps): Promise<Metadata> {
  const { screen } = await params;
  const { locale } = parseOptions(await searchParams);
  return { title: isScreen(screen) ? screenTitle(locale, screen) : "NammaVazhi AI" };
}

export default async function ScreenPage({ params, searchParams }: ScreenPageProps) {
  requireDesignPreview();
  const { screen } = await params;
  if (!isScreen(screen)) notFound();
  const options = parseOptions(await searchParams);
  // Labels the UI honestly: in mock mode transcripts are simulated and playback is a demo sound.
  const speechMode = getRuntimeConfig().mode;

  switch (screen) {
    case "welcome":
      return <WelcomeScreen options={options} />;
    case "conversation":
      return <ConversationScreen options={options} speechMode={speechMode} />;
    case "teach-back":
      return <TeachBackScreen options={options} speechMode={speechMode} />;
    case "summary":
      return <SummaryScreen options={options} speechMode={speechMode} />;
  }
}
