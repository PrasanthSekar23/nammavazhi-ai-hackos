# Final UI correction gate report (30 Nov 2026)

Owner-authorised focused fixes only. Every issue was reproduced by a new automated test before it was fixed: `tests/e2e/qa-final.spec.ts` (27 browser tests) and `tests/unit/scope.test.ts` (29 unit tests). All runs were in **demo (mock) mode**. There were no paid calls, no Docker commands and no commits.

## Reproduction and root causes

The reproduction run before any fix: **21 of 27 browser tests failed**. The report is in `design-review/final-gate/before/`.

| Issue | Evidence before the fix | Root cause |
|---|---|---|
| BUG-11 zoom | On a 1920 px screen at 67 % zoom, the language list was **0 px** wide and labels wrapped onto 9 lines. At 80 % it was 64 px wide; at 100 % on 1920, 304 px. | From 600 px up the choices panel is capped at 44rem. On desktop its right padding grew with the viewport, `(viewport − shell) / 2 + gutter`, to line up with the top bar. Zooming out widens the CSS viewport, so the padding consumed the whole panel. |
| BUG-12 introduction | At 1366×657 the description ended at 889 px and the buttons at 742 px, below the fold. The same happened at 1280×720 and 1536×730. | The kolam was fixed at 22rem and sat above the headline, and the headline was sized by width only. |
| BUG-13 bar covers content | Focused document checkboxes on the action screen had their label rows under the bar at all four sizes, e.g. row 526–657 px with the bar top at 634 px. The intake result also appeared below the bar. | The browser scrolls only the small checkbox into view, not its row. `scroll-padding-bottom` was a fixed estimate rather than the bar's real height, and the newly shown intake result was not brought into view. |
| BUG-14 scroll position | The intake screen opened at scrollY 250. | Stages change within one page, and nothing reset the scroll position or moved focus. |
| BUG-15 Tamil details panel | The heading "இந்த விவரங்களைச் சரிபாருங்கள்" sat on the yellow panel's top border; the legend's box started above the border's inner edge, straddling the line. | It is a `<legend>`, which browsers draw across the fieldset border, so the tall Tamil vowel signs crossed the line. |
| Out of scope | "My daughter is joining college in Karnataka…" was answered "In Tamil Nadu, the scheme for this is Pudhumai Penn" and led to the Tamil Nadu eligibility questions. The same happened in ta, hi and en, and for another scheme (Kanyashree). | Topic matching only looked for generic words (college, scholarship, daughter). It had no notion of region or of other schemes. |

## Fixes

- **BUG-11/12** (`src/journey/Journey.module.css`, desktop only):
  - the panel has fixed side padding and its content is capped at 30rem and centred;
  - the kolam (`clamp(6rem, 100dvh − 34rem, 22rem)`) and the headline also scale with the viewport height;
  - spacing is slightly tighter.

  The Kolam design is unchanged.
- **BUG-13:**
  - new `src/ui/shell/BarClearance.tsx`, mounted by `AppShell`, measures the bar band's real height into `--nv-bar-clearance`, which `scroll-padding-bottom` in `globals.css` uses;
  - on **keyboard** focus, a control whose row is under the bar is scrolled into view. Pointer focus is excluded, because scrolling between press and release would cancel a tap;
  - the intake result scrolls into view when the last answer is chosen;
  - document names stay beside their checkboxes.
- **BUG-14** (`src/journey/JourneyApp.tsx`):
  - a navigation counter that only forward moves and "Start again" increment;
  - each move scrolls to the top and focuses the new `h1`, unless focus is deliberately in the voice bar (recording or typing) or a dialog;
  - a refresh restore is not counted, so it is untouched.
- **BUG-15** (`src/ui/voice/TranscriptReview.module.css`): the legend is floated, so it is laid out as a heading inside the panel.
- **Out of scope:**
  - packs now declare a `scope`, with a region plus cues for other regions and other schemes, in English, romanised, Tamil and Hindi (`src/core/content/journey-pack.ts`, `src/content/pudhumai-penn.ts`);
  - `scopeOf()` decides; another state or scheme wins over topic words;
  - the topic screen then shows "Not covered yet":
    - her words;
    - that this prototype has verified information on one scheme only (Pudhumai Penn, Tamil Nadu);
    - that no eligibility advice is given;
    - to check with the official department of the state government concerned, or the college;
  - only "Ask something else" is offered: no Continue, no summary;
  - unrelated questions also get the scope sentence and the official-department pointer;
  - no links, contacts or criteria were invented;
  - new strings are in ta, hi and en (drafts).

## Results

| Check | Result |
|---|---|
| Secret scan | 0 findings, 187 files |
| Lint / typecheck | clean |
| Unit tests | 253 / 253 (was 224; +29 scope tests) |
| Browser tests | 335 / 335 (was 308; +27 final-gate tests) |
| Headed evidence run | 27 / 27, a trace per test: `design-review/final-gate/after/` |

During the headed run one of the new tests measured against the window width instead of the layout width: headed Chrome on Windows shows a 14 px scrollbar. It now uses the page's layout width; the criterion is unchanged.

## Screenshots

`design-review/final-gate/screens/` (gitignored):
- before and after the Welcome fix at 1366×657 and at 1920 at 67 % zoom;
- the Welcome screen on a 390 px phone;
- out-of-scope screens (en at 390 px, ta at 1366 px);
- a keyboard-focused document row on a phone.

The before and after HTML reports hold every other screenshot: zoom levels, stages and the Tamil review panel at 320, 390 and 1280 px.

The BUG-15 "before" screenshot was examined during reproduction but not kept: later runs overwrote it.

## Remaining

- While scrolling, content still passes under the sticky bar, as with any sticky bar. Nothing is unreachable: the end of the page clears the bar, and keyboard focus is kept clear of it.
- Out-of-scope detection is keyword based. A state or scheme not on the lists falls to "unmatched", which states the scope and asks before continuing. It never silently gives Tamil Nadu advice for a listed region, but an unlisted region would reach the confirmation question.
- Safari, iOS and Android remain untested; zoom was emulated through the CSS viewport and device pixel ratio in Chrome.
