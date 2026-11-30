# Bottom-bar correction gate (30 Nov 2026)

Only BUG-01 and BUG-02 were fixed. Both were reproduced first by `tests/e2e/qa-bottom-bar.spec.ts` (17 tests, real scrollbars, simulated microphone, demo mode). The reproduction run: 15 failures. Evidence: `design-review/bottom-bar/before/`, `before-report/`, `after/` and `after-report/` (gitignored).

## BUG-01: decision buttons under the voice bar

**Reproduced.** After a question, the topic screen ("ஆம், தொடருங்கள்" / "வேறு ஏதாவது கேளுங்கள்") opens at the top of the page, and there the buttons were under the bar:

| Screen size | Buttons (px) | Bar top (px) |
|---|---|---|
| 1366×657 | 628–676 | 559 |
| 1280×720 | 628–676 | 622 |
| 1536×730 | 628–676 | 632 (only 4 px visible) |
| Phones | far below | (behind the bar) |

A real mouse click at the button's position hit the bar.

**Root cause.** Scroll alignment, not bottom space: scrolled to the end, the buttons already cleared the bar by about 80 px. A forward move scrolled to the very top (`scrollTo(0)`), and nothing checked whether a decision screen's buttons fit above the bar's actual rendered height.

**Fix** (`src/journey/JourneyApp.tsx`):
- The topic screen's (and the out-of-scope answer's) button row is marked `data-stage-actions`.
- When such a screen opens, after scrolling to the top, the page scrolls just far enough for that row to sit 16 px above the bar's measured top (`getBoundingClientRect`, not a fixed value).
- On a large screen nothing moves. On a short laptop or a phone the screen scrolls past the title to the question being asked.
- Focus goes to the heading if it is visible, otherwise to the question asked (`data-stage-focus`), unless focus is deliberately in the voice bar or a dialog.

## BUG-02: typing bar

**Reproduced.**
- The label ended at 689 px and the field started at 688 px: 0 px between them, in ta, hi and en at every size.
- The voice and Send buttons were 48 px discs beside a 48 px field.
- The voice button's hover rule (the `background` shorthand) reset the clipping, so the disc also jumped in size on hover.

**Root cause.** The previous gate set the composer's row gap to 0 to save height. The two round buttons were drawn at their full 48 px target size.

**Fix** (`src/ui/voice/VoiceBar.module.css`):
- **Label:** 8 px from the bar's top edge, a 6 px gap to the field.
- **Bar spacing:** 12 px side padding, 8 px between the controls.
- **Buttons:** "Use voice" and Send keep **48 × 48 px targets**, but their background is clipped to a **40 px disc**.
- **Hover:** the rule uses `background-color`, so the disc no longer grows.
- **Height:** the compact typing bar stays within the approved 88 px design limit (an existing test).
- **Field:** the field is 48 px tall (the project's target rule) and gets more of the width (at least 60 % on phones, 75 % on desktop).
- Enter and Send still submit exactly once, the caret follows a long answer, and composition (IME) handling is unchanged.

## Tests

| Check | Result |
|---|---|
| Focused regression (`qa-bottom-bar.spec.ts`) | 17 / 17 (also headed, a trace per test) |
| Full `npm run verify` | secret scan 0 findings; lint and types clean; 253 / 253 unit; 380 / 380 browser |

Changes to earlier tests, both because the owner's new requirements replace older ones:
- `qa-final.spec.ts` BUG-14: the topic screen is now checked for "decision buttons clear of the bar with the minimum scroll" instead of "scrollY 0" (BUG-01 replaces that for this screen).
- `qa-ui-final.spec.ts` UI-05: the typing-bar height limit is 90 px instead of 80 px, because the label now needs to be separated from the field (BUG-02). The existing 88 px design test still passes.

Found and fixed in the new specs themselves: setting `launchOptions` (to show real scrollbars) replaced the project's simulated-microphone flags, so the spoken-question test sometimes recorded no audio. The flags are now repeated in both specs.

Observed, not changed (outside this gate): the existing Voice Lab test "tap to start and stop" failed intermittently today, 3 to 6 of 10 runs. It failed equally with the previous stylesheet (0/10 then 5/10), so it is not caused by these changes. It stops recording right after the first loud moment of the simulated audio, which makes it sensitive to machine timing. It passed in the final full run.

## Remaining limitations

- On a short laptop (for example 1366×657) and on phones, the topic screen's title scrolls up out of view so that the decision is visible; scrolling up shows it. On larger screens nothing scrolls.
- Content still passes under the sticky bar while scrolling, as with any sticky bar. Every action can be brought fully above it.
- Safari, iOS and Android are untested.
