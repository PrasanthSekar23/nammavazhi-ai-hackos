import type { LanguageCode } from "@/providers/types";

/**
 * SIMULATED transcripts returned by the mock speech-to-text provider. They are fixed test
 * data chosen by language and purpose, not recognition results: the mock never listens to
 * the audio. Every response that carries them is marked `simulated: true`, and the UI
 * labels them "Simulated transcript".
 *
 * They are deliberately generic (no real scheme) and code-mixed the way people speak
 * (Tanglish, Hinglish). The question includes an amount so the critical-detail check is
 * exercised. Tamil and Hindi are drafts awaiting native-speaker review.
 */
export const MOCK_TRANSCRIPTS_BY_PURPOSE: Readonly<Record<"question" | "answer", Readonly<Record<LanguageCode, string>>>> =
  Object.freeze({
    question: Object.freeze({
      "ta-IN": "எங்க family-யோட வருஷ income சுமார் ₹2,40,000. இதுக்கு நான் apply பண்ணலாமா?",
      "hi-IN": "हमारी family की सालाना income लगभग ₹2,40,000 है। क्या इसके लिए apply किया जा सकता है?",
      "en-IN": "Our family's yearly income is about ₹2,40,000. Can I apply for this?",
    }),
    answer: Object.freeze({
      "ta-IN": "முதல்ல நான் eligible-ஆ என்று check பண்ணணும், அப்புறம் last date-க்கு முன்னாடி documents-ஓட apply பண்ணணும்.",
      "hi-IN": "मतलब पहले eligibility check करनी है, फिर last date से पहले documents के साथ apply करना है।",
      "en-IN": "So first I check that I'm eligible, then I apply with my documents before the last date.",
    }),
  });

/** The default (question) transcripts. */
export const MOCK_TRANSCRIPTS: Readonly<Record<LanguageCode, string>> = MOCK_TRANSCRIPTS_BY_PURPOSE.question;

/** Language the mock reports when asked to auto-detect. */
export const MOCK_AUTO_DETECTED_LANGUAGE: LanguageCode = "ta-IN";
