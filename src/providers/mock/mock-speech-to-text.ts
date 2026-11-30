import { ProviderInputError } from "@/core/errors";
import { MOCK_AUTO_DETECTED_LANGUAGE, MOCK_TRANSCRIPTS_BY_PURPOSE } from "@/providers/mock/fixtures";
import type {
  LanguageCode,
  SpeechToTextProvider,
  SpeechToTextRequest,
  SpeechToTextResult,
} from "@/providers/types";

type ByLanguage = Readonly<Record<"ta" | "hi" | "en", string>>;

/** Demo lines for the journey (from the active content pack): intake, then teach-back answers in order. */
export interface MockSpeechScript {
  readonly intake: ByLanguage;
  readonly teachBack: readonly ByLanguage[];
}

const LOCALE: Readonly<Record<LanguageCode, "ta" | "hi" | "en">> = { "ta-IN": "ta", "hi-IN": "hi", "en-IN": "en" };

/**
 * Returns a fixed, SIMULATED transcript per language, purpose and turn. It never inspects
 * the audio content (it only rejects empty audio) and never uses the network. Results are
 * labelled `source: "mock"`; the speech API marks them `simulated: true`.
 */
export class MockSpeechToText implements SpeechToTextProvider {
  readonly providerId = "mock-stt";
  readonly source = "mock" as const;

  constructor(private readonly script: MockSpeechScript | null = null) {}

  async transcribe(request: SpeechToTextRequest): Promise<SpeechToTextResult> {
    if (request.audio.byteLength === 0) {
      throw new ProviderInputError("Speech-to-text received empty audio.");
    }
    const language =
      request.languageHint === "auto" ? MOCK_AUTO_DETECTED_LANGUAGE : request.languageHint;
    const locale = LOCALE[language];
    const purpose = request.purpose ?? "question";
    let transcript: string;
    if (purpose === "intake" && this.script) transcript = this.script.intake[locale];
    else if (purpose === "teachback" && this.script && this.script.teachBack.length > 0) {
      const index = Math.min(request.turn ?? 0, this.script.teachBack.length - 1);
      transcript = (this.script.teachBack[index] ?? this.script.teachBack[0]!)[locale];
    } else {
      transcript = MOCK_TRANSCRIPTS_BY_PURPOSE[purpose === "teachback" ? "answer" : purpose === "intake" ? "question" : purpose][language];
    }
    return { transcript, detectedLanguage: language, providerId: this.providerId, source: this.source };
  }
}
