# Round 2 QA gate report (27 Nov 2026)

Automation-first QA of the owner-reported defects. Every defect has a regression test; all tests ran in **demo (mock) mode** with Chrome's fake microphone. **No paid API calls, no Docker operations, no commits** were made during this gate.

Regression tests: `tests/e2e/qa-round2.spec.ts` (42 browser tests) and `tests/unit/qa-round2.test.ts` (42 unit tests).

## A. Defects: severity, reproduction, root cause

| ID | Severity | Reproduced by | Root cause |
|---|---|---|---|
| BUG-01 bank guidance | High (wrong advice) | e2e "BUG-01 …" ×10, unit "BUG-01 …" ×4 | Steps were static: "Open a bank account" was shown whatever she answered; there was no "not sure" answer. |
| BUG-02 unspoken facts credited | High (false UNDERSTOOD) | unit matrix 30 cases (ta, Tanglish, hi, Hinglish, en) + model-claim and intake tests; e2e API test | The amount rule accepted "ஆயிரம்" / "हज़ार" / "1000" alone (e.g. "ஆயிரம் பேர்", "a thousand girls applied"). Romanised Tamil/Hindi words for government, rupees, negation and hedges were not recognised. The intake answers were already never sent (confirmed). |
| BUG-03 refresh/session | Medium | e2e "BUG-03 …" ×2 | Checklist ticks were uncontrolled inputs, not saved; there was no "Clear this session" control on the journey. |
| BUG-04 Tamil currency spoken in English | Medium | unit "BUG-04 …" ×5 (incl. the text actually submitted to TTS) | The ₹ amount was sent to TTS as "₹1,000"; the voice read it as "one thousand rupees". |
| BUG-05 listen label | Low | e2e "BUG-05/06 …" ×4 | One label ("Listen again") for every state, even before anything was heard. |
| BUG-06 audio start delay | Medium (perceived) | e2e loading/cancel test with 3 s injected latency; timing test | No visible progress or cancel on the button while the audio loads; no timing visibility. Live latency itself is provider synthesis time. |
| BUG-07 voice bar / reflow | Medium | e2e 15 stage×language tests at 6 widths, focus test, 390×420 at 200 % text | Bar overlap: not reproduced at any width (the checker's radio false positive was fixed). Real defect found: at 200 % text the page was 408 px wide in a 390 px viewport (voice-bar grid columns, badge, button and heading words could not shrink; with a classic scrollbar the facts heading overflowed). |
| BUG-08 source panel repetition | Low | Visual (report screenshots) | Each fact repeated the full source title, publisher and date; sources were listed twice. |
| BUG-09 Tamil confirmation panel | Low | e2e "BUG-09 …" ×3 (clipping, vowel-mark clip risk, leading, overlap, overflow) | Not reproduced by the automated checks at 320/360/390 px. |
| BUG-10 print | Low | e2e "BUG-10 …" ×3 (content + PDF page count) | Already fixed earlier today; passes: at most 2 A4 pages in ta/hi/en. |
| Privacy (hide during recording) | — | e2e "PRIVACY …" | Not a defect: tracks stop, no upload, no auto-resume, one notice, answers kept, recording restarts. |
| Found during QA: unit tests wrote the real usage ledger | Low (test isolation) | Ledger mtime changed during `speech-api.test.ts` | Live-mode unit tests reserved and released against `.nammavazhi-usage/ledger.json`. The totals were unchanged (7.2105 credits, 30 calls) but the file was rewritten. |

## B. Fixes and files changed

- **BUG-01:** the bank question now offers "not sure". Steps carry a `when` condition:
  - "yes": check her account details;
  - "no": prepare an account;
  - "not sure" or unanswered: find out first.

  An unanswered or "not sure" question is asked again on the action screen, and stays visible once answered. The live TTS allow-list covers every step variant. Files: `src/core/content/journey-pack.ts` (`stepsFor`, `allStepVariants`), `src/content/pudhumai-penn.ts`, `src/journey/JourneyApp.tsx`, `src/server/speech-allowlist.ts`.
- **BUG-02:**
  - the amount counts only with rupees or "a month" in the same sentence;
  - romanised Tamil and Hindi forms were added: cues, negations, hedges and "but" turns.

  The rules safety net and model-claim validation are unchanged and still enforced. Files: `src/content/pudhumai-penn.ts`, `src/core/teachback/engine.ts`.
- **BUG-03:**
  - ticked steps and documents are saved with the journey (sessionStorage, schema-checked);
  - new "Clear this session from this device" button, which removes the journey and any saved Voice Lab answers, with the note that provider-held data is not deleted;
  - "Start again" also clears the saved journey.

  Files: `src/journey/JourneyApp.tsx`, `src/ui/journey/Lists.tsx`.
- **BUG-04:**
  - `toSpeechText()` rewrites amounts for speech: ₹1,000 → "ஆயிரம் ரூபாய்" / "एक हज़ार रुपये" / "one thousand rupees";
  - other amounts are spoken as digits plus the local word for rupees;
  - it is applied only to the text sent to the provider; the allow-list check and the cache key use the reviewed text.

  Files: `src/core/voice/speech-text.ts`, `src/server/speech-api.ts`.
- **BUG-05/06:** journey listen buttons now change label with their state.
  - Labels:
    - "Listen to the explanation" / "Listen to the question" until audio has actually started once, then "Listen again";
    - "Preparing audio…" while loading, then "Stop" while playing; tapping the button cancels;
    - a cancelled or failed play keeps the first label.
  - `/api/tts` returns `Server-Timing` (provider and total durations, or cache hit), with no content.

  Files: `src/journey/voice/VoiceLab.tsx`, `src/journey/JourneyApp.tsx`, `src/server/speech-api.ts`, i18n messages.
- **BUG-07 (reflow):**
  - the voice-bar grid uses `minmax(0, …)`;
  - the blank spacer is hidden in the compact bar;
  - the step footer wraps;
  - buttons, badges and the facts heading may break a long word only when it cannot fit;
  - the skip link is capped at the screen width.

  Files: `src/ui/voice/VoiceBar.module.css`, `src/ui/primitives/Button.module.css`, `src/ui/primitives/Badge.module.css`, `src/ui/journey/Journey.module.css`, `src/ui/shell/AppShell.module.css`, `src/journey/Journey.module.css`.
- **BUG-08:** facts now show "Verified · Source 1". One numbered source list gives the link, publisher, Official/News report and the review date, plus a note on what "verified" means (the 29 Jul 2023 press release). The duplicate list is removed. Files: `src/journey/JourneyApp.tsx`, `src/journey/Journey.module.css`.
- **Print:** listen buttons inside intake questions are hidden when printing.
- **Tests:**
  - new `tests/unit/qa-round2.test.ts` and `tests/e2e/qa-round2.spec.ts`;
  - `tests/e2e/helpers/design-checks.ts` treats a radio inside its label like a checkbox (WCAG 2.5.8, not a weakening);
  - `tests/unit/speech-api.test.ts` now keeps the ledger in a temporary directory;
  - `journey.spec.ts` checks the third step that applies to the chosen answers (previously the third array element) and clicks the first-play label;
  - `design-review.spec.ts` uses the first-play label.

  No assertion was removed or loosened.

Regression proof: with the amount rule and the speech normalisation temporarily reverted, 5 of the new unit tests failed (4 "unspoken amount" cases and the TTS-submission test). Before the fixes, the reproduction run of the browser spec had 18 failures.

## C. Test counts (final `npm run verify`)

| Check | Result |
|---|---|
| Secret scan | 0 findings, 182 files |
| Lint / typecheck | clean |
| Unit tests (Vitest) | 224 / 224 (was 182) |
| Build | OK |
| Browser tests (Playwright, chrome + chrome-silent-mic) | 308 / 308 (was 266) |
| Headed QA evidence run | 42 / 42 |

## D. Screenshots, traces, report

- HTML report with every screenshot, a trace per test and the print PDFs: `design-review/qa-report/index.html` (gitignored). Open it with `npx playwright show-report design-review/qa-report`.
- Annotated defect screenshots ("DEFECT-…", pink outlines) are attached automatically when an overlap is found. None were produced in the final run.
- Mobile screenshots: Tamil topic and outcome at 320, 360 and 390 px; action screen at 390 px. Desktop: every BUG-07 test ends at 1280 px.
- Timing evidence: `tts-timing.json` is attached to the timing test.

## E. Accessibility and responsive results

- Widths 320, 360, 390, 430, 768 and 1280, in ta, hi and en, on the topic, intake, explain, teach-back and action screens: nothing is hidden behind the voice bar after scrolling to the bottom. The design checks pass at every width: clipping, Indic vowel-mark clip risk, leading, overlap, horizontal overflow, small targets and duplicate names.
- Keyboard: 80 Tab stops on the Tamil action screen at 390 px, none obscured.
- Short viewport (390×420, as with the keyboard open) at 200 % text: no overflow, nothing hidden. It now also passes with a classic Windows scrollbar.
- The existing axe-core and forced-colours suites still pass. The Welcome screen has no voice bar, so it is not part of the overlap test.

## F. Speech findings

- Text now sent to TTS for Tamil amounts: "மாதம் ஆயிரம் ரூபாய் …". The unit test asserts the submitted text contains "ஆயிரம் ரூபாய்" and no "₹".
- Mock timing (demo tone, not speech), from click to playback:

  | Play | Click to playback | Server total | Provider |
  |---|---|---|---|
  | First | 1.18 s | 286 ms | 157 ms |
  | Replay | 1.29 s | 502 ms | 251 ms |

  The mock has no cache.
- Live evidence from earlier today (not re-measured; no new paid calls): TTS took about 1.6 s for a 91-character text. The explanation is about 540 characters, which explains the reported 3–4 s first play. Live replays come from the server cache (no provider call). The delay itself is not reduced; it is now visible and cancellable. Splitting the speech into sentences, or warming the cache ahead of time, would cut it but costs credits: an owner decision.

## G. Needs human verification

1. Listening test with a native Tamil speaker: does Bulbul say "ஆயிரம் ரூபாய்" naturally, and how does it read digits such as "6 முதல் 12"? The same for "एक हज़ार रुपये" in Hindi.
2. A real-microphone run of the updated journey: the owner's physical microphone. Automated tests use a simulated microphone.
3. A native review of the new Tamil and Hindi strings (still drafts), especially the bank steps and "Listen to the explanation".
4. A visual check of the compact source panel and the Tamil confirmation panel: the automated checks cannot judge taste.
5. Live first-play latency on the final build. This needs a few credits and owner approval.

## H. Remaining defects and limitations

- Live first-play latency of about 3–4 s for the explanation remains (see F).
- The teach-back rules are pattern-based. Unusual phrasings, Tanglish spellings outside the list, and numbers spoken as words other than "thousand" may be missed. The verdict then errs towards PARTIAL or UNCLEAR, never a false UNDERSTOOD.
- When the audio is playing, both the voice bar and the content button are labelled "Stop", for that moment only.
- Safari, iOS and Android are still untested.

## I. Docker isolation (read-only inspection; no Docker commands run)

`docker-compose.yml`:
- one service, `nammavazhi`, with its own image tag `nammavazhi-ai:local`;
- port bound to `127.0.0.1` only;
- a named volume `nammavazhi-usage` for the ledger;
- no `env_file`;
- `restart: "no"`;
- no shared networks or external volumes declared.

`Dockerfile`:
- non-root `node` user;
- a `VOLUME` for the ledger.

`.dockerignore` excludes `.env*` (except the example), `.git`, `.next` and test output. Nothing in the configuration refers to any other local project. The earlier successful Docker evidence (healthy at 127.0.0.1:3300, about 928 MB image) is retained; **the image was not rebuilt with today's fixes**, so it predates this gate.

## J. Submission readiness

- **GitHub:** not ready to publish. The owner must approve the commit author identity (a no-reply address) and the licence, then follow `docs/submission/public-release-plan.md`. Nothing has been pushed.
- **YouTube:** ready to record after the owner's live re-test on this build (`docs/submission/demo-script.md`, `recording-checklist.md`). The demo script should mention the new "not sure" bank answer only if it is shown.
- **PDF deck:** the draft exists. The test numbers on the slides need updating to 224 unit and 308 browser tests, then rebuild with `node scripts/build-deck.mjs`; the team slide is still to be filled.
- **Docker:** a rebuild with today's fixes needs owner approval (prohibited during this gate).
