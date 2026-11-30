import type { Metadata } from "next";
import { ACTIVE_PACK } from "@/content";
import { isLocale } from "@/core/i18n";
import { JourneyApp } from "@/journey/JourneyApp";
import { getRuntimeConfig } from "@/server/runtime";

// Reads the provider mode on every request (mock by default; live only when configured).
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "NammaVazhi AI" };

interface HomeProps {
  readonly searchParams: Promise<Readonly<Record<string, string | string[] | undefined>>>;
}

/**
 * The NammaVazhi journey (Round 2). Tamil first: Tamil is the default language. The topic
 * comes from the active content pack; the speech mode decides whether transcripts are real
 * (Sarvam) or simulated, and every screen says which.
 */
export default async function Home({ searchParams }: HomeProps) {
  const requested = (await searchParams).lang;
  const lang = Array.isArray(requested) ? requested[0] : requested;
  const locale = isLocale(lang) ? lang : "ta";
  return <JourneyApp locale={locale} pack={ACTIVE_PACK} speechMode={getRuntimeConfig().mode} />;
}
