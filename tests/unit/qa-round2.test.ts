import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { encodeWav } from "@/core/audio/wav";
import { syntheticSpeechLikeTone } from "@/core/audio/synth";
import { allStepVariants, stepsFor } from "@/core/content/journey-pack";
import { evaluateByRules, mergeWithRules, readAnswerByRules, validateModelClaims } from "@/core/teachback/engine";
import { toSpeechText } from "@/core/voice/speech-text";
import { ACTIVE_PACK } from "@/content";
import { isReviewedText } from "@/server/speech-allowlist";

/*
 * Round 2 QA gate: unit-level regressions for BUG-01 (steps follow the bank answer),
 * BUG-02 (no credit for facts she did not say) and BUG-04 (amounts spoken in the language).
 */

const pack = ACTIVE_PACK;

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

// ---------------------------------------------------------------------------------------
// BUG-01
// ---------------------------------------------------------------------------------------
describe("BUG-01 the steps follow the bank-account answer", () => {
  const ids = (bank: string | undefined) => stepsFor(pack, { school: "government", course: "yes", ...(bank ? { bank } : {}) }).map((step) => step.id);

  it("has an account → verify it; never 'open one'", () => {
    expect(ids("yes")).toContain("bank-verify");
    expect(ids("yes")).not.toContain("bank-account");
    expect(ids("yes")).not.toContain("bank-clarify");
  });

  it("no account → prepare one", () => {
    expect(ids("no")).toContain("bank-account");
    expect(ids("no")).not.toContain("bank-verify");
  });

  it("not sure or unanswered → find out first (no assumption either way)", () => {
    for (const bank of ["not-sure", undefined]) {
      expect(ids(bank)).toContain("bank-clarify");
      expect(ids(bank)).not.toContain("bank-account");
      expect(ids(bank)).not.toContain("bank-verify");
    }
  });

  it("every bank option leads to exactly one bank step, and every variant can be spoken in live mode", () => {
    const bank = pack.intake.find((question) => question.id === "bank")!;
    for (const option of bank.options) {
      const bankSteps = ids(option.id).filter((id) => id.startsWith("bank-"));
      expect(bankSteps, option.id).toHaveLength(1);
    }
    for (const steps of allStepVariants(pack)) {
      for (const locale of ["ta", "hi", "en"] as const) {
        expect(isReviewedText(pack, steps.map((step) => `${step.title[locale]}. ${step.detail[locale]}`).join(" "))).toBe(true);
      }
    }
  });
});

// ---------------------------------------------------------------------------------------
// BUG-02
// ---------------------------------------------------------------------------------------
type Case = { readonly text: string; readonly verdict: "UNDERSTOOD" | "PARTIAL" | "MISUNDERSTOOD" | "UNCLEAR" };
type Variety = "ta" | "tanglish" | "hi" | "hinglish" | "en";

const MATRIX: Readonly<Record<Variety, Readonly<Record<"correct" | "incorrect" | "incomplete" | "contradictory" | "ambiguous" | "unspokenAmount", Case>>>> = {
  ta: {
    correct: { text: "அரசுப் பள்ளியில படிச்ச பொண்ணுங்களுக்கு மாசம் ஆயிரம் ரூபாய் கிடைக்கும்.", verdict: "UNDERSTOOD" },
    incorrect: { text: "பிரைவேட் ஸ்கூல் பொண்ணுங்களுக்கும் மாசம் ஆயிரம் ரூபாய் கிடைக்கும்.", verdict: "MISUNDERSTOOD" },
    incomplete: { text: "அரசுப் பள்ளியில படிச்ச பொண்ணுங்களுக்கு கிடைக்கும்.", verdict: "PARTIAL" },
    contradictory: { text: "அரசுப் பள்ளி பொண்ணுங்களுக்கு மாசம் இரண்டாயிரம் ரூபாய் கிடைக்கும்.", verdict: "MISUNDERSTOOD" },
    ambiguous: { text: "எனக்குத் தெரியல, ஒருவேளை ஸ்கூல் பொண்ணுங்களுக்கு பணம் கிடைக்கும்.", verdict: "UNCLEAR" },
    unspokenAmount: { text: "அரசுப் பள்ளியில படிச்ச ஆயிரம் பேர் விண்ணப்பிச்சாங்க.", verdict: "PARTIAL" },
  },
  tanglish: {
    correct: { text: "Government school-la padicha ponnungalukku maasam 1000 rupees kidaikkum.", verdict: "UNDERSTOOD" },
    incorrect: { text: "Private school ponnungalukkum maasam 1000 rupees kidaikkum.", verdict: "MISUNDERSTOOD" },
    incomplete: { text: "Government school ponnungalukku kidaikkum.", verdict: "PARTIAL" },
    contradictory: { text: "Government school ponnungalukku maasam 2000 rupees kidaikkum.", verdict: "MISUNDERSTOOD" },
    ambiguous: { text: "Theriyala, oruvelai school ponnungalukku panam kidaikkum.", verdict: "UNCLEAR" },
    unspokenAmount: { text: "Government school-la 1000 ponnunga apply pannanga.", verdict: "PARTIAL" },
  },
  hi: {
    correct: { text: "सरकारी स्कूल में पढ़ी लड़कियों को हर महीने एक हज़ार रुपये मिलते हैं।", verdict: "UNDERSTOOD" },
    incorrect: { text: "प्राइवेट स्कूल की लड़कियों को भी हर महीने एक हज़ार रुपये मिलते हैं।", verdict: "MISUNDERSTOOD" },
    incomplete: { text: "सरकारी स्कूल की लड़कियों को मिलता है।", verdict: "PARTIAL" },
    contradictory: { text: "सरकारी स्कूल की लड़कियों को हर महीने दो हज़ार रुपये मिलते हैं।", verdict: "MISUNDERSTOOD" },
    ambiguous: { text: "पता नहीं, शायद स्कूल की लड़कियों को पैसे मिलते हैं।", verdict: "UNCLEAR" },
    unspokenAmount: { text: "सरकारी स्कूल की एक हज़ार लड़कियों ने आवेदन किया।", verdict: "PARTIAL" },
  },
  hinglish: {
    correct: { text: "Sarkari school ki ladkiyon ko har mahine 1000 rupaye milte hain.", verdict: "UNDERSTOOD" },
    incorrect: { text: "Private school ki ladkiyon ko bhi har mahine 1000 rupaye milte hain.", verdict: "MISUNDERSTOOD" },
    incomplete: { text: "Sarkari school ki ladkiyon ko milta hai.", verdict: "PARTIAL" },
    contradictory: { text: "Sarkari school ki ladkiyon ko har mahine 2000 rupaye milte hain.", verdict: "MISUNDERSTOOD" },
    ambiguous: { text: "Pata nahi, shayad school ki ladkiyon ko paisa milta hai.", verdict: "UNCLEAR" },
    unspokenAmount: { text: "Sarkari school ki 1000 ladkiyon ne apply kiya.", verdict: "PARTIAL" },
  },
  en: {
    correct: { text: "Girls who studied in government schools get 1,000 rupees every month.", verdict: "UNDERSTOOD" },
    incorrect: { text: "Girls from private schools also get 1,000 rupees a month.", verdict: "MISUNDERSTOOD" },
    incomplete: { text: "Girls from government schools can apply.", verdict: "PARTIAL" },
    contradictory: { text: "Government school girls get 2,000 rupees a month.", verdict: "MISUNDERSTOOD" },
    ambiguous: { text: "I'm not sure, maybe school girls get some money.", verdict: "UNCLEAR" },
    unspokenAmount: { text: "A thousand girls from government schools applied.", verdict: "PARTIAL" },
  },
};

describe("BUG-02 the teach-back credits only what she said", () => {
  const factIds = new Set(pack.facts.map((fact) => fact.id));
  for (const [variety, cases] of Object.entries(MATRIX)) {
    for (const [kind, { text, verdict }] of Object.entries(cases)) {
      it(`${variety} / ${kind} → ${verdict}`, () => {
        const evaluation = evaluateByRules(pack, text);
        expect(evaluation.verdict).toBe(verdict);
        // Evidence ids are real pack facts, and every quote is her own words.
        for (const result of evaluation.results) {
          expect(factIds.has(result.factId), result.factId).toBe(true);
          if (result.quote) expect(text).toContain(result.quote);
        }
        if (kind === "unspokenAmount" || kind === "incomplete") {
          expect(evaluation.results.find((item) => item.checkpointId === "amount")?.status).toBe("missing");
        }
      });
    }
  }

  it("a model cannot add understanding she did not state (claim without the fact is rejected)", () => {
    const answer = MATRIX.en.incomplete.text;
    const { results, rejected } = validateModelClaims(pack, answer, [
      { checkpointId: "school-type", status: "supported", quote: "Girls from government schools can apply" },
      // The answer never mentions money: an invented quote, and an off-topic one.
      { checkpointId: "amount", status: "supported", quote: "1,000 rupees a month" },
      { checkpointId: "amount", status: "supported", quote: "can apply" },
      { checkpointId: "not-a-checkpoint", status: "supported", quote: "Girls" },
    ]);
    expect(rejected).toBe(3);
    const merged = mergeWithRules(results, readAnswerByRules(pack, answer)).results;
    expect(merged.find((item) => item.checkpointId === "amount")?.status).toBe("missing");
  });

  it("the intake answers are not evidence: the evaluator only ever sees the answer text", () => {
    // evaluateByRules takes the pack and her words, nothing else; a bare "yes" (an intake
    // answer) says nothing about any checkpoint.
    expect(evaluateByRules.length).toBe(2);
    expect(evaluateByRules(pack, "Yes. Government school. Yes, she has a bank account.").verdict).not.toBe("UNDERSTOOD");
  });

  it("the demonstration answers still give the expected verdicts", () => {
    for (const locale of ["ta", "hi", "en"] as const) {
      expect(evaluateByRules(pack, pack.demoTranscripts.teachBack[0]![locale]).verdict).toBe("MISUNDERSTOOD");
      expect(evaluateByRules(pack, pack.demoTranscripts.teachBack[1]![locale]).verdict).toBe("UNDERSTOOD");
    }
  });
});

// ---------------------------------------------------------------------------------------
// BUG-04
// ---------------------------------------------------------------------------------------
describe("BUG-04 amounts are spoken in the sentence's language", () => {
  it("Tamil: ₹1,000 → ஆயிரம் ரூபாய்", () => {
    expect(toSpeechText("மாதம் ₹1,000 நேரடியாக", "ta")).toBe("மாதம் ஆயிரம் ரூபாய் நேரடியாக");
    expect(toSpeechText("₹1000.", "ta")).toBe("ஆயிரம் ரூபாய்.");
    expect(toSpeechText("₹ 1,000,", "ta")).toBe("ஆயிரம் ரூபாய்,");
  });

  it("Hindi and English", () => {
    expect(toSpeechText("हर महीने ₹1,000 सीधे", "hi")).toBe("हर महीने एक हज़ार रुपये सीधे");
    expect(toSpeechText("₹1,000 every month", "en")).toBe("one thousand rupees every month");
  });

  it("other amounts keep their digits with the local word for rupees; other text is untouched", () => {
    expect(toSpeechText("₹1,250 மட்டும்", "ta")).toBe("1250 ரூபாய் மட்டும்");
    expect(toSpeechText("Rs. 3,00,000", "en")).toBe("300000 rupees");
    expect(toSpeechText("வகுப்பு 6 முதல் 12 வரை", "ta")).toBe("வகுப்பு 6 முதல் 12 வரை");
  });

  it("no reviewed Tamil text keeps a ₹ sign once prepared for speech", () => {
    const texts = [pack.explanation.map((segment) => segment.text.ta).join(" "), ...pack.facts.map((fact) => fact.text.ta)];
    for (const text of texts) expect(toSpeechText(text, "ta")).not.toContain("₹");
  });
});

describe("BUG-04/06 /api/tts sends the normalised text to the provider and reports timing (live, mocked network)", () => {
  it("submits 'ஆயிரம் ரூபாய்' to Sarvam, caches by the original text, and sets Server-Timing", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "nv-qa-"));
    try {
      vi.spyOn(process, "cwd").mockReturnValue(dir); // the ledger goes to a temp dir, never the real one
      vi.stubEnv("NAMMAVAZHI_PROVIDER_MODE", "live");
      vi.stubEnv("NAMMAVAZHI_SARVAM_API_KEY", "unit-test-placeholder-not-a-key");
      const wav = encodeWav(syntheticSpeechLikeTone(0.4));
      const sent: string[] = [];
      vi.stubGlobal(
        "fetch",
        vi.fn(async (_url: string, init: RequestInit) => {
          sent.push(JSON.parse(String(init.body)).text);
          return Response.json({ audios: [Buffer.from(wav).toString("base64")], request_id: "t" });
        }),
      );
      const { POST: tts } = await import("@/app/api/tts/route");
      const text = pack.facts.find((fact) => fact.id === "amount")!.text.ta;
      expect(text).toContain("₹1,000");
      const request = () => {
        const body = JSON.stringify({ text, language: "ta-IN" });
        return new Request("http://127.0.0.1/api/tts", {
          method: "POST",
          body,
          headers: { "content-type": "application/json", "content-length": String(new TextEncoder().encode(body).byteLength) },
        });
      };
      const first = await tts(request());
      expect(first.status).toBe(200);
      expect(sent).toHaveLength(1);
      expect(sent[0]).toContain("ஆயிரம் ரூபாய்");
      expect(sent[0]).not.toContain("₹");
      expect(first.headers.get("server-timing")).toMatch(/provider;dur=\d+.*total;dur=\d+/);
      // The replay is served from the cache: no second provider call.
      const replay = await tts(request());
      expect(replay.status).toBe(200);
      expect(sent).toHaveLength(1);
      expect(replay.headers.get("server-timing")).toMatch(/cache;desc=hit/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
