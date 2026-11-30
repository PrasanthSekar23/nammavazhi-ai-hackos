import type { ContentPack, Localized } from "@/core/content/content-pack";
import type { EvidenceItem, Verdict } from "@/core/teachback/types";

/*
 * FICTIONAL SAMPLE CONTENT for design review only.
 *
 * "College Support Scheme" does not exist. It is invented so the prototypes show
 * realistic text lengths in Tamil, Hindi and English without presenting unverified facts
 * about a real scheme. Tamil and Hindi are drafts awaiting native-speaker review.
 * Nothing here is used outside the /design preview.
 */

export const SAMPLE_PACK: ContentPack = {
  id: "sample-college-support",
  sample: true,
  topic: {
    en: "College Support Scheme",
    ta: "கல்லூரி உதவித் திட்டம்",
    hi: "कॉलेज सहायता योजना",
  },
  summary: {
    en: "A fictional scheme used to review the design: monthly support for students who move from a government school to college.",
    ta: "வடிவமைப்பை மதிப்பாய்வு செய்யப் பயன்படும் கற்பனைத் திட்டம்: அரசுப் பள்ளியிலிருந்து கல்லூரிக்குச் செல்லும் மாணவர்களுக்கு மாதாந்திர உதவி.",
    hi: "डिज़ाइन की समीक्षा के लिए बनाई गई एक काल्पनिक योजना: सरकारी स्कूल से कॉलेज जाने वाले विद्यार्थियों के लिए हर महीने की सहायता।",
  },
  sources: [
    {
      id: "guidelines",
      title: {
        en: "Scheme guidelines (fictional sample)",
        ta: "திட்ட வழிகாட்டுதல்கள் (கற்பனை மாதிரி)",
        hi: "योजना दिशानिर्देश (काल्पनिक नमूना)",
      },
      publisher: { en: "Sample Department of Education", ta: "மாதிரி கல்வித் துறை", hi: "नमूना शिक्षा विभाग" },
      reviewedOn: "2026-11-20",
    },
    {
      id: "faq",
      title: {
        en: "Frequently asked questions (fictional sample)",
        ta: "அடிக்கடி கேட்கப்படும் கேள்விகள் (கற்பனை மாதிரி)",
        hi: "अक्सर पूछे जाने वाले प्रश्न (काल्पनिक नमूना)",
      },
      publisher: { en: "Sample scheme helpdesk", ta: "மாதிரித் திட்ட உதவி மையம்", hi: "नमूना योजना हेल्पडेस्क" },
      reviewedOn: "2026-11-18",
    },
  ],
  facts: [
    {
      id: "eligibility",
      sourceId: "guidelines",
      text: {
        en: "Students who finished class 12 in a government school and join a recognised college can apply.",
        ta: "அரசுப் பள்ளியில் 12ஆம் வகுப்பை முடித்து, அங்கீகரிக்கப்பட்ட கல்லூரியில் சேரும் மாணவர்கள் விண்ணப்பிக்கலாம்.",
        hi: "जिन विद्यार्थियों ने सरकारी स्कूल से 12वीं कक्षा पूरी की है और किसी मान्यता प्राप्त कॉलेज में प्रवेश लिया है, वे आवेदन कर सकते हैं।",
      },
    },
    {
      id: "payment",
      sourceId: "guidelines",
      text: {
        en: "Support of ₹1,200 is paid every month directly into the student's own bank account.",
        ta: "ஒவ்வொரு மாதமும் ₹1,200 உதவித்தொகை மாணவரின் சொந்த வங்கிக் கணக்கில் நேரடியாகச் செலுத்தப்படும்.",
        hi: "हर महीने ₹1,200 की सहायता राशि सीधे विद्यार्थी के अपने बैंक खाते में भेजी जाती है।",
      },
    },
    {
      id: "apply",
      sourceId: "faq",
      text: {
        en: "Apply through your college's scheme coordinator with your class 12 mark sheet and bank passbook.",
        ta: "உங்கள் 12ஆம் வகுப்பு மதிப்பெண் சான்றிதழ், வங்கிக் கணக்குப் புத்தகத்துடன் கல்லூரியின் திட்ட ஒருங்கிணைப்பாளர் மூலம் விண்ணப்பிக்கவும்.",
        hi: "अपनी 12वीं की अंकसूची और बैंक पासबुक के साथ अपने कॉलेज के योजना समन्वयक के माध्यम से आवेदन करें।",
      },
    },
  ],
  steps: [
    {
      id: "check-eligibility",
      sourceId: "guidelines",
      title: { en: "Check that you are eligible", ta: "நீங்கள் தகுதியானவரா என்று சரிபாருங்கள்", hi: "जाँचें कि आप पात्र हैं" },
      detail: {
        en: "You need to have finished class 12 in a government school and joined a recognised college.",
        ta: "அரசுப் பள்ளியில் 12ஆம் வகுப்பை முடித்து, அங்கீகரிக்கப்பட்ட கல்லூரியில் சேர்ந்திருக்க வேண்டும்.",
        hi: "आपको सरकारी स्कूल से 12वीं पूरी करके किसी मान्यता प्राप्त कॉलेज में प्रवेश लेना होगा।",
      },
    },
    {
      id: "documents",
      sourceId: "faq",
      title: { en: "Keep your documents ready", ta: "ஆவணங்களைத் தயாராக வைத்திருங்கள்", hi: "अपने दस्तावेज़ तैयार रखें" },
      detail: {
        en: "Your class 12 mark sheet and the passbook of a bank account in your own name.",
        ta: "உங்கள் 12ஆம் வகுப்பு மதிப்பெண் சான்றிதழ், உங்கள் பெயரில் உள்ள வங்கிக் கணக்குப் புத்தகம்.",
        hi: "आपकी 12वीं की अंकसूची और आपके अपने नाम के बैंक खाते की पासबुक।",
      },
    },
    {
      id: "coordinator",
      sourceId: "faq",
      title: {
        en: "Meet your college's scheme coordinator",
        ta: "கல்லூரியின் திட்ட ஒருங்கிணைப்பாளரைச் சந்தியுங்கள்",
        hi: "अपने कॉलेज के योजना समन्वयक से मिलें",
      },
      detail: {
        en: "They will help you fill in the application.",
        ta: "விண்ணப்பத்தை நிரப்ப அவர் உதவுவார்.",
        hi: "वे आवेदन भरने में आपकी मदद करेंगे।",
      },
    },
  ],
};

/** Label shown next to the topic wherever it appears. */
export const SAMPLE_LABEL: Localized = { en: "Fictional sample", ta: "கற்பனை மாதிரி", hi: "काल्पनिक नमूना" };

/** What the user asked (confirmed transcript), in each language. */
export const SAMPLE_QUESTION: Localized = {
  en: "Tell me about the College Support Scheme.",
  ta: "கல்லூரி உதவித் திட்டம் பற்றிச் சொல்லுங்கள்.",
  hi: "कॉलेज सहायता योजना के बारे में बताइए।",
};

/**
 * Raw speech-to-text output shown in the "Is this what you said?" check. The Tamil and
 * Hindi samples are code-mixed the way people actually speak (Tanglish, Hinglish): the
 * language's own script with English words in Latin letters.
 */
export const SAMPLE_HEARD: Readonly<Record<keyof Localized, { readonly text: string; readonly lang: string }>> = {
  en: { text: "Tell me about the college support scheme", lang: "en" },
  ta: { text: "college support scheme பற்றி கொஞ்சம் சொல்லுங்க", lang: "ta" },
  hi: { text: "college की support scheme के बारे में बताओ", lang: "hi" },
};

/** The assistant's explanation, as sentences tied to fact numbers. */
export const SAMPLE_EXPLANATION: Readonly<Record<keyof Localized, readonly { text: string; fact?: number }[]>> = {
  en: [
    {
      text: "This is a fictional scheme used to review the design. It gives monthly support to students who move from a government school to college.",
      fact: 1,
    },
    { text: "The money goes straight into the student's own bank account every month.", fact: 2 },
    { text: "To apply, you speak to the scheme coordinator at your college.", fact: 3 },
  ],
  ta: [
    {
      text: "இது வடிவமைப்பை மதிப்பாய்வு செய்யப் பயன்படும் ஒரு கற்பனைத் திட்டம். அரசுப் பள்ளியிலிருந்து கல்லூரிக்குச் செல்லும் மாணவர்களுக்கு மாதந்தோறும் உதவி வழங்குகிறது.",
      fact: 1,
    },
    { text: "இந்தத் தொகை ஒவ்வொரு மாதமும் மாணவரின் சொந்த வங்கிக் கணக்கில் நேரடியாகச் சேரும்.", fact: 2 },
    { text: "விண்ணப்பிக்க, உங்கள் கல்லூரியின் திட்ட ஒருங்கிணைப்பாளரிடம் பேசுங்கள்.", fact: 3 },
  ],
  hi: [
    {
      text: "यह डिज़ाइन की समीक्षा के लिए बनाई गई एक काल्पनिक योजना है। यह सरकारी स्कूल से कॉलेज जाने वाले विद्यार्थियों को हर महीने सहायता देती है।",
      fact: 1,
    },
    { text: "यह राशि हर महीने सीधे विद्यार्थी के अपने बैंक खाते में आती है।", fact: 2 },
    { text: "आवेदन करने के लिए अपने कॉलेज के योजना समन्वयक से बात करें।", fact: 3 },
  ],
};

export const SAMPLE_TEACH_QUESTION: Localized = {
  en: "Who can get this support, and how is it paid?",
  ta: "இந்த உதவியை யார் பெறலாம், அது எப்படி வழங்கப்படுகிறது?",
  hi: "यह सहायता किसे मिल सकती है, और यह कैसे दी जाती है?",
};

export interface SampleTeachBack {
  readonly answer: Localized;
  readonly evidence: readonly EvidenceItem[];
  readonly followUp?: Localized;
  /** For MISUNDERSTOOD: the incorrect claim, quoted from the answer. */
  readonly incorrectClaim?: Localized;
  readonly correctedFactId?: string;
}

/** One illustrative answer per verdict. Labels come from the UI catalogue. */
export const SAMPLE_TEACH_BACK: Readonly<Record<Verdict, SampleTeachBack>> = {
  UNDERSTOOD: {
    answer: {
      en: "Students from government schools who join college get ₹1,200 every month in their own bank account.",
      ta: "அரசுப் பள்ளியில் படித்துக் கல்லூரியில் சேரும் மாணவர்களுக்கு மாதம் ₹1,200 அவர்களின் சொந்த வங்கிக் கணக்கில் வரும்.",
      hi: "सरकारी स्कूल से पढ़कर कॉलेज जाने वाले विद्यार्थियों को हर महीने ₹1,200 उनके अपने बैंक खाते में मिलते हैं।",
    },
    evidence: [
      { factId: "eligibility", status: "supported" },
      { factId: "payment", status: "supported" },
    ],
  },
  PARTIAL: {
    answer: {
      en: "The money comes into my own bank account every month.",
      ta: "பணம் ஒவ்வொரு மாதமும் என் சொந்த வங்கிக் கணக்கில் வரும்.",
      hi: "पैसा हर महीने मेरे अपने बैंक खाते में आता है।",
    },
    evidence: [
      { factId: "payment", status: "supported" },
      { factId: "eligibility", status: "missing" },
    ],
    followUp: { en: "Who can apply?", ta: "யார் விண்ணப்பிக்கலாம்?", hi: "कौन आवेदन कर सकता है?" },
  },
  MISUNDERSTOOD: {
    answer: {
      en: "Students from government schools can get it. It is paid once a year in cash.",
      ta: "அரசுப் பள்ளி மாணவர்கள் இதைப் பெறலாம். வருடத்திற்கு ஒருமுறை ரொக்கமாகக் கொடுப்பார்கள்.",
      hi: "सरकारी स्कूल के विद्यार्थी इसे पा सकते हैं। यह साल में एक बार नकद दिया जाता है।",
    },
    evidence: [
      { factId: "eligibility", status: "supported" },
      { factId: "payment", status: "contradicted" },
    ],
    incorrectClaim: {
      en: "It is paid once a year in cash.",
      ta: "வருடத்திற்கு ஒருமுறை ரொக்கமாகக் கொடுப்பார்கள்.",
      hi: "यह साल में एक बार नकद दिया जाता है।",
    },
    correctedFactId: "payment",
  },
  UNCLEAR: {
    answer: {
      en: "The scheme… I think it's… maybe the college…",
      ta: "அந்தத் திட்டம்… எனக்குத் தோணுது… ஒருவேளை கல்லூரி…",
      hi: "वो योजना… मुझे लगता है… शायद कॉलेज…",
    },
    evidence: [
      { factId: "eligibility", status: "notChecked" },
      { factId: "payment", status: "notChecked" },
    ],
  },
};
