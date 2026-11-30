# NammaVazhi AI

**A voice-first guide that helps Tamil families understand an education scheme, checks that they really understood it, and tells them exactly what to do next.** Tamil first, with Hindi and English (including Tanglish and Hinglish).

Built for the Scaler × Wispr Flow HackOS 2026, Round 2.

> **Status (27 Nov 2026):** one complete, working journey about **Pudhumai Penn** (Tamil Nadu: ₹1,000 a month for girls from government schools who go on to college). Real speech recognition and speech in **live mode** (Sarvam AI); a no-key **demo mode** that runs anywhere. Facts come from the official Tamil Nadu press release; anything unconfirmed is labelled *unverified*.

## The journey (Explain → Teach-Back → Act)

1. **Ask.** A mother taps the microphone and asks in Tamil, for example: *"என் பொண்ணு இந்த வருஷம் காலேஜ் சேரப்போறா. அவ படிப்புக்கு அரசாங்கத்துல ஏதாவது உதவித்தொகை கிடைக்குமா?"* She checks the transcript (and must tick any numbers as correct) before anything is used. Typing works everywhere too.
2. **Confirm and collect details.** The app confirms the topic and asks three quick questions (school type for classes 6–12, first regular college course, bank account in her daughter's name), then gives an indicative result, clearly marked *guidance, not a decision*.
3. **Explain.** The scheme is explained sentence by sentence, each tied to a numbered, source-linked fact, as text and as real speech (live mode).
4. **Teach-back.** She explains it back by voice. If she says something wrong ("private-school girls also get it"), the app shows **what she said** next to **what the official fact says**, can read the correct version aloud, and lets her try again. When she has it right, the verdict is *Understood*.
5. **Act.** Next steps, who to contact (the college's nodal officer), and a document checklist she can tick, copy or print.

Verdicts follow the project's rules: a clearly asserted wrong fact is **MISUNDERSTOOD** (shown as a correction, never as a failure); an unsure or ambiguous answer is **UNCLEAR** (never the learner's fault); a self-correction counts by her final position.

## Quick start (demo mode, no keys)

Requirements: Node.js 24+ and npm, or Docker.

```bash
npm ci
npm run build
npm run start        # http://localhost:3000  (Tamil first; ?lang=hi or ?lang=en to switch)
```

Or with Docker (see [docs/submission/docker.md](docs/submission/docker.md)):

```bash
docker compose up --build    # http://localhost:3000 (demo mode, no keys)
```

The port is published on all interfaces so it also works on a remote Docker host. To keep it on your own computer only (always do this in live mode), set `NAMMAVAZHI_HOST_BIND=127.0.0.1` first.

**Demo mode** needs no credentials. Every screen says it is a demo: transcripts are *simulated* (they follow the demo storyline: the question, then a wrong answer, then a right one), playback is a labelled *demonstration sound, not speech*, and the teach-back uses the *rule-based checker (not AI)*. The microphone is real (it is used only while you record), so you can rehearse the whole flow.

## Live mode (real voice)

Live mode uses Sarvam AI: **Saaras v4** speech-to-text, **Bulbul v3** text-to-speech, and **sarvam-105b** for the teach-back reasoning (with a rule-based safety net).

1. Put your key in `.env.local` (gitignored; never commit it): one line with the variable name `NAMMAVAZHI_SARVAM_API_KEY`, an equals sign, and the key.
2. Start in live mode from the shell (the mode is not stored in files):
   ```powershell
   $env:NAMMAVAZHI_PROVIDER_MODE="live"; $env:NAMMAVAZHI_REASONING_PROVIDER="sarvam"; $env:NAMMAVAZHI_REASONING_MODEL="sarvam-105b"
   npm run build; npm run start
   ```
   ```bash
   NAMMAVAZHI_PROVIDER_MODE=live NAMMAVAZHI_REASONING_PROVIDER=sarvam NAMMAVAZHI_REASONING_MODEL=sarvam-105b npm run start
   ```
3. Check `http://localhost:3000/api/health`: it shows the providers and the spend against the credit cap (`liveBudget`), never the key.

**Cost and safety controls (live):**
- a hard credit cap (`NAMMAVAZHI_LIVE_CREDIT_LIMIT`, default **20**) reserved *before* every call and kept in a local ledger (`.nammavazhi-usage/`, gitignored);
- per-client request quotas; same-origin checks; request bodies limited while reading;
- live speech only reads **reviewed app text** (an allow-list built from the content pack), and repeat plays are served from a cache;
- audio limits (25 s per recording, 2 MB, WebM/Ogg/MP4/WAV checked against the actual bytes); nothing is stored or logged;
- the key is only ever sent to Sarvam in a request header, from the server.

Verified live on 27 Nov 2026 through the app's own endpoints: Bulbul spoke the Tamil answers, Saaras transcribed them (code-mixed, e.g. *"Private school-ல படிச்ச பொண்ணுங்களுக்கும் மாசம் ₹1000 கிடைக்கும்"*), and the teach-back judged the wrong answer MISUNDERSTOOD and the right one UNDERSTOOD. Total spend for all verification on 27 Nov 2026, including the owner's own-voice test: about 7.2 of the 20 approved credits (app estimate; the Sarvam dashboard has the billed figure).

## Configuration

Only `NAMMAVAZHI_*` variables are read (in `src/server/runtime.ts`); keys set globally for other projects are ignored on purpose.

| Variable | Purpose |
|---|---|
| `NAMMAVAZHI_PROVIDER_MODE` | `mock` (default, no keys) or `live` |
| `NAMMAVAZHI_SARVAM_API_KEY` | Sarvam speech (and reasoning, if chosen). Live only |
| `NAMMAVAZHI_REASONING_PROVIDER` | `sarvam` or `anthropic`. Unset: the rule-based checker (labelled "not AI") |
| `NAMMAVAZHI_REASONING_MODEL` | e.g. `sarvam-105b`. No default |
| `NAMMAVAZHI_ANTHROPIC_API_KEY` | Only if the anthropic provider is chosen (not used in Round 2) |
| `NAMMAVAZHI_LIVE_CREDIT_LIMIT` | Hard cap on estimated live spend, in credits (1 credit = ₹1). Default 20 |
| `NAMMAVAZHI_DESIGN_PREVIEW` | `1` serves the development-only `/design` preview |

## How the teach-back decides (and why you can trust it)

- **Facts** live in a validated content pack (`src/content/pudhumai-penn.ts`). A fact can only be *verified* if an official source backs it (enforced by the schema). The 2024 aided-school extension, the document list and the department are labelled *unverified*; no helpline number is shown because none could be confirmed.
- **Evidence:** in live mode the model proposes, for each checkpoint, a status and a quote. Every quote must occur in her words *and* be about that checkpoint; anything else is discarded. Definite rule-based readings have the final say; the model fills gaps the rules do not cover; any model failure falls back to the rules, and the screen says which method was used.
- **Verdict:** computed from validated evidence by fixed, conservative rules (`src/core/teachback/engine.ts`): a contradiction → MISUNDERSTOOD; anything unsure → UNCLEAR; all required points → UNDERSTOOD; some → PARTIAL.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `npm run build` / `npm run start` | Development server; production build and server |
| `npm run lint` / `npm run typecheck` | ESLint (zero warnings) / TypeScript |
| `npm test` | Unit tests (Vitest; network blocked). On Windows run it from PowerShell |
| `npm run test:e2e` | Browser tests (Playwright on the installed Chrome, fake microphone with synthetic audio); needs a prior build |
| `npm run test:e2e:headed`, `npm run test:voice:headed` | The same in a visible browser (voice tests with traces) |
| `npm run check:secrets` | Scans committable files for credential-shaped strings |
| `npm run verify` | All of the above, in order |
| `npm run design`, `npm run design:screenshots` | Design preview at `/design`; review screenshots into `design-review/` |
| `node scripts/live-roundtrip.mjs <url>`, `node scripts/live-teachback-check.mjs <url>` | Live checks through a running live-mode server (spend credits) |

## Project structure

```
src/app/         Pages and API routes: / (the journey), /api/stt, /api/tts, /api/teach-back, /api/health
src/journey/     The journey UI and the Voice Lab wiring (Round 2)
src/content/     Content packs (Pudhumai Penn) with sources; the active pack
src/core/        Framework-free logic: design tokens, i18n (ta/hi/en), content schemas, teach-back
                 engine, voice state machine, speech API contracts, audio formats
src/browser/     Microphone capture, recorder, level meter, player, speech client, voice controller
src/ui/          Reusable components (Kolam: Margazhi Dawn design system)
src/providers/   Sarvam live adapters, deterministic mocks, interfaces
src/server/      Configuration (the only code reading the environment), API handlers, budget, cache
src/prototype/   Development-only design preview (/design)
tests/           Vitest unit tests and Playwright browser tests
docs/            Decisions, design system, privacy notes, development log, submission material
```

## What was built when

The design system, the Voice Lab (microphone capture and the mock speech API) and their tests were built **before Round 2** (21–23 Nov 2026) and are reused as the foundation. **Round 2 work (from 27 Nov 2026):** the real Sarvam integration with its budget, quotas and allow-list; the Pudhumai Penn content pack from official sources; the teach-back engine and API with the reasoning safety net; the end-to-end journey; Docker packaging; and the submission material. Details and dates: [docs/development-log.md](docs/development-log.md). Scaler's written clarification on pre-event work is pending.

## Known limitations

- Tamil and Hindi text are drafts awaiting a native-speaker review.
- Facts come from a July 2023 official press release; rules may have changed. The scheme website named there could not be opened on 27 Nov 2026.
- Speech recognition is only as good as the provider; numbers in transcripts must be confirmed by the user. Numbers spoken as words are not flagged.
- The reasoning model sometimes misreads hedges or invents irrelevant evidence; that is why quotes are validated and the rules have the final say.
- Tested in Chrome on Windows (automated and with a fake microphone); Safari, iOS and Android are not yet tested.
- Not deployed anywhere; local and Docker only.

## Privacy

Recordings go only to this app's server and, in live mode, to Sarvam for transcription; nothing is stored or logged by the app. Confirmed answers stay in the page's memory. Clearing a session cannot remove data already sent to a provider. See [docs/privacy-review.md](docs/privacy-review.md).
