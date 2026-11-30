# Submission readiness checklist

HackOS 2026 Round 2. Deadline: **30 Nov 2026, 23:59**. Status as of 27 Nov 2026; update this table as items close.

Legend: **Done** = finished and checked. **Owner action** = needs the product owner (approval, account, voice, or upload). **Not done** = work still to do. Items in *Owner action* must not be done by anyone else.

| # | Item | Status | Evidence / what remains |
|---|---|---|---|
| 1 | Working prototype: Tamil-first journey (ask → confirm transcript → topic → three questions → explanation → teach-back with correction → next steps, contacts, documents), also Hindi and English | Done | Runs locally in demo mode with no keys (`npm run dev`) and in live mode with Sarvam. Covered by the end-to-end browser journey tests in all three languages. Coordinator: confirm after the final `npm run verify`. |
| 2 | Live voice verified through the app's own endpoints | Done (API level) | 27 Nov 2026: TTS 200 in ~1.6 s, STT 200 in ~0.3 s with a near-exact Tamil transcript, reasoning 200 in ~0.3 s; then the Tamil speech teach-back check (wrong answer → MISUNDERSTOOD, right → UNDERSTOOD) and the owner's own-voice test; about 7.2 of the 20-credit cap used in total (estimated). |
| 3 | Live voice verified with the owner's own voice and microphone | Done, re-test pending | 27 Nov 2026: the owner ran the Tamil journey live (Sarvam) end to end; reported problems (print spanned four pages, refresh returned to Welcome, possible credit for unstated facts, plus unspecified audio and layout issues) were fixed and covered by tests. Owner action: one more live run on the final build before recording, and describe any remaining audio or layout issue. |
| 4 | Round 2 originality evidence | Done, with an open question | `docs/development-log.md` separates the pre-event foundation (21–23 Nov 2026: design system, Voice Lab, mock speech API) from Round 2 work (27 Nov 2026: Sarvam integration with budget and quotas, Pudhumai Penn content pack, teach-back engine and API, journey UI, Docker, submission docs). File timestamps unaltered; no commits yet. Scaler's written clarification on pre-event work is **pending** (owner to chase and record the answer). |
| 5 | README | Done | Describes Round 2: demo mode by default, live Sarvam mode with its cost controls, how the teach-back decides, known limitations. Add the video, deck and repository links once they exist. |
| 6 | `.env.example` matches the code | Done | Names only, empty values; includes `NAMMAVAZHI_LIVE_CREDIT_LIMIT` and the reasoning variables. |
| 7 | Docker | Compose updated, run pending | 30 Nov 2026: `docker-compose.yml` now sets `name: nammavazhi` and publishes on all interfaces by default (for judging), with `NAMMAVAZHI_HOST_BIND=127.0.0.1` for localhost-only (always in live mode). Not run in Docker since 27 Nov; the verification plan in `docker.md` needs the owner's approval. |
| 8 | Demo video script and recording checklist | Done | `docs/submission/demo-script.md`, `docs/submission/recording-checklist.md`. |
| 9 | Demo video recorded and uploaded (YouTube, public or unlisted per the rules) | Owner action | Record with the owner's voice; check the video for secrets and personal data; upload; paste the link here: `______` |
| 10 | Pitch deck PDF | Done | `docs/submission/NammaVazhi-AI-pitch-deck.pdf`, 13 pages, about 1 MB, rebuilt 30 Nov 2026 with the final test numbers (253 unit, 380 browser), the Inclusive Education theme and the solo participant. |
| 11 | Public GitHub repository | Owner action | Follow `docs/submission/public-release-plan.md`: licence decision, no-reply author identity, pre-flight checks, push protection. **Nothing has been published.** Link: `______` |
| 12 | Tamil and Hindi translations reviewed by native speakers | Owner action | All Tamil and Hindi text is a draft. Until reviewed, say "draft" in the video description and the form. |
| 13 | Facts re-checked against current official sources | Not done | Facts rest on TN DIPR Press Release No. 1513 (29 July 2023) and may have changed. The 2024 aided-school extension, the document list, the department and any helpline remain unverified; the scheme website could not be opened on 27 Nov 2026. |
| 14 | Final automated checks | Done | `npm run verify` on 30 Nov 2026 after the bottom-bar gate: secret scan 0 findings, lint and types clean, 253/253 unit tests, build, 380/380 browser tests; headed evidence 17/17 (`docs/testing/qa-bottom-bar-report.md`). Rerun after any further change. |
| 15 | Cross-browser and mobile | Not done | Chrome on Windows only. Safari, iOS and Android are untested; say so in the submission. |
| 16 | Live spend recorded | Owner action | After recording, note `usedCredits` from `/api/health`; must stay within the approved 20-credit cap. |
| 17 | Commit author identity approved | Done | 30 Nov 2026: set for this repository only (`git config --local`): name "Prasanth Sekar", GitHub no-reply address. Global Git configuration unchanged. `CLAUDE.md` kept local only via `.git/info/exclude`. No commit yet. |

## Submission form fields (fill in when the form is open)

Check the form for its exact fields; prepare these answers in advance.

| Field | Draft answer | Status |
|---|---|---|
| Project name | NammaVazhi AI | Done |
| One-line description | A voice-first Tamil, Hindi and English assistant that explains a government scheme from official sources, checks the family understood it through teach-back, and then guides the next steps. | Done (owner to approve) |
| Problem statement / track | As given in the Round 2 problem statement | Owner action |
| Team name and members | `______` | Owner action |
| Demo video link | `______` | Owner action |
| Repository link (public) | `______` | Owner action |
| Pitch deck (PDF) | `docs/submission/NammaVazhi-AI-pitch-deck.pdf` | Done (draft; final numbers pending) |
| Tech stack | Next.js 16, React 19, TypeScript, Zod; Sarvam AI Saaras v4 (speech-to-text), Bulbul v3 (text-to-speech), sarvam-105b (teach-back reasoning) with a rule-based safety net; Vitest, Playwright with axe-core; Docker | Done |
| How to run | Demo mode: `npm install && npm run dev`, or `docker compose up -d` (no keys). Live mode: optional, owner's own Sarvam key in `NAMMAVAZHI_SARVAM_API_KEY` with a credit cap | Done |
| Pre-event work disclosure | Foundation (design system, Voice Lab, mock speech API) built 21–23 Nov 2026 before Round 2; everything specific to the problem built on 27 Nov 2026 onward. Written clarification from Scaler pending. | Owner action (confirm wording) |
| Known limitations | Draft translations; facts from a 2023 press release; some items unverified; real-microphone test with the owner pending at the time of writing; Safari/iOS/Android untested; no deployment | Done |
