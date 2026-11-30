# Privacy review notes

This file collects privacy facts and open questions for a future, dedicated privacy review. It is not a privacy policy.

## Round 2 (live mode)

- In live mode, recordings are forwarded by this app's server to Sarvam AI for transcription, spoken text (reviewed app text only) is sent to Sarvam for speech, and the learner's teach-back answer is sent to Sarvam's chat model when the reasoning provider is enabled. Sarvam's own retention terms apply; this app stores nothing and logs no content. Demo mode sends nothing anywhere.
- A local spend ledger (`.nammavazhi-usage/ledger.json`, gitignored) records only credit estimates and call counts, never content.

## On the device and the app's server (all modes)

- Recordings go to this app's own server (`/api/stt`), are checked in memory and discarded after the response (in live mode, after forwarding to Sarvam, see above); nothing is logged or stored on the server. The app has no database and no accounts. In demo mode nothing leaves the machine.
- The microphone is used only while the user records: it is requested only after a tap or key press (or once right after "Start speaking"), recording stops at 25 s, a silent recording is discarded after 8 s, and hiding or leaving the page stops it. Every exit path stops the microphone tracks.
- The journey (her confirmed question and teach-back answers as text, never audio; her three intake answers; the verdicts; the ticked steps and documents) is kept in the browser's `sessionStorage` for this tab so it survives a refresh. The browser deletes it when the tab closes; "Start again" and "Clear this session from this device" delete it at once.
- In demo mode transcripts are **simulated** (the mock does not recognise speech) and playback is a demonstration tone; the UI says so on every screen.

## Known limitation: session deletion

Clearing a local session (browser state, and any server-side state we add) **cannot** remove data that has already been sent to external providers. Once real providers are enabled:

- spoken audio would be sent to Sarvam AI for speech-to-text;
- text would be sent to Sarvam AI for text-to-speech;
- the user's answers and reviewed reference facts would be sent to the selected reasoning-model provider.

Those providers' own retention and logging policies then apply. The product must never claim that local deletion removes provider-side data.

## Open questions for the review

1. What are Sarvam AI's retention and logging terms for API audio and text? (Not yet reviewed.)
2. What are the retention terms of the reasoning-model provider chosen after the benchmark?
3. Users may be students, including minors. What consent and notice do we need before any real audio is processed?
4. How do we tell users not to say identifiers such as Aadhaar numbers or bank details, and how do we handle it when they do? (The app lists numbers found in a transcript for the user to check; it does not yet warn about identifiers.)
5. Logging: confirm that request logs contain only ids, timings and status codes, never audio, transcripts or answers.
6. Test recordings: real voices are personal data. They stay out of Git (`tests/fixtures/recordings/` is ignored) unless their owners explicitly approve.
