import type { JourneyPack } from "@/core/content/journey-pack";

/*
 * Pudhumai Penn (Moovalur Ramamirtham Ammaiyar Higher Education Assurance Scheme), Tamil
 * Nadu. Written during Round 2 (2026-11-27) from the sources below.
 *
 * - "verified" facts rest on the official TN DIPR Press Release No. 1513 (29 July 2023).
 *   Rules may have changed since; the UI shows the source and its date.
 * - "unverified" items come from news reports or third-party sites only, and the UI labels
 *   them as such. No helpline number is given: none could be confirmed.
 * - Tamil and Hindi are drafts awaiting native-speaker review.
 */

const PR1513 = "tn-dipr-pr-1513";
const NEWS_AIDED = "dtnext-aided-2024";
const NEWS_AMOUNT_2026 = "dtnext-amount-2026";

/**
 * The amount counts as stated only when "1,000 / one thousand" comes with rupees or "a
 * month" nearby (same sentence): "ஆயிரம் பேர்" (a thousand people) says nothing about money.
 */
function amountSupports(): string[] {
  const amount = "(?:(?<![\\d,])1,?000(?![\\d,])|one thousand|aayiram|ayiram|ek hazaa?r|ஆயிரம்|एक हज़ार|एक हजार|हज़ार|हजार)";
  const unit =
    "(?:₹|\\brs\\b|rupee|rupay|ரூபாய்|ரூ|रुपये|रुपए|रुपया|month|maasam|masam|maatham|mahin|மாசம்|மாதம்|மாதா|महीने|महीना|मासिक)";
  return [`${unit}[^.!?।]{0,25}${amount}`, `${amount}[^.!?।]{0,25}${unit}`];
}

export const pudhumaiPenn: JourneyPack = {
  id: "pudhumai-penn",
  topic: {
    en: "Pudhumai Penn",
    ta: "புதுமைப் பெண் திட்டம்",
    hi: "पुदुमई पेन योजना",
  },
  summary: {
    en: "₹1,000 a month for girls from government schools who go on to college, paid into their own bank account.",
    ta: "அரசுப் பள்ளியில் படித்து உயர்கல்விக்குச் செல்லும் மாணவிகளுக்கு, அவர்களின் சொந்த வங்கிக் கணக்கில் மாதம் ₹1,000.",
    hi: "सरकारी स्कूल से पढ़कर कॉलेज जाने वाली छात्राओं के लिए हर महीने ₹1,000, सीधे उनके अपने बैंक खाते में।",
  },
  intentCues: [
    "scholarship|education|college|study|studies|fees|assistance|help|daughter|girl|pudhumai",
    "உதவி|உதவித்தொகை|படிப்பு|படிக்க|காலேஜ்|கல்லூரி|பொண்ணு|மகள்|பெண்|ஸ்காலர்ஷிப்|புதுமை",
    "पढ़ाई|कॉलेज|बेटी|लड़की|छात्रवृत्ति|स्कॉलरशिप|सहायता|मदद|पुदुमई",
  ],
  // Other states and schemes are out of scope: no Tamil Nadu eligibility advice for them.
  scope: {
    region: { en: "Tamil Nadu", ta: "தமிழ்நாடு", hi: "तमिलनाडु" },
    otherRegionCues: [
      "\\b(?:karnataka|kerala|maharashtra|andhra|telangana|puducherry|pondicherry|pondy|delhi|gujarat|bihar|odisha|orissa|bengal|goa|punjab|rajasthan|uttar pradesh|madhya pradesh|assam|haryana|jharkhand|chhattisgarh|himachal|uttarakhand|kashmir|ladakh|sikkim|manipur|meghalaya|mizoram|nagaland|tripura|arunachal|chandigarh|lakshadweep|andaman|bengaluru|bangalore|mumbai|hyderabad|kochi|cochin|kolkata|pune)\\b",
      // Tamil: stems, so inflected forms match ("கர்நாடகாவுல", "கேரளாவில்").
      "கர்நாடக|கேரள|மகாராஷ்டிர|ஆந்திர|தெலங்கான|தெலுங்கான|புதுச்சேரி|பாண்டிச்சேரி|டெல்லி|தில்லி|குஜராத்|பீகார்|ஒடிசா|ஒரிசா|வங்காள|கோவா|பஞ்சாப்|ராஜஸ்தான்|பிரதேச|அசாம்|அஸ்ஸாம்|ஹரியான|ஜார்க்கண்ட்|சத்தீஸ்கர்|இமாச்சல|உத்தராகண்ட்|காஷ்மீர்|பெங்களூர|மும்பை|ஹைதராபாத்|கொச்சி|கொல்கத்தா",
      "(?<![\\p{L}\\p{M}])(?:कर्नाटक|केरल|महाराष्ट्र|आंध्र|तेलंगाना|पुडुचेरी|पांडिचेरी|दिल्ली|गुजरात|बिहार|ओडिशा|उड़ीसा|बंगाल|गोवा|पंजाब|राजस्थान|उत्तर प्रदेश|मध्य प्रदेश|असम|हरियाणा|झारखंड|छत्तीसगढ़|हिमाचल|उत्तराखंड|कश्मीर|बेंगलुरु|बंगलौर|मुंबई|हैदराबाद|कोच्चि|कोलकाता)(?![\\p{L}\\p{M}])",
    ],
    otherSchemeCues: [
      "\\b(?:kanyashree|kanya shree|ladli|ladki bahin|sukanya|beti bachao|vidyasiri|vidya ?lakshmi|post[- ]?matric|pre[- ]?matric|national scholarship|nsp|pm[- ]?usp|pragati|saksham|pradhan mantri|tamil pudhalvan|tamil puthalvan|thamizh pudhalvan|naan mudhalvan)\\b",
      "தமிழ்ப் புதல்வன்|தமிழ் புதல்வன்|நான் முதல்வன்|கன்யாஸ்ரீ|சுகன்யா|போஸ்ட் மெட்ரிக்|பிரதமர்",
      "(?<![\\p{L}\\p{M}])(?:कन्याश्री|लाडली|लाडकी बहिण|सुकन्या|बेटी बचाओ|पोस्ट मैट्रिक|राष्ट्रीय छात्रवृत्ति|प्रधानमंत्री|प्रधान मंत्री)(?![\\p{L}\\p{M}])",
    ],
  },
  sources: [
    {
      id: PR1513,
      title: {
        en: "Press Release No. 1513: Pudhumai Penn scheme",
        ta: "செய்தி வெளியீடு எண் 1513: புதுமைப் பெண் திட்டம்",
        hi: "प्रेस विज्ञप्ति संख्या 1513: पुदुमई पेन योजना",
      },
      publisher: {
        en: "Government of Tamil Nadu, DIPR (29 July 2023)",
        ta: "தமிழ்நாடு அரசு, செய்தி மக்கள் தொடர்புத் துறை (29 ஜூலை 2023)",
        hi: "तमिलनाडु सरकार, DIPR (29 जुलाई 2023)",
      },
      url: "https://cms.tn.gov.in/cms_migrated/document/press_release/pr290723_e_1513.pdf",
      reviewedOn: "2026-11-27",
      kind: "official",
    },
    {
      id: NEWS_AIDED,
      title: {
        en: "Budget extends the scheme to Tamil-medium aided schools",
        ta: "தமிழ் வழி உதவிபெறும் பள்ளிகளுக்கும் திட்டம் நீட்டிப்பு",
        hi: "तमिल माध्यम सहायता प्राप्त स्कूलों तक योजना का विस्तार",
      },
      publisher: { en: "DT Next (15 March 2024)", ta: "DT Next (15 மார்ச் 2024)", hi: "DT Next (15 मार्च 2024)" },
      url: "https://www.dtnext.in/news/tamilnadu/tn-allocated-additional-rs-35-cr-for-moovalur-ramamirtham-ammaiyar-pudhumai-penn-scheme-774174",
      reviewedOn: "2026-11-27",
      kind: "news",
    },
    {
      id: NEWS_AMOUNT_2026,
      title: {
        en: "₹1,000 assistance credited under the scheme",
        ta: "திட்டத்தின் கீழ் ₹1,000 உதவி வரவு",
        hi: "योजना के तहत ₹1,000 की सहायता जमा",
      },
      publisher: { en: "DT Next (14 May 2026)", ta: "DT Next (14 மே 2026)", hi: "DT Next (14 मई 2026)" },
      url: "https://www.dtnext.in/amp/story/news/tamilnadu/rs-1000-assistance-credited-under-pudhumaipen-tamil-pudhalvan-schemes",
      reviewedOn: "2026-11-27",
      kind: "news",
    },
  ],
  facts: [
    {
      id: "eligibility-government",
      sourceIds: [PR1513],
      status: "verified",
      text: {
        en: "Girls who studied from class 6 to 12 in a government school in Tamil Nadu can get it when they join higher education.",
        ta: "தமிழ்நாட்டில் அரசுப் பள்ளியில் 6 முதல் 12ஆம் வகுப்பு வரை படித்த மாணவிகள் உயர்கல்வியில் சேரும்போது இதைப் பெறலாம்.",
        hi: "जिन छात्राओं ने तमिलनाडु के सरकारी स्कूल में कक्षा 6 से 12 तक पढ़ाई की है, वे उच्च शिक्षा में दाख़िला लेने पर इसे पा सकती हैं।",
      },
    },
    {
      id: "amount",
      sourceIds: [PR1513, NEWS_AMOUNT_2026],
      status: "verified",
      text: {
        en: "She gets ₹1,000 every month, paid directly into her own bank account.",
        ta: "மாதம் ₹1,000 நேரடியாக மாணவியின் சொந்த வங்கிக் கணக்கில் செலுத்தப்படும்.",
        hi: "हर महीने ₹1,000 सीधे छात्रा के अपने बैंक खाते में भेजे जाते हैं।",
      },
    },
    {
      id: "duration",
      sourceIds: [PR1513],
      status: "verified",
      text: {
        en: "It is paid until she completes her first degree, diploma or ITI course without a break.",
        ta: "முதல் பட்டப்படிப்பு, டிப்ளமோ அல்லது ஐடிஐ படிப்பை இடைநிற்றல் இன்றி முடிக்கும் வரை இது வழங்கப்படும்.",
        hi: "यह पहली डिग्री, डिप्लोमा या ITI की पढ़ाई बिना रुकावट पूरी होने तक मिलता है।",
      },
    },
    {
      id: "private-not-eligible",
      sourceIds: [PR1513],
      status: "verified",
      text: {
        en: "Girls who studied in private schools are not eligible. The exception: classes 6 to 8 in a private school under the RTE quota, then classes 9 to 12 in a government school.",
        ta: "தனியார் பள்ளியில் படித்த மாணவிகள் தகுதி பெற மாட்டார்கள். விதிவிலக்கு: RTE ஒதுக்கீட்டில் 6 முதல் 8 வரை தனியார் பள்ளியிலும், 9 முதல் 12 வரை அரசுப் பள்ளியிலும் படித்தவர்கள்.",
        hi: "निजी स्कूल में पढ़ी छात्राएँ पात्र नहीं हैं। अपवाद: RTE कोटे के तहत कक्षा 6 से 8 निजी स्कूल में और कक्षा 9 से 12 सरकारी स्कूल में पढ़ाई।",
      },
    },
    {
      id: "aided-tamil-medium",
      sourceIds: [NEWS_AIDED],
      status: "unverified",
      text: {
        en: "Since 2024, girls who studied in Tamil medium in government-aided schools are reported to be included. We could not confirm this from an official order.",
        ta: "2024 முதல், அரசு உதவிபெறும் பள்ளிகளில் தமிழ் வழியில் படித்த மாணவிகளும் சேர்க்கப்பட்டதாகச் செய்திகள் கூறுகின்றன. அதிகாரப்பூர்வ அரசாணையில் இதை உறுதிசெய்ய முடியவில்லை.",
        hi: "ख़बरों के अनुसार 2024 से सरकारी सहायता प्राप्त स्कूलों में तमिल माध्यम से पढ़ी छात्राएँ भी शामिल हैं। किसी आधिकारिक आदेश से इसकी पुष्टि नहीं हो सकी।",
      },
    },
    {
      id: "other-scholarships",
      sourceIds: [PR1513],
      status: "verified",
      text: {
        en: "She can get it alongside any other scholarship, and the official rules list no family income limit.",
        ta: "வேறு கல்வி உதவித்தொகை பெற்றாலும் இதைப் பெறலாம்; அதிகாரப்பூர்வ விதிகளில் குடும்ப வருமான வரம்பு எதுவும் இல்லை.",
        hi: "दूसरी छात्रवृत्ति के साथ भी यह मिल सकती है, और आधिकारिक नियमों में परिवार की आय की कोई सीमा नहीं दी गई है।",
      },
    },
    {
      id: "apply-nodal",
      sourceIds: [PR1513],
      status: "verified",
      text: {
        en: "She applies through the nodal officer at her college. Distance-education courses are not eligible.",
        ta: "மாணவி தன் கல்லூரியின் பொறுப்பு அலுவலர் (நோடல் அலுவலர்) மூலம் விண்ணப்பிக்கிறார். தொலைதூரக் கல்வி தகுதி பெறாது.",
        hi: "छात्रा अपने कॉलेज के नोडल अधिकारी के ज़रिए आवेदन करती है। दूरस्थ शिक्षा के पाठ्यक्रम पात्र नहीं हैं।",
      },
    },
  ],
  explanation: [
    {
      factId: "eligibility-government",
      text: {
        en: "Pudhumai Penn is for girls who studied from class 6 to 12 in a government school in Tamil Nadu and then join college.",
        ta: "புதுமைப் பெண் திட்டம், தமிழ்நாட்டில் அரசுப் பள்ளியில் 6 முதல் 12ஆம் வகுப்பு வரை படித்து, பிறகு கல்லூரியில் சேரும் மாணவிகளுக்கானது.",
        hi: "पुदुमई पेन योजना उन छात्राओं के लिए है जिन्होंने तमिलनाडु के सरकारी स्कूल में कक्षा 6 से 12 तक पढ़ाई की और फिर कॉलेज में दाख़िला लिया।",
      },
    },
    {
      factId: "amount",
      text: {
        en: "Your daughter gets ₹1,000 every month, paid straight into her own bank account.",
        ta: "உங்கள் மகளுக்கு மாதம் ₹1,000, நேரடியாக அவரின் சொந்த வங்கிக் கணக்கில் வரும்.",
        hi: "आपकी बेटी को हर महीने ₹1,000 मिलते हैं, सीधे उसके अपने बैंक खाते में।",
      },
    },
    {
      factId: "duration",
      text: {
        en: "It continues until she finishes her first degree, diploma or ITI course, as long as she does not drop out.",
        ta: "இடையில் நிறுத்தாமல் படித்தால், முதல் பட்டப்படிப்பு, டிப்ளமோ அல்லது ஐடிஐ முடியும் வரை இது தொடரும்.",
        hi: "अगर पढ़ाई बीच में न छूटे, तो पहली डिग्री, डिप्लोमा या ITI पूरा होने तक यह मिलता रहता है।",
      },
    },
    {
      factId: "private-not-eligible",
      text: {
        en: "Girls from private schools are not eligible, except those who studied classes 6 to 8 under the RTE quota and then classes 9 to 12 in a government school.",
        ta: "தனியார் பள்ளி மாணவிகளுக்கு இது கிடையாது; ஆனால் RTE ஒதுக்கீட்டில் 6 முதல் 8 வரையும், பிறகு அரசுப் பள்ளியில் 9 முதல் 12 வரையும் படித்தவர்களுக்குக் கிடைக்கும்.",
        hi: "निजी स्कूल की छात्राओं को यह नहीं मिलता, सिवाय उनके जिन्होंने RTE कोटे में कक्षा 6 से 8 और फिर सरकारी स्कूल में कक्षा 9 से 12 तक पढ़ाई की।",
      },
    },
    {
      factId: "apply-nodal",
      text: {
        en: "To apply, she registers through the nodal officer at her college.",
        ta: "விண்ணப்பிக்க, அவர் தன் கல்லூரியின் நோடல் அலுவலர் மூலம் பதிவு செய்ய வேண்டும்.",
        hi: "आवेदन के लिए वह अपने कॉलेज के नोडल अधिकारी के ज़रिए पंजीकरण करती है।",
      },
    },
  ],
  intake: [
    {
      id: "school",
      question: {
        en: "Where did your daughter study from class 6 to 12?",
        ta: "உங்கள் மகள் 6 முதல் 12ஆம் வகுப்பு வரை எங்கே படித்தார்?",
        hi: "आपकी बेटी ने कक्षा 6 से 12 तक कहाँ पढ़ाई की?",
      },
      options: [
        { id: "government", outcome: "eligible", label: { en: "Government school", ta: "அரசுப் பள்ளி", hi: "सरकारी स्कूल" } },
        {
          id: "private-rte",
          outcome: "eligible",
          label: {
            en: "Private (RTE) for 6–8, then government",
            ta: "6–8 தனியார் (RTE), பிறகு அரசுப் பள்ளி",
            hi: "6–8 निजी (RTE), फिर सरकारी",
          },
        },
        {
          id: "aided",
          outcome: "check",
          label: { en: "Government-aided school", ta: "அரசு உதவிபெறும் பள்ளி", hi: "सरकारी सहायता प्राप्त स्कूल" },
          note: {
            en: "Reported to be included since 2024 if she studied in Tamil medium. Not confirmed from an official order: check with the college.",
            ta: "தமிழ் வழியில் படித்திருந்தால் 2024 முதல் சேர்க்கப்பட்டதாகச் செய்திகள் கூறுகின்றன. அதிகாரப்பூர்வமாக உறுதிசெய்யப்படவில்லை: கல்லூரியில் கேளுங்கள்.",
            hi: "ख़बरों के अनुसार तमिल माध्यम होने पर 2024 से शामिल हैं। आधिकारिक पुष्टि नहीं हुई: कॉलेज से पूछें।",
          },
        },
        {
          id: "private",
          outcome: "notEligible",
          label: { en: "Private school", ta: "தனியார் பள்ளி", hi: "निजी स्कूल" },
          note: {
            en: "Private-school students are not eligible under the official rules.",
            ta: "அதிகாரப்பூர்வ விதிகளின்படி தனியார் பள்ளி மாணவிகள் தகுதி பெற மாட்டார்கள்.",
            hi: "आधिकारिक नियमों के अनुसार निजी स्कूल की छात्राएँ पात्र नहीं हैं।",
          },
        },
      ],
    },
    {
      id: "course",
      question: {
        en: "Is she joining her first college course: a degree, diploma or ITI?",
        ta: "அவர் முதல் முறையாகக் கல்லூரிப் படிப்பில் (பட்டம், டிப்ளமோ அல்லது ஐடிஐ) சேருகிறாரா?",
        hi: "क्या वह पहली बार कॉलेज के कोर्स (डिग्री, डिप्लोमा या ITI) में दाख़िला ले रही है?",
      },
      options: [
        { id: "yes", outcome: "eligible", label: { en: "Yes, regular course", ta: "ஆம், நேரடி வகுப்பு", hi: "हाँ, नियमित कोर्स" } },
        {
          id: "distance",
          outcome: "notEligible",
          label: { en: "Distance education", ta: "தொலைதூரக் கல்வி", hi: "दूरस्थ शिक्षा" },
          note: {
            en: "Distance-education courses are not eligible.",
            ta: "தொலைதூரக் கல்விப் படிப்புகள் தகுதி பெறாது.",
            hi: "दूरस्थ शिक्षा के पाठ्यक्रम पात्र नहीं हैं।",
          },
        },
        {
          id: "not-yet",
          outcome: "check",
          label: { en: "Not admitted yet", ta: "இன்னும் சேரவில்லை", hi: "अभी दाख़िला नहीं हुआ" },
          note: {
            en: "She can apply through the college once she is admitted.",
            ta: "சேர்க்கை கிடைத்த பிறகு கல்லூரி மூலம் விண்ணப்பிக்கலாம்.",
            hi: "दाख़िला होने के बाद कॉलेज के ज़रिए आवेदन किया जा सकता है।",
          },
        },
      ],
    },
    {
      id: "bank",
      question: {
        en: "Does she have a bank account in her own name?",
        ta: "அவர் பெயரில் வங்கிக் கணக்கு இருக்கிறதா?",
        hi: "क्या उसके अपने नाम पर बैंक खाता है?",
      },
      options: [
        { id: "yes", outcome: "eligible", label: { en: "Yes", ta: "ஆம்", hi: "हाँ" } },
        {
          id: "no",
          outcome: "check",
          label: { en: "Not yet", ta: "இன்னும் இல்லை", hi: "अभी नहीं" },
          note: {
            en: "She will need one: the money is paid into her own account.",
            ta: "ஒரு கணக்கு தேவை: பணம் அவரின் சொந்தக் கணக்கில்தான் வரும்.",
            hi: "खाता ज़रूरी है: पैसे उसके अपने खाते में ही आते हैं।",
          },
        },
        {
          id: "not-sure",
          outcome: "check",
          label: { en: "Not sure", ta: "தெரியவில்லை", hi: "पक्का नहीं पता" },
          note: {
            en: "Find out whether she has an account in her own name: the money is paid only into her own account.",
            ta: "அவர் பெயரில் கணக்கு இருக்கிறதா என்று தெரிந்துகொள்ளுங்கள்: பணம் அவரின் சொந்தக் கணக்கில் மட்டுமே வரும்.",
            hi: "पता करें कि उसके अपने नाम पर खाता है या नहीं: पैसे केवल उसके अपने खाते में आते हैं।",
          },
        },
      ],
    },
  ],
  teachBack: {
    question: {
      en: "In your own words: who can get this help, and how much is it?",
      ta: "உங்கள் சொந்த வார்த்தைகளில் சொல்லுங்கள்: இந்த உதவி யாருக்குக் கிடைக்கும், எவ்வளவு கிடைக்கும்?",
      hi: "अपने शब्दों में बताइए: यह मदद किसे मिलती है, और कितनी मिलती है?",
    },
    checkpoints: [
      {
        id: "school-type",
        factId: "private-not-eligible",
        required: true,
        label: { en: "Which schools", ta: "எந்தப் பள்ளிகள்", hi: "कौन-से स्कूल" },
        cues: ["school|government|govt|private|sarkari|arasu|thaniyar|niji|ஸ்கூல்|பள்ளி|அரசு|கவர்மெண்ட்|கவர்மென்ட்|தனியார்|பிரைவேட்|स्कूल|विद्यालय|सरकारी|प्राइवेट|निजी"],
        // Supported only when "government" and "school" are both said (not "the government gives money").
        supports: [
          "(?:government|govt|sarkari|arasu|அரசு|கவர்மெண்ட்|கவர்மென்ட்|सरकारी)[^.!?।]{0,30}(?:school|palli|ஸ்கூல்|பள்ளி|स्कूल|विद्यालय)",
          "(?:school|palli|ஸ்கூல்|பள்ளி|स्कूल|विद्यालय)[^.!?।]{0,30}(?:government|govt|sarkari|arasu|அரசு|கவர்மெண்ட்|கவர்மென்ட்|सरकारी)",
        ],
        contradicts: ["(?:private|thaniyar|niji|தனியார்|பிரைவேட்|प्राइवेट|निजी)(?!.*\\bRTE\\b)"],
        negatedContradictionSupports: true,
      },
      {
        id: "amount",
        factId: "amount",
        required: true,
        label: { en: "How much", ta: "எவ்வளவு", hi: "कितना" },
        cues: ["\\d|rupee|rupay|thousand|aayiram|ayiram|hazaar|hazar|lakh|money|paisa|panam|kaasu|₹|ரூபாய்|ரூ|ஆயிரம்|லட்சம்|பணம்|காசு|रुपये|रुपए|हज़ार|हजार|लाख|पैसे"],
        supports: amountSupports(),
        contradicts: [
          "(?<![\\d,])(?:[2-9],?000|1,?500|[1-9]\\d,?000|\\d{1,2},\\d{2},\\d{3})(?![\\d,])|two thousand|five thousand|ten thousand|lakh|இரண்டாயிரம்|ஐந்தாயிரம்|பத்தாயிரம்|லட்சம்|दो हज़ार|पाँच हज़ार|दस हज़ार|लाख",
        ],
        negatedContradictionSupports: false,
      },
      {
        id: "paid-to-bank",
        factId: "amount",
        required: false,
        label: { en: "Where it is paid", ta: "எங்கு செலுத்தப்படும்", hi: "कहाँ मिलता है" },
        cues: ["bank|account|cash|khata|khate|kanakku|nakad|naqad|kaiyil|வங்கி|பேங்க்|அக்கவுண்ட்|கணக்கு|ரொக்க|கேஷ்|बैंक|खाते|खाता|नकद|कैश"],
        supports: ["bank|account|khata|khate|kanakku|வங்கி|பேங்க்|அக்கவுண்ட்|கணக்கு|बैंक|खाते|खाता"],
        contradicts: ["cash|in hand|nakad|naqad|kaiyil|ரொக்க|கேஷ்|கையில|नकद|कैश|हाथ में"],
        negatedContradictionSupports: true,
      },
      {
        id: "college",
        factId: "duration",
        required: false,
        label: { en: "For college studies", ta: "கல்லூரிப் படிப்புக்கு", hi: "कॉलेज की पढ़ाई के लिए" },
        cues: ["college|kalluri|degree|diploma|\\bITI\\b|காலேஜ்|கல்லூரி|பட்ட|டிப்ளமோ|ஐடிஐ|कॉलेज|डिग्री|डिप्लोमा|आईटीआई"],
        supports: ["college|kalluri|degree|diploma|\\bITI\\b|காலேஜ்|கல்லூரி|பட்ட|டிப்ளமோ|ஐடிஐ|कॉलेज|डिग्री|डिप्लोमा|आईटीआई"],
        contradicts: [],
        negatedContradictionSupports: false,
      },
    ],
  },
  steps: [
    {
      id: "check-eligibility",
      sourceIds: [PR1513],
      status: "verified",
      title: { en: "Confirm she qualifies", ta: "தகுதியை உறுதிசெய்யுங்கள்", hi: "पात्रता पक्की करें" },
      detail: {
        en: "Government school from class 6 to 12 (or the RTE route), and a first regular degree, diploma or ITI course.",
        ta: "6 முதல் 12 வரை அரசுப் பள்ளி (அல்லது RTE வழி), மற்றும் முதல் நேரடி பட்டம், டிப்ளமோ அல்லது ஐடிஐ படிப்பு.",
        hi: "कक्षा 6 से 12 तक सरकारी स्कूल (या RTE वाला रास्ता), और पहला नियमित डिग्री, डिप्लोमा या ITI कोर्स।",
      },
    },
    {
      id: "bank-verify",
      sourceIds: [PR1513],
      status: "verified",
      when: { questionId: "bank", optionIds: ["yes"] },
      title: {
        en: "Check her bank account details",
        ta: "அவரின் வங்கிக் கணக்கு விவரங்களைச் சரிபாருங்கள்",
        hi: "उसके बैंक खाते का विवरण जाँचें",
      },
      detail: {
        en: "Make sure the account is in her own name and in use. The ₹1,000 is paid only into the student's own account.",
        ta: "கணக்கு அவரின் சொந்தப் பெயரில், பயன்பாட்டில் இருப்பதை உறுதிசெய்யுங்கள். ₹1,000 மாணவியின் சொந்தக் கணக்கில் மட்டுமே செலுத்தப்படும்.",
        hi: "पक्का करें कि खाता उसके अपने नाम पर है और चालू है। ₹1,000 केवल छात्रा के अपने खाते में भेजे जाते हैं।",
      },
    },
    {
      id: "bank-clarify",
      sourceIds: [PR1513],
      status: "verified",
      when: { questionId: "bank", optionIds: ["not-sure", ""] },
      title: {
        en: "Find out if she has an account in her name",
        ta: "அவர் பெயரில் கணக்கு இருக்கிறதா என்று தெரிந்துகொள்ளுங்கள்",
        hi: "पता करें कि उसके नाम पर खाता है या नहीं",
      },
      detail: {
        en: "The ₹1,000 is paid only into the student's own account. Ask her or the bank, then answer the question below.",
        ta: "₹1,000 மாணவியின் சொந்தக் கணக்கில் மட்டுமே செலுத்தப்படும். அவரிடமோ வங்கியிலோ கேட்டு, கீழே உள்ள கேள்விக்குப் பதில் சொல்லுங்கள்.",
        hi: "₹1,000 केवल छात्रा के अपने खाते में भेजे जाते हैं। उससे या बैंक से पूछें, फिर नीचे दिए सवाल का जवाब दें।",
      },
    },
    {
      id: "bank-account",
      sourceIds: [PR1513],
      status: "verified",
      when: { questionId: "bank", optionIds: ["no"] },
      title: {
        en: "Open a bank account in her name",
        ta: "அவர் பெயரில் வங்கிக் கணக்கு தொடங்குங்கள்",
        hi: "उसके नाम पर बैंक खाता खुलवाएँ",
      },
      detail: {
        en: "The ₹1,000 is paid only into the student's own account.",
        ta: "₹1,000 மாணவியின் சொந்தக் கணக்கில் மட்டுமே செலுத்தப்படும்.",
        hi: "₹1,000 केवल छात्रा के अपने खाते में भेजे जाते हैं।",
      },
    },
    {
      id: "register-nodal",
      sourceIds: [PR1513],
      status: "verified",
      title: {
        en: "Register through the college nodal officer",
        ta: "கல்லூரி நோடல் அலுவலர் மூலம் பதிவு செய்யுங்கள்",
        hi: "कॉलेज के नोडल अधिकारी के ज़रिए पंजीकरण करें",
      },
      detail: {
        en: "Ask the college office for the Pudhumai Penn nodal officer. They register the application.",
        ta: "கல்லூரி அலுவலகத்தில் புதுமைப் பெண் நோடல் அலுவலரைக் கேளுங்கள். அவர் விண்ணப்பத்தைப் பதிவு செய்வார்.",
        hi: "कॉलेज कार्यालय में पुदुमई पेन के नोडल अधिकारी के बारे में पूछें। वे आवेदन का पंजीकरण करते हैं।",
      },
    },
    {
      id: "keep-studying",
      sourceIds: [PR1513],
      status: "verified",
      title: { en: "Keep studying without a break", ta: "இடைநிற்றல் இல்லாமல் படியுங்கள்", hi: "पढ़ाई बिना रुके जारी रखें" },
      detail: {
        en: "The payment continues until the course is complete, as long as she does not drop out.",
        ta: "இடையில் நிறுத்தாவிட்டால், படிப்பு முடியும் வரை உதவி தொடரும்.",
        hi: "पढ़ाई न छोड़ने पर कोर्स पूरा होने तक भुगतान जारी रहता है।",
      },
    },
  ],
  documents: [
    {
      id: "aadhaar",
      sourceIds: [],
      status: "unverified",
      text: { en: "Her Aadhaar card", ta: "மாணவியின் ஆதார் அட்டை", hi: "छात्रा का आधार कार्ड" },
    },
    {
      id: "passbook",
      sourceIds: [PR1513],
      status: "unverified",
      text: {
        en: "Bank passbook in her own name (linked to Aadhaar)",
        ta: "அவர் பெயரிலான வங்கிப் புத்தகம் (ஆதாருடன் இணைக்கப்பட்டது)",
        hi: "उसके नाम की बैंक पासबुक (आधार से जुड़ी)",
      },
    },
    {
      id: "study-certificates",
      sourceIds: [],
      status: "unverified",
      text: {
        en: "Study or transfer certificates for classes 6 to 12",
        ta: "6 முதல் 12ஆம் வகுப்பு வரையிலான படிப்புச் சான்று / மாற்றுச் சான்றிதழ்",
        hi: "कक्षा 6 से 12 के अध्ययन / स्थानांतरण प्रमाण पत्र",
      },
    },
    {
      id: "marksheets",
      sourceIds: [],
      status: "unverified",
      text: { en: "Class 10 and 12 mark sheets", ta: "10 மற்றும் 12ஆம் வகுப்பு மதிப்பெண் சான்றிதழ்கள்", hi: "कक्षा 10 और 12 की अंकसूची" },
    },
    {
      id: "admission-proof",
      sourceIds: [],
      status: "unverified",
      text: {
        en: "College admission proof or bonafide certificate",
        ta: "கல்லூரி சேர்க்கைச் சான்று அல்லது படிப்புச் சான்றிதழ்",
        hi: "कॉलेज दाख़िले का प्रमाण या बोनाफ़ाइड प्रमाण पत्र",
      },
    },
  ],
  contacts: [
    {
      id: "nodal-officer",
      sourceIds: [PR1513],
      status: "verified",
      name: { en: "Nodal officer at her college", ta: "கல்லூரியின் நோடல் அலுவலர்", hi: "कॉलेज के नोडल अधिकारी" },
      detail: {
        en: "The first contact: registers the application and answers questions. Ask at the college office.",
        ta: "முதல் தொடர்பு: விண்ணப்பத்தைப் பதிவு செய்து, சந்தேகங்களுக்குப் பதில் தருவார். கல்லூரி அலுவலகத்தில் கேளுங்கள்.",
        hi: "पहला संपर्क: आवेदन का पंजीकरण करते हैं और सवालों के जवाब देते हैं। कॉलेज कार्यालय में पूछें।",
      },
    },
    {
      id: "scheme-website",
      sourceIds: [PR1513],
      status: "verified",
      url: "https://www.pudhumaipenn.tn.gov.in",
      name: { en: "Scheme website", ta: "திட்ட இணையதளம்", hi: "योजना की वेबसाइट" },
      detail: {
        en: "Named in the official 2023 press release. We could not open it on 27 Nov 2026.",
        ta: "2023 அதிகாரப்பூர்வ செய்தி வெளியீட்டில் குறிப்பிடப்பட்டது. 27 நவம்பர் 2026 அன்று எங்களால் திறக்க முடியவில்லை.",
        hi: "2023 की आधिकारिक प्रेस विज्ञप्ति में बताई गई। 27 नवंबर 2026 को इसे खोला नहीं जा सका।",
      },
    },
    {
      id: "department",
      sourceIds: [],
      status: "unverified",
      name: {
        en: "Social Welfare and Women Empowerment Department",
        ta: "சமூக நலன் மற்றும் மகளிர் உரிமைத் துறை",
        hi: "समाज कल्याण और महिला अधिकारिता विभाग",
      },
      detail: {
        en: "Reported to run the scheme. No helpline number could be confirmed, so none is shown.",
        ta: "இத்திட்டத்தை நடத்துவதாகச் செய்திகள் கூறுகின்றன. உதவி எண் எதுவும் உறுதிசெய்யப்படாததால் காட்டப்படவில்லை.",
        hi: "ख़बरों के अनुसार यह विभाग योजना चलाता है। कोई हेल्पलाइन नंबर पक्का नहीं हो सका, इसलिए नहीं दिखाया गया।",
      },
    },
  ],
  demoTranscripts: {
    intake: {
      ta: "என் பொண்ணு இந்த வருஷம் காலேஜ் சேரப்போறா. அவ படிப்புக்கு அரசாங்கத்துல ஏதாவது உதவித்தொகை கிடைக்குமா?",
      hi: "मेरी बेटी इस साल कॉलेज में दाख़िला लेने वाली है। उसकी पढ़ाई के लिए सरकार से कोई मदद मिल सकती है क्या?",
      en: "My daughter is joining college this year. Is there any government help for her studies?",
    },
    teachBack: [
      {
        ta: "பிரைவேட் ஸ்கூல்ல படிச்ச பொண்ணுங்களுக்கும் மாசம் ஆயிரம் ரூபாய் கிடைக்கும்.",
        hi: "प्राइवेट स्कूल की लड़कियों को भी हर महीने एक हज़ार रुपये मिलते हैं।",
        en: "Girls from private schools also get one thousand rupees every month.",
      },
      {
        ta: "அரசுப் பள்ளியில ஆறாம் வகுப்பு முதல் பன்னிரண்டாம் வகுப்பு வரை படிச்ச பொண்ணுங்களுக்கு, காலேஜ் படிக்கும்போது மாசம் ஆயிரம் ரூபாய் அவங்க பேங்க் அக்கவுண்டுக்கே வரும். பிரைவேட் ஸ்கூலுக்கு கிடையாது.",
        hi: "जिन लड़कियों ने छठी से बारहवीं तक सरकारी स्कूल में पढ़ाई की है, उन्हें कॉलेज की पढ़ाई के दौरान हर महीने एक हज़ार रुपये सीधे उनके बैंक खाते में मिलते हैं। प्राइवेट स्कूल वालों को नहीं मिलता।",
        en: "Girls who studied from class six to twelve in a government school get one thousand rupees every month in their own bank account while they study in college. Private school students are not eligible.",
      },
    ],
  },
};
