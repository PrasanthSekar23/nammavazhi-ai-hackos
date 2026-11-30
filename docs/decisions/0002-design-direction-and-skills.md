# 0002 — Design direction, skills and Phase 1b-A

- **Status:** Accepted (design direction provisional until the owner reviews rendered screens)
- **Date:** 2026-11-23
- **Decided by:** Product owner, after the skill review and design specification

## Context

Before any interface code, the owner asked for a review of design skills and a premium visual direction for web and (later) mobile. Phase 1b-A was then approved: design foundation and local visual prototypes only, with mock states and no real providers.

## Decisions

1. **Direction A′ "Kolam: Margazhi Dawn"** is the provisional visual direction. Final acceptance requires reviewing actual rendered designs, never ASCII wireframes or descriptions alone.
2. **Anthropic's official `frontend-design` skill** is the preferred design guidance. Its principles were applied from the pinned source (`anthropics/skills` commit `e4bb5d96`, Apache-2.0); it is **not installed**. Any project-local skill installation must be proposed separately.
3. **A project skill `nammavazhi-design`** may be planned; its files are not created yet.
4. **UI UX Pro Max is not installed and its scripts are not run.** Reason: its plugin installs seven skills, including scripts that call paid image APIs and load `.env` files and keys from the user's global environment. General UX checklist ideas may be used with credit.
5. **Accessibility and visual criteria** from the specification are design targets. The mobile voice bar is 104 px (64 px compact); budgets and screenshot thresholds were revised to be realistic (see `docs/design/design-system.md`).
6. **Tamil, Hindi and English are first-class.** Every translation is a draft until a named reviewer signs it off (`TRANSLATION_REVIEW` in `src/core/i18n/locales.ts`).
7. **Premium quality across mobile and desktop**, judged on rendered screens.
8. **Adaptable to the Round 2 challenge:** topics enter only through validated content packs (`src/core/content/content-pack.ts`); reusable components never hard-code a scheme (unit-tested).

## Consequences

- The `/design` preview and prototype screens are development-only. They return 404 unless `NAMMAVAZHI_DESIGN_PREVIEW=1`, and always show a "prototype / simulated / fictional / draft" ribbon.
- Sample content is a fictional "College Support Scheme" so prototypes never spread unverified facts about a real scheme.
- Pixel-comparison baselines are created only after the owner approves the rendered design.
