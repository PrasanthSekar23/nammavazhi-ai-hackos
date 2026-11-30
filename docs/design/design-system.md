# NammaVazhi design system: Kolam, Margazhi Dawn

Phase 1b-A foundation. Direction provisionally approved; final approval is given on rendered screens (`npm run design`, then open `/design`).

## Idea

Kolam are drawn in white rice flour on the swept threshold at dawn, especially in Margazhi. The interface follows that scene:

- **Rice-white reading surfaces** (`canvas #F7F7F3`, `surface #FFFFFF`), deliberately neutral rather than cream.
- **One signature element:** a pre-dawn indigo "threshold band" (`dawn #1B2140`) holding the welcome lattice and the voice bar. Nothing else is dark.
- **Few boxes.** The explanation is plain text on the canvas; facts and sources are divided lists; steps are joined by the path's connector. The teach-back verdict is the one raised surface on its screen.
- **Turmeric** (`#E8A317`) is only the user's voice (mic, recording, the rule beside the user's words, the "Say it back" line). **Indigo** is actions and the current journey stage. **Mango-leaf green** is understanding (full or partial) and done. **Kumkum** (`#B1251B`) is only for system errors, never for a learner's mistake: misunderstandings are shown in indigo, and "Clear this session" is a calm secondary button.
- **Original kolam geometry**, generated in `src/core/design/kolam.ts`: dots (pulli) with two strands woven around them so each dot sits in its own loop. Used for the voice ring (8 dots), the welcome lattice and the brand mark. No downloaded artwork.

## Tokens

Source of truth: `src/core/design/tokens.ts`. `npm run tokens` regenerates `src/ui/theme/tokens.css`; a unit test fails if they drift. The `/design` page shows every token, every approved colour pairing with its computed WCAG ratio, and type specimens in all three scripts.

| Group | Values |
|---|---|
| Colour | 25 named colours; 48 approved pairings, all unit-tested (text ≥ 4.5:1, graphics and boundaries ≥ 3:1) |
| Type sizes | 13, 14, 16, **18 (reading default)**, 22 px, then fluid 2xl, 3xl, display (`clamp()` with a rem term so zoom works) |
| Line height | Latin body 1.5; Tamil 1.7; Devanagari 1.65. Headings 1.2 / 1.4 / 1.35. Display 1.08 / 1.32 / 1.32 |
| Display scale | Tamil 0.84, Devanagari 0.94 (long Tamil words); Tamil heading scale 0.92 |
| Spacing | 4-point scale in rem: 4 … 96 px |
| Radius | 6, 10, 16, 24, 32 px, pill; varies by role |
| Motion | 80 / 160 / 240 / 400 ms; draw 1200 ms (welcome only); trace 1600 ms (processing) |
| Sizes | targets ≥ 48 px; top bar 56; voice bar 90 (compact 64); mic disc 48 in a 60 px ring (36 in 56 compact). Reduced from 104 and 72 on 30 Nov 2026 (owner: the bar took too much reading space) |

Breakpoints (media queries use em): phones < 600 px (small phones 320–360), tablet 600–1023, desktop ≥ 1024 (reading column + reference pane). The journey path stays in the top bar at every width: phones show the current stage with "n/3", tablets add every node, desktops name every stage.

## Typography

- **Display and labels:** Anek (Latin, Tamil, Devanagari), weight 600. **Body:** Mukta (Latin, Devanagari) and Mukta Malar (Tamil), weight 400. All SIL OFL 1.1, self-hosted (`src/assets/fonts/`, with licences and hashes).
- Each script subset has its own `unicode-range`; a page downloads only the scripts it shows. Measured first view: English ≈ 41 KB, Tamil ≈ 90 KB, Hindi ≈ 235 KB of fonts (budgets 60 / 120 / 260 KB are tested). Language names written in another script (language switcher, welcome choices) use name-only subsets of Anek (1.5 KB Tamil, 2.9 KB Devanagari), so they match the design without downloading the whole script.
- `font-synthesis: none`: no fake bold or italic. Bold text uses the display family.
- Every element carries the right `lang`; `<html lang>` is set on the server (via `src/proxy.ts`), and titles are localised. Code-mixed speech (Tanglish, Hinglish) is shown in the language's own script with English words in Latin. Body font and line height are re-applied at each `lang` boundary.
- Small labels (speaker names, evidence status, badges) use the body face at 400 in the muted colour, so headings and content carry the weight.
- Labels wrap at spaces and are never truncated; as a last resort on 320 px phones, a word longer than the line may break inside the word rather than overflow.

## Voice states

| State | Ring (on the dawn band) | Disc | Status line |
|---|---|---|---|
| Idle | Rice-white dots and strands at rest | Turmeric, mic | "Ready to listen" (works for touch, mouse and keyboard) |
| Recording | Turmeric; dots ripple with the **live microphone level** | Turmeric, stop | "Listening…" + timer of 0:25; "Recording stops in 5 seconds" once, at 0:20; "We can't hear you yet" (hollow dots) after 3 s without speech |
| Too quiet | Hollow dots, faint strands | Turmeric | "We can't hear you" + Record again / Type instead at the top of the content (no speech heard, or 8 s of silence) |
| Processing | One strand traces around the dots | Muted, busy | "Processing…"; in mock mode "Making a simulated transcript…" |
| Review | Dimmed; transcript check sheet | Muted | "Check what we heard"; in mock mode "Check the simulated transcript" |
| Speaking | Mango-leaf green; dots follow the clip's loudness | Rice-white, mic (interrupt) | "Preparing audio…", then "Speaking…"; in mock mode "Playing a demo sound, not speech" + Stop |
| Error | Static kumkum ring | Rice-white | "The microphone stopped" (microphone errors) or "Your recording wasn't processed" (service errors); the full title and recovery steps are in a notice at the top of the content (announced once) |

Reduced motion: no tracing or scaling; the ring becomes a level meter (dots light clockwise) and processing shows a dotted strand. State is always also shown as text.

Standard voice bar: status line over a 60 px ring row (90 px). Compact (64 px, one row) on viewports shorter than 600 px, i.e. with the keyboard open or in landscape. Typing replaces the controls with a **visibly labelled** text field ("Type your question" / "Type your answer" above it, about 80 px in total), send, and "use voice"; focus moves to the new control, and one status element stays in place so every change is announced. The mic is described as "Tap to start and tap again to stop, or press and hold to talk. Recordings stop after 25 seconds." On desktop the bar floats over the main column.

**Mic gestures (Phase 1b-B):** a tap (or Enter/Space) starts and a second tap stops; pressing and holding for at least 450 ms (pointer, or holding Space) records until release. Escape cancels a recording (nothing is sent) or stops playback, except inside the dialog or a menu, and never during IME composition. The microphone is requested only by these actions, or once right after "Start speaking" on the welcome screen.

Every voice action has a non-voice path (Type, the transcript check, links). The transcript check is a native `<dialog>`: the transcript is shown as text with **Edit** (turns it into a field), **Confirm**, **Record again** and Cancel (also Escape or a tap outside); it returns focus to the mic. A mock transcript carries a "Simulated transcript" badge and says it was not recognised from the user's voice. Amounts, dates, phone numbers and other numbers are listed under "Check these details" and must be ticked as correct before Confirm works (changing a detail un-ticks it). Ctrl/⌘+Enter confirms, never during IME composition. Nothing is used until it is confirmed; confirmed answers appear under "Your confirmed answers", each saying how it was made (spoken and confirmed, corrected, or typed).

Errors: every error notice has a recovery action (Try again, Send again with the recording kept on the device, or Record again) plus "Type instead"; after three failures in a row typing becomes the first action and the notice says typing works just as well. In mock mode a caption under "Listen" says it plays a demo sound for now.

## Components

- `src/ui/primitives`: Button (6 variants, link or button, ≥ 48 px, wrapping labels), Badge, Notice (error, caution, info), Icon (20 original icons), Stack, Cluster.
- `src/ui/shell`: AppShell (ribbon, sticky top bar, content grid, sticky voice bar row), TopBar, LanguageSwitcher (segmented control ≥ 600 px; disclosure menu on phones), KeyboardInset, DocumentLang.
- `src/ui/voice`: KolamRing, VoiceBar, TranscriptReview (native `<dialog>`).
- `src/ui/journey`: JourneyPath (data-driven stages), Turn and Explanation (edited-transcript layout, numbered fact references), FactList, StepList, SourceList, VerdictPanel (four verdict glyphs; no scores).
- `src/ui/brand`: KolamMark, KolamPattern.

Components are presentational. They take resolved strings, so screens can be server-rendered, and they never import prototype data, server or provider code (enforced by ESLint).

## Acceptance criteria (design targets)

Automated in `tests/e2e/design-foundation.spec.ts` for every screen × language × width (320, 360, 390, 430, 768, 1280) plus every voice state, error and verdict:

1. No horizontal scrolling; no control outside the viewport.
2. Touch targets ≥ 48 × 48 px (inline fact references ≥ 24 px).
3. No overlapping controls or text; no ellipsis; no clipping container around Tamil or Devanagari text.
4. Every Tamil/Devanagari run is inside the matching `lang`; Indic line height ≥ 1.3.
5. Computed text contrast ≥ 4.5:1 (≥ 3:1 for large text); token pairings unit-tested.
6. Keyboard: every control reachable, visible ≥ 2 px focus outline, never hidden behind the sticky bars; skip link first; language menu and mic operable by keyboard.
7. Reduced motion: no running animations. Without it, the processing trace does run.
8. Short viewport (simulated keyboard): composer, send, use-voice and language menu stay in view; voice bar ≤ 72 px; typing bar with its visible label ≤ 88 px.
9. Each language downloads only its own script's fonts, within its byte budget; no request leaves the app; no browser errors.
10. Focus is never lost: it moves to the text field or mic when the mode changes, returns to the mic after the transcript check, and follows "Try again".
11. No dead ends: the welcome screen leads into the conversation on every width; the voice flow (record, check, confirm) works on every screen; summary actions report their result.
12. Voice Lab (`tests/e2e/voice-lab.spec.ts`, `voice-silence.spec.ts`): real capture with Chrome's fake microphone and synthetic audio; every error has a recovery and a typed alternative; the microphone is released and audio stopped on every exit path.
13. axe-core (WCAG 2.0–2.2 A/AA) finds no violations on any screen in any language, including the dialog, errors and typing (`tests/e2e/accessibility.spec.ts`); in forced-colours mode every control keeps a visible boundary.

Manual, by the owner: premium quality on rendered screens (`design-review/index.html` and the live `/design` preview), on a real phone where possible.

Review screenshots are generated separately (`npm run design:screenshots`, Playwright project "screenshots") so the checks stay fast.

**Not yet automated:** pixel baselines, real Windows High Contrast themes (only Chrome's forced-colours emulation is tested), and real-device keyboard, TalkBack, VoiceOver and NVDA testing.

## Ownership for parallel agents (later phases)

When parallel coding agents are approved, each works in its own worktree and owns only its paths:

| Path | Owner |
|---|---|
| `src/core/design/**`, `src/ui/theme/**`, `src/ui/primitives/**`, `src/ui/shell/**`, `src/app/globals.css` | Coordinator (shared foundation; changes by request) |
| `src/ui/voice/**`, `src/browser/**`, `src/core/voice/**`, `src/core/audio/**` | Voice agent |
| `src/ui/journey/**` | Journey UI agent |
| `src/prototype/**`, `src/app/design/**` | Design-preview agent (development only) |
| `tests/e2e/**` | QA agent (with the owning agent) |

`.claude/worktrees/` is already ignored by Git, TypeScript and ESLint, and the end-to-end port can be set with `NAMMAVAZHI_E2E_PORT`.
