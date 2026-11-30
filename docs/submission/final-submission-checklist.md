# Final submission checklist (Scaler × Wispr HackOS 2026, Round 2)

Deadline: **30 Nov 2026, 11:59 PM IST** (as shown on the dashboard). The form accepts **one** final submission, so complete every line before pressing Submit. Each item is the owner's to tick; nothing here has been submitted.

## Required by the form

| # | Item | How to check | Status |
|---|---|---|---|
| 1 | Project name: **NammaVazhi AI** | Same spelling in the form, README, deck and video title | ☐ |
| 2 | Extension of the Round 1 idea | The form text links this build to the owner's Round 1 submission (owner to confirm the wording) | ☐ |
| 3 | Theme: **Inclusive Education** | Matches the deck's title slide | ☐ |
| 4 | State: **Tamil Nadu** | The demo covers Pudhumai Penn (Tamil Nadu) only; other states are answered "not covered" | ☐ |
| 5 | **Public GitHub repository** works | Open the URL in a logged-out browser window; the README renders; `.env.local`, `.nammavazhi-usage/`, recordings and `CLAUDE.md` (if excluded) are absent. Follow `public-release-plan.md` | ☐ |
| 6 | **Docker Compose starts without secret keys** | A fresh clone runs `docker compose up --build` and opens `http://localhost:3000` in demo mode. The current compose file has **not** been run in Docker yet: see the verification plan in `docker.md` (needs the owner's approval) | ☐ |
| 7 | **YouTube video**, public or unlisted, **at most 3:00** | Open the link logged out; check the length, sound, captions if any; no key, `.env` file, terminal with variables or dashboard on screen | ☐ |
| 8 | **Pitch deck PDF**, at most 10 MB | `docs/submission/NammaVazhi-AI-pitch-deck.pdf`: 13 pages, about 1 MB; opens in a browser and a PDF reader | ☐ |
| 9 | No secrets published | `npm run check:secrets` passes before the first commit; GitHub secret scanning and push protection are on | ☐ |
| 10 | Links stay accessible until **at least 2 Dec 2026** | Do not make the repository or video private, rename them or delete them after submitting | ☐ |
| 11 | Deadline not passed | Submit with a margin before 11:59 PM IST, not at the last minute | ☐ |

Optional: a public live application link. Not provided (no deployment); say "Not deployed; runs locally and in Docker".

## Before pressing Submit

- [ ] Every link in the form opened once from a logged-out browser window.
- [ ] Video description: states that Tamil and Hindi text are drafts, that the demo covers Tamil Nadu's Pudhumai Penn only, and whether any part used demo mode.
- [ ] Known limitations stated honestly (see the README): facts from a 2023 press release; some items unverified; Safari, iOS and Android untested; guidance, not an official eligibility decision.
- [ ] Pre-event work disclosed as in the development log (foundation built 21–23 Nov 2026; everything specific to the problem from 27 Nov 2026).
- [ ] After submitting: record the date, links and commit hash in `docs/development-log.md` and `readiness-checklist.md`.
