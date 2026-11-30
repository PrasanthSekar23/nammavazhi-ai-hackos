# Public release plan (GitHub)

> **Status: nothing has been published.** As of 30 Nov 2026 the repository is local only: there is no Git remote, no GitHub repository, no commit, no push and no deployment. This plan is to be carried out **only after the owner explicitly approves publishing**, and each step marked *Owner* is the owner's own action.

The hackathon submission asks for a public repository. The goal is to publish the current code once, cleanly, with no secret, personal email address, real voice recording or local data in the files or the history.

## 0. Decisions the owner makes first

| Decision | Options | Notes |
|---|---|---|
| Publish at all, and when | Approve / not yet | Required before any step below. |
| Licence | Keep "all rights reserved" (`"license": "UNLICENSED"` in `package.json`, no `LICENSE` file), or choose an open-source licence (for example MIT or Apache-2.0) | A public repository without a licence can be viewed but not reused. If a licence is chosen, add a `LICENSE` file and update the `license` field in `package.json` together. The fonts in `src/assets/fonts` keep their own OFL licences either way. |
| Commit author | The owner's GitHub **no-reply** address (`<id>+<username>@users.noreply.github.com`, shown under GitHub → Settings → Emails) | Never a personal Gmail or work address. |
| Repository name and visibility path | Create as **private** first, check, then switch to public; or create public directly | Private-first allows one last review on GitHub before anyone can see it. |
| What to include | Code, tests, docs, deck and PDF, deck screenshots | Excluded by `.gitignore`: see step 2. Real voice recordings are never included. |
| `CLAUDE.md` | **Recommended: keep it out** of the public repository | It names the owner's other private local projects. Exclude it for this clone only, without changing the published `.gitignore` and without deleting the local file: `Add-Content .git/info/exclude "CLAUDE.md"`, then `git check-ignore -v CLAUDE.md` must print the `.git/info/exclude` rule. Other files mention it by name only (no links), so nothing breaks. |

## 1. Pre-flight on the working tree (before the first commit)

Run from the repository root in PowerShell.

1. **Secret scan:** `npm run check:secrets` must pass.
2. **Full check:** `npm run verify` (secrets, lint, typecheck, unit tests, build, browser tests) passes, or any failure is understood and recorded.
3. **Ignored paths actually ignored.** Each line below must print a matching `.gitignore` rule (a blank result means the path is *not* ignored, so stop and fix it):

   ```powershell
   git check-ignore -v .env.local .nammavazhi-usage/ledger.json design-review/index.html test-results/x .e2e-fixtures/x playwright-report/index.html .next/x node_modules/x .npm-cache/x tests/fixtures/recordings/x
   ```

   Current `.gitignore` covers: `.env` and `.env.*` except `.env.example`, `/.nammavazhi-usage/` (live spend ledger), `/design-review/`, `/test-results/`, `/playwright-report/`, `/.e2e-fixtures/`, `/.next/`, `/node_modules/`, `/.npm-cache/`, `/coverage/`, `/tests/fixtures/recordings/`, logs, and `/.claude/settings.local.json`.
4. **Preview exactly what would be committed**, without committing:

   ```powershell
   git add --dry-run -A
   ```

   Read the whole list. Expected top-level entries: `.dockerignore`, `.env.example`, `.gitattributes`, `.gitignore`, `.npmrc`, (`CLAUDE.md` only if the owner chose to publish it), `Dockerfile`, `README.md`, `docker-compose.yml`, `docs/`, `eslint.config.mjs`, `next.config.ts`, `package.json`, `package-lock.json`, `playwright.config.ts`, `scripts/`, `src/`, `tests/`, `tsconfig.json`, `vitest.config.mts`. Anything else (archives, `.wav`/`.webm`/`.m4a` recordings, `.pem`, `.key`, `.p12`, logs, editor folders, a `.env` file of any name) must be removed or ignored first.
5. **Targeted checks on the staged list** (after `git add -A`, before committing):

   ```powershell
   git ls-files | Select-String -Pattern '\.env' # must show only .env.example
   git ls-files | Select-String -Pattern '\.(wav|webm|ogg|m4a|mp3|mp4|pem|key|p12|pfx)$'   # must be empty
   git grep -n -I -i -E 'sk_[a-z0-9]{8,}|api[-_]?key[^=:]{0,20}[:=][ ]*[a-z0-9_-]{16,}' -- . ':!package-lock.json'  # review every hit; no real value may remain
   git grep -n -I -i "gmail.com"   # review every hit; no personal address may remain
   ```

   `.env.example` must contain names only, with empty values.
6. **Content review:**
   - `docs/submission/deck/assets/*.png` are app screenshots in demo mode with no personal data; confirm before including.
   - `docs/development-log.md` and decision records contain no personal details beyond what the owner is happy to publish.
   - `CLAUDE.md`: excluded as recommended in step 0 (it names other private local projects), unless the owner decides otherwise.

## 2. Author identity (repository-local, never global)

*Owner* sets the identity for this repository only:

```powershell
git config --local user.name "<GitHub display name>"
git config --local user.email "<id>+<username>@users.noreply.github.com"
git config --local --get user.email    # confirm the no-reply address
```

On GitHub (*Owner*): Settings → Emails → turn on **Keep my email addresses private** and **Block command line pushes that expose my email**. That makes GitHub refuse a push that still carries a personal address.

## 3. First commit and history scan

There are **no commits yet**, so the history is clean by construction. After the owner approves the identity:

1. `git add -A`, repeat the checks in step 1.5, then `git commit` with a plain message (for example "NammaVazhi AI: HackOS 2026 Round 2 submission").
2. Check the author and committer of every commit:

   ```powershell
   git log --format="%h %an <%ae> | %cn <%ce>"
   ```

   Every line must show the no-reply address. If not, fix the identity and amend before anything is pushed.
3. Scan the committed tree and history once more: `npm run check:secrets`, and `git log -p | Select-String -Pattern "SARVAM_API_KEY\s*[=:]\s*[^\s#]"` must find nothing except the documented placeholders (an empty value in `.env.example`, `...` in the Docker guide). An extra scanner (for example gitleaks) needs an install, which needs the owner's approval.

## 4. README check (before publishing)

- The status section describes Round 2 accurately (live Sarvam mode, demo mode by default, what is verified and what is pending), and no longer says that live providers are not implemented.
- Setup works from a fresh clone: `npm install`, `npm run dev`, demo mode with no keys; Docker instructions point to [docker.md](docker.md).
- Live mode is documented as optional, needing the owner's own Sarvam key in `NAMMAVAZHI_SARVAM_API_KEY` and a credit cap; no real key or example value that looks real.
- Known limitations and the "guidance, not a decision" message are stated; links to the demo video and the deck PDF are added once they exist.
- `.env.example` matches the variables the code reads (see the readiness checklist for an open item).

## 5. Create the GitHub repository (*Owner*)

1. Create an **empty** repository (no auto-generated README, licence or `.gitignore`, to avoid a merge), private first if chosen.
2. Settings → Code security: turn on **Secret scanning** and **Push protection** (and Dependabot alerts). Confirm push protection is on *before* the first push.
3. Do not add any Actions secrets, deploy keys, Pages site, or deployment. Wiki and Projects can be turned off.
4. Add the remote and push once: `git remote add origin <url>`, `git push -u origin main`.
5. On GitHub, check the file list and the commit author shown on the commit page; open `.gitignore`d paths to confirm they are absent (`.env.local`, `.nammavazhi-usage/`, `design-review/`, `test-results/`, `.e2e-fixtures/`).
6. If the repository was created private, switch it to **public** only after this check (Settings → General → Danger Zone → Change visibility).
7. From a logged-out browser window, open the repository URL and confirm it is visible and the README renders.
8. Add branch protection on `main` (no force pushes) if more changes will follow.

## 6. If a secret is ever exposed

Rotate first, then clean up: revoke the exposed key in the Sarvam dashboard immediately and create a new one (*Owner*). Removing the file or rewriting history does **not** make a published key safe again, because clones, forks and caches may already hold it. Then remove it from the history, force-push only with the owner's approval, and record what happened in the development log.

## 7. After publishing

- Record the date, the commit hash and the repository URL in `docs/development-log.md` and in [readiness-checklist.md](readiness-checklist.md).
- Paste the repository URL into the submission form.
- Keep live mode off in any hosted or shared environment unless the owner approves a budget for it.
