# Final release-blocking UI gate (30 Nov 2026)

These fixes come from the owner's manual test of the previous build. Each issue was first reproduced by `tests/e2e/qa-ui-final.spec.ts` (28 tests). The spec shows **real scrollbars**, as in Chrome on Windows; headless Chrome hides them, which hid some layout problems from earlier tests. All runs were in demo mode: no paid calls, no Docker commands, no commits.

The reproduction run before any fix: **15 failures**. The report is in `design-review/final-ui/before-report/` and the screenshots in `design-review/final-ui/before/`.

| Issue | Before | Root cause | Fix |
|---|---|---|---|
| UI-01 kolam too fast | The whole reveal took 1.2 s. | Each strand drew in 0.9 s, with starts spread over only 0.3 s; the dots all appeared at once. | The dots appear in a 0.7 s sweep, then each strand draws in 2 s, starting over 1.8 s: about 4.5 s in total. It is decoration only: the buttons work at once. With reduced motion, animation is off and the complete kolam is shown. The finished kolam stays. |
| UI-02 Welcome band and scrollbar | The blue band ended 3–5 px above the page bottom in hi and en at every desktop size, leaving a light strip. A horizontal scrollbar was not reproducible: 0 overflowing sizes out of 480 window sizes, at device pixel ratios 0.9, 1, 1.1, 1.25 and 1.5, including during page load. | The band height was a guess: `100dvh − top bar − 2.5rem` for the notice ribbon, which is shorter in hi/en. The hero inset used `100vw`, which includes a vertical scrollbar's width and is the usual cause of a horizontal scrollbar when a page is 1 px too tall. | The Welcome screen fills the height through the shell's flex column, so the band always reaches the bottom. The inset uses the Welcome screen's own width (`cqw`), which excludes the scrollbar. Tested with and without a forced vertical scrollbar. |
| UI-03 bar covers controls | Every action on the intake, explanation, teach-back, action and unsupported-scope screens could already be scrolled above the bar and clicked, at 390×740, 390×500, 768×1024 and 1366×657 (mouse, touch and keyboard checks). Reproduced: opening the text field scrolled the page (120 px → 816 px on a phone), pushing content away. | The bottom `scroll-padding` added for the bar also applied to the text field inside the bar, so the browser treated the field as hidden by its own bar. | Controls in the bar cancel that padding (`scroll-margin`), and every programmatic focus on the bar uses `preventScroll`. The bar is also smaller (UI-05). |
| UI-04 new answers out of view | A typed teach-back answer's verdict appeared below the visible area, and was not announced. | Nothing scrolled to it or announced it. | The answer and its verdict are scrolled into view (smoothly, or instantly with reduced motion). Focus stays where it is, for example in the text field. There is no scroll while recording, checking a transcript, or while the text field holds a new answer. A persistent status region announces the verdict. Forward navigation (open at the top) is unchanged. Source links with browser Back were checked, and Back already returns to the previous position. |
| UI-05 oversized bar | The voice bar was 106 px; the desktop band 130 px; the field's label touched the bar's top edge. | A 72 px ring row, a 1.5rem status line and 24 px desktop padding. | Voice bar 90 px (60 px ring, the 48 px mic disc unchanged, status line 1.25rem); desktop band 98 px; typing bar 78 px with its label 6 px inside the edge. Every control in the bar is still at least 44 × 44 px (most 48). The tokens and `docs/design/design-system.md` are updated. |
| UI-06 ticked document still "Unverified" | This is intentional: a tick is her own progress, while "Unverified" is about the source. Nothing said so. | The two statuses had no labels. | Each document shows "Prepared" or "Not prepared yet" (hers), and separately "Official requirement: Unverified" (the source). Both are linked to the checkbox as its description for screen readers. A tick never changes the official status. In print, the badge stays and "prepared" is left off; on paper the box is ticked by hand. |
| UI-07 question spacing | 0 px between a question and its choices. | The question is a fieldset `<legend>`, which sits outside the fieldset's flex layout, so its `gap` never applied. | The legend is floated (so it becomes a flex item); gaps are 16 px between question and choices and 12 px between choices. Tested in ta and hi at 320, 390 and 1366 px. |

Found during the full run: the extra document status line pushed the **Tamil print to 3 A4 pages**. The 2-page limit was tested before and passes again. The fix: print rules placed after the document rules so they win, and long lists (documents, contacts) may break between items, never inside one.

## Results

| Check | Result |
|---|---|
| Secret scan | 0 findings |
| Lint / typecheck | clean |
| Unit tests | 253 / 253 |
| Browser tests (`npm run verify`) | 363 / 363 (was 335; +28) |
| Headed evidence run | 28 / 28, a trace per test: `design-review/final-ui/after-report/` |
| After screenshots | `design-review/final-ui/after/` |

## Test corrections (not weakening)

- **UI-06, Hindi:** "असत्यापित" (unverified) contains "सत्यापित" (verified). The check now removes the "unverified" word and then requires that "verified" does not appear, which is just as strict.
- **Source-link Back:** the first version assumed the page was at the top before the click, but the click itself scrolls to the link. The test now requires Back to return to the exact position at the click (±2 px). With the fix removed, the test still passed, which showed there was no defect: the extra code was removed.

## Remaining limitations

- The owner's horizontal scrollbar could not be reproduced in automated Chrome. The likely cause (`100vw`) is removed, and a test now checks with a forced scrollbar.
- Content still passes under the sticky bar while scrolling. Every action can be brought fully above it.
- On the action screen, the text field's label reads "Type your question" (the intake wording). This was not reported, and was left unchanged.
- Safari, iOS and Android are untested.
