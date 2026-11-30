import { demonstrationChime } from "@/core/audio/synth";
import { encodeWav } from "@/core/audio/wav";
import { ProviderInputError } from "@/core/errors";
import { TTS_MAX_CHARACTERS } from "@/core/voice/speech-api";
import type {
  TextToSpeechProvider,
  TextToSpeechRequest,
  TextToSpeechResult,
} from "@/providers/types";

/** Mirrors the provider's documented REST limit, so oversize text is caught before going live. */
export { TTS_MAX_CHARACTERS };

/**
 * Returns a locally generated DEMONSTRATION SOUND (a short chime whose length follows the
 * text length), never speech and never silence. Results are labelled `source: "mock"` and
 * `kind: "demonstrationTone"`, and the UI says "demo sound, not speech". Deterministic;
 * never uses the network.
 */
export class MockTextToSpeech implements TextToSpeechProvider {
  readonly providerId = "mock-tts";
  readonly source = "mock" as const;

  async synthesize(request: TextToSpeechRequest): Promise<TextToSpeechResult> {
    if (request.text.trim() === "") {
      throw new ProviderInputError("Text-to-speech received empty text.");
    }
    if (request.text.length > TTS_MAX_CHARACTERS) {
      throw new ProviderInputError(`Text-to-speech accepts at most ${TTS_MAX_CHARACTERS} characters.`);
    }
    return {
      audio: encodeWav(demonstrationChime(request.text.trim().length)),
      mimeType: "audio/wav",
      kind: "demonstrationTone",
      providerId: this.providerId,
      source: this.source,
    };
  }
}
