import { describe, expect, it } from "vitest";
import { ACTIVE_PACK } from "@/content";
import { journeyPackSchema, scopeOf } from "@/core/content/journey-pack";
import { LOCALES } from "@/core/i18n";

/*
 * Out-of-scope safeguard (final gate, 30 Nov 2026): a question about another state or
 * another scheme must never be routed into this pack's (Tamil Nadu) eligibility questions.
 */

const pack = ACTIVE_PACK;

const OTHER_REGION = [
  "My daughter is joining college in Karnataka. Is there any scholarship for her?",
  "We live in Kerala. Can my daughter get help for college fees?",
  "Is there a scheme for girls going to college in Maharashtra?",
  "Bangalore la college serra ponnukku scholarship kidaikkuma?", // Tanglish
  "Meri beti Delhi mein college jaa rahi hai, koi scholarship milegi?", // Hinglish
  "என் பொண்ணு கர்நாடகாவுல காலேஜ் சேரப்போறா. ஏதாவது உதவித்தொகை கிடைக்குமா?",
  "கேரளாவில் படிக்கும் மாணவிகளுக்கு உதவித்தொகை உண்டா?",
  "மகாராஷ்டிராவில் கல்லூரி உதவி கிடைக்குமா?",
  "मेरी बेटी महाराष्ट्र में कॉलेज जा रही है। क्या उसे कोई छात्रवृत्ति मिलेगी?",
  "कर्नाटक में लड़कियों की पढ़ाई के लिए मदद है क्या?",
  "केरल में कॉलेज की फीस के लिए सहायता?",
];

const OTHER_SCHEME = [
  "Can my daughter get the Kanyashree scholarship for college?",
  "How do I apply for the Tamil Pudhalvan scheme for my son?",
  "Is my daughter eligible for the post-matric scholarship?",
  "Pradhan Mantri scholarship for girls, how to apply?",
  "தமிழ்ப் புதல்வன் திட்டத்தில் உதவி கிடைக்குமா?",
  "सुकन्या योजना में बेटी की पढ़ाई के लिए पैसे मिलते हैं?",
];

const IN_SCOPE = [
  ...LOCALES.map((locale) => pack.demoTranscripts.intake[locale]),
  "Tell me about Pudhumai Penn.",
  "Moovalur Ramamirtham Ammaiyar scheme for my daughter's college?",
  "We are in Chennai. My daughter starts college; is there government help?",
  "Pudhumai Penn la evlo panam kidaikkum?", // Tanglish
  "Beti ke college ke liye sarkari madad milegi kya? Hum Tamil Nadu mein hain.", // Hinglish
];

describe("out-of-scope questions (another state or scheme)", () => {
  for (const question of OTHER_REGION) {
    it(`another state → otherRegion: "${question.slice(0, 40)}"`, () => {
      expect(scopeOf(pack, question)).toBe("otherRegion");
    });
  }
  for (const question of OTHER_SCHEME) {
    it(`another scheme → otherScheme: "${question.slice(0, 40)}"`, () => {
      expect(scopeOf(pack, question)).toBe("otherScheme");
    });
  }
});

describe("questions this pack covers stay in scope", () => {
  for (const question of IN_SCOPE) {
    it(`in scope: "${question.slice(0, 40)}"`, () => {
      expect(scopeOf(pack, question)).toBe("inScope");
    });
  }

  it("unrelated questions are 'unmatched' (asked to confirm, with the scope stated)", () => {
    expect(scopeOf(pack, "How do I renew my ration card?")).toBe("unmatched");
    expect(scopeOf(pack, "ரேஷன் கார்டு புதுப்பிப்பது எப்படி?")).toBe("unmatched");
  });

  it("no false matches inside other words (e.g. 'goal', 'असमर्थ')", () => {
    expect(scopeOf(pack, "Her goal is to study in college; is there help?")).toBe("inScope");
    expect(scopeOf(pack, "मैं फीस देने में असमर्थ हूँ, बेटी के कॉलेज के लिए मदद?")).toBe("inScope");
  });
});

describe("the pack declares its scope", () => {
  it("a pack without a scope is refused", () => {
    const broken = structuredClone(pack) as Partial<typeof pack>;
    delete broken.scope;
    expect(journeyPackSchema.safeParse(broken).success).toBe(false);
  });

  it("the region is named in every language", () => {
    for (const locale of LOCALES) expect(pack.scope.region[locale].length).toBeGreaterThan(0);
  });
});
