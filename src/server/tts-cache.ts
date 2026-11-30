import "server-only";
import { createHash } from "node:crypto";
import type { TextToSpeechResult } from "@/providers/types";

/*
 * LIVE text-to-speech results, kept in memory for this server process. The explanation and
 * corrections are fixed texts, so after the first play every replay is free and instant.
 * Only reviewed app text is synthesised; nothing user-specific is stored.
 */

const MAX_ENTRIES = 64;
const cache = new Map<string, TextToSpeechResult>();

const keyFor = (text: string, language: string) => createHash("sha256").update(`${language}\n${text.trim()}`).digest("hex");

export function cachedSpeech(text: string, language: string): TextToSpeechResult | null {
  return cache.get(keyFor(text, language)) ?? null;
}

export function rememberSpeech(text: string, language: string, result: TextToSpeechResult): void {
  if (result.source !== "live" || result.kind !== "speech") return;
  if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value as string);
  cache.set(keyFor(text, language), result);
}
