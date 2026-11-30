import { handleTextToSpeech } from "@/server/speech-api";

export const dynamic = "force-dynamic";

/** Text-to-speech. In mock mode the audio is a labelled demonstration sound, not speech. */
export function POST(request: Request): Promise<Response> {
  return handleTextToSpeech(request);
}
