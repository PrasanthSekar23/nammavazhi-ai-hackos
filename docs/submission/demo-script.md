# Demo video script (3:00)

NammaVazhi AI, Scaler × Wispr Flow HackOS 2026, Round 2. One take, screen recording with voice-over, **live mode** (Sarvam speech and reasoning). Narration is in English; the app runs in **Tamil**; the presenter speaks the Tamil lines below into the microphone.

Prepare everything in [recording-checklist.md](recording-checklist.md) first. Never show the API key, `.env.local`, a terminal with environment variables, or the Sarvam dashboard on screen.

## Credit plan (30 Nov 2026: about 3.8 of the 20 approved credits left)

Every live action spends credits (app estimates; the Sarvam dashboard has the billed figure):

| Live action in one take | Estimate |
|---|---|
| "Listen to the explanation" (the whole Tamil explanation is synthesised, about 545 characters, even if stopped after 5 s) | about 1.6 |
| "Hear the correct version" (about 170 characters) | about 0.5 |
| Three recordings (question, wrong answer, right answer), about 8 s each | about 0.2 (up to 0.6 reserved) |
| Two teach-back checks (sarvam-105b) | under 0.05 |
| **One full take** | **about 2.4 (worst case 2.8)** |

So there is credit for **one full live take**. A second take on the **same running server** costs only about 0.3–0.6, because the spoken explanation and correction are then served from the server's memory cache. **Do not restart the live server between takes** (a restart empties the cache).

- Rehearse every click, line and timing in **demo mode** first (port 3001, free), not in live mode.
- In the live take, press no other Listen button (each new text costs credits).
- If credit runs out mid-take, the app refuses the call before sending anything and shows a clear message. Use the fallback plan below; do not raise the cap without the owner's decision.

## Lines the presenter says into the microphone (Tamil)

These are the demo lines from the content pack (`src/content/pudhumai-penn.ts`, `demoTranscripts`). Practise them until they come out naturally at an even pace.

| When | Say exactly | Meaning (for the narrator, not spoken) |
|---|---|---|
| Question | என் பொண்ணு இந்த வருஷம் காலேஜ் சேரப்போறா. அவ படிப்புக்கு அரசாங்கத்துல ஏதாவது உதவித்தொகை கிடைக்குமா? | "My daughter is joining college this year. Is there any government help for her studies?" |
| Teach-back, 1st try (deliberately wrong) | பிரைவேட் ஸ்கூல்ல படிச்ச பொண்ணுங்களுக்கும் மாசம் ஆயிரம் ரூபாய் கிடைக்கும். | "Girls who studied in private schools also get a thousand rupees a month." |
| Teach-back, 2nd try (correct) | அரசுப் பள்ளியில ஆறாம் வகுப்பு முதல் பன்னிரண்டாம் வகுப்பு வரை படிச்ச பொண்ணுங்களுக்கு, காலேஜ் படிக்கும்போது மாசம் ஆயிரம் ரூபாய் அவங்க பேங்க் அக்கவுண்டுக்கே வரும். பிரைவேட் ஸ்கூலுக்கு கிடையாது. | "Girls who studied from class 6 to 12 in a government school get a thousand rupees a month in their own bank account while in college. Not for private schools." |

Keep the three lines in a text file on a second screen (not the recorded one) so they can be pasted into the composer if live voice fails (see the fallback plan).

## Shot list and narration

Screen: Chrome at 100% zoom, window about 1440 × 900, app at `http://localhost:3200/?lang=ta` (the live-mode server, see the checklist). Tamil button labels are shown with their English meaning in brackets.

| Time | Shot (what is on screen) | Action (what to click or say) | Narration (English voice-over) |
|---|---|---|---|
| 0:00–0:12 | Welcome screen: dark kolam hero, "புரிந்துகொள்ளுங்கள். திரும்பச் சொல்லுங்கள். செயல்படுங்கள்." The top bar badge reads **நேரடிக் குரல்** (Live voice). | Hold still. Point the cursor at the badge. | "This is NammaVazhi AI. For families in Tamil Nadu, government help for college often goes unused or is misunderstood. Our app explains a scheme by voice, then checks that you understood it before you act." |
| 0:12–0:30 | Tap **பேசத் தொடங்குங்கள்** (Start speaking). Listening state: kolam ring moves with the voice. | Say the **Question** line in Tamil. Stop recording (tap the mic again, or release if holding). | "A mother asks in her own words, in Tamil. Speech-to-text is Sarvam's Saaras model, called from our server." |
| 0:30–0:42 | Transcript check sheet showing her Tamil sentence. | Read it briefly. If a number or amount is highlighted, tick it as correct. Click **உறுதிசெய்யுங்கள்** (Confirm). | "Nothing moves on until she checks the transcript. She can fix it or type instead, and any number has to be ticked as correct." |
| 0:42–0:50 | Topic screen: **புதுமைப் பெண் திட்டம்** with a one-line summary and her words. | Click **ஆம், தொடருங்கள்** (Yes, continue). | "It recognises the topic: Pudhumai Penn, Tamil Nadu's ₹1,000-a-month support for girls from government schools." |
| 0:50–1:05 | Three questions. | Choose **அரசுப் பள்ளி** (Government school), **ஆம், நேரடி வகுப்பு** (Yes, regular course), and for the bank account **ஆம்** (Yes; the question also offers **தெரியவில்லை**, not sure). Pause on the result and the line "இது வழிகாட்டுதல் மட்டுமே, முடிவு அல்ல" (guidance, not a decision). Click **திட்டத்தை விளக்குங்கள்** (Explain the scheme). | "Three quick questions give an indicative answer, and the app says plainly that this is guidance, not a decision." |
| 1:05–1:25 | Explanation screen with numbered fact references; facts panel with sources on the right. | Click **விளக்கத்தைக் கேளுங்கள்** (Listen to the explanation). On the first play the button shows **ஒலி தயாராகிறது…** (Preparing audio) for a few seconds, then **நிறுத்துங்கள்** (Stop) while the Tamil voice speaks. Let about five seconds play, then click **நிறுத்துங்கள்**; the button now reads **மீண்டும் கேளுங்கள்** (Listen again). Scroll the facts panel to show "Press Release No. 1513 … 29 July 2023". | "The explanation is built only from reviewed facts. Every fact shows its source and date: here, the official Tamil Nadu press release of July 2023. And she can hear it, in Tamil, from Sarvam's Bulbul voice, with amounts like ₹1,000 spoken the Tamil way." |
| 1:25–1:30 | Same screen. | Click **திரும்பச் சொல்லத் தயார்** (I'm ready to say it back). | "Now the important part: teach-back." |
| 1:30–1:55 | Teach-back question screen. | Tap **குரலில் பதில் சொல்லுங்கள்** (Answer by voice). Say the **wrong answer**. Confirm the transcript (tick ஆயிரம் / 1000 if asked). Wait for the verdict. | "She explains it back in her own words, and she gets one thing wrong: she thinks private-school girls are also eligible." |
| 1:55–2:15 | Verdict panel: **misunderstood**, her quoted words next to the official fact "தனியார் பள்ளியில் படித்த மாணவிகள் தகுதி பெற மாட்டார்கள் …", the rest of the evidence list, the method line at the bottom. | Point at her quote, then at the fact. Click **சரியான விளக்கத்தைக் கேளுங்கள்** (Hear the correct version) and let a few seconds play. | "The app quotes her exact words against the official rule and offers to say the correct version. The reasoning model proposes the evidence, but every quote must appear in what she said, and the rule-based checks have the final say. If the model fails, a labelled rule-based checker takes over." |
| 2:15–2:32 | Teach-back again. | Tap **மீண்டும் சொல்லுங்கள்** (Say it again). Say the **correct answer**. Confirm. Verdict: **understood**, every checkpoint ticked. | "She tries again, and this time she has it: government school from class 6 to 12, a thousand rupees a month, into her own bank account. Understood." |
| 2:32–2:47 | Click **அடுத்த படிகளுக்குச் செல்லுங்கள்** (Go to next steps). Next steps, then scroll to contacts and the document checklist. | Scroll slowly. Pause on a **உறுதிசெய்யப்படவில்லை** (unverified) badge. | "Then she acts. She said her daughter already has a bank account, so the app asks her to check those account details instead of opening a new one; then register through the college nodal officer. We show no helpline number, because we could not confirm one, and the document list is marked unverified because it comes from third-party guides." |
| 2:47–3:00 | Cut to the deck's architecture slide, or stay on the next-steps screen. | None. | "Safeguards: reviewed sources, labelled unknowns, rules with the final say, and other states told plainly they are not covered yet. Next: state by state. NammaVazhi: understand, verify, act." |

Honesty check while recording: the line under each verdict names the method. If it names the model (sarvam-105b), keep the narration as written. If it says the rule-based checker (or its fallback), say instead: "Here the rule-based checker made the call; when the model is available it proposes the evidence, and the rules still have the final say."

Timing tips: the verdict and speech calls usually return quickly, but leave silence in the narration rather than talking over a spinner; trim silence in editing if allowed by the rules. If the video runs long, cut the Listen playback (1:05–1:25) to three seconds first.

## Fallback plan (20 seconds) if live voice fails

Decide within five seconds of a failure. Do not restart the server on camera.

1. **One failed recognition or playback** (an error notice appears; every error offers a retry and typing): say "Speech recognition missed that, so I'll type it, which the app always allows", click **தட்டச்சு** (Type), paste the same Tamil line from the second screen, and send. The teach-back check still runs live. (about 10 s)
2. **Live mode is unavailable** (repeated errors, the budget cap is reached, or the network is down): switch to the second browser tab, already open on the **demo-mode** server (`http://localhost:3001/?lang=ta`, see the checklist), and say: "Live speech is not responding, so I'm switching to the app's demo mode. It is clearly labelled: transcripts are simulated and playback is a demonstration tone." Point at the **டெமோ முறை** (Demo mode) badge and the ribbon, then continue the same flow. In demo mode the simulated transcripts follow the same storyline (question, wrong answer, correct answer), and the rule-based checker gives the verdict. (about 20 s)
3. In demo mode, **never** describe the tone as speech or the simulated transcript as recognition. If the final video uses demo mode for any part, say so in the narration and in the video description.
