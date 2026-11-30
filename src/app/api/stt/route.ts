import { handleSpeechToText } from "@/server/speech-api";

export const dynamic = "force-dynamic";

/** Speech-to-text. In mock mode the transcript is SIMULATED (see src/server/speech-api.ts). */
export function POST(request: Request): Promise<Response> {
  return handleSpeechToText(request);
}
