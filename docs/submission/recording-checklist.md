# Demo recording checklist

For the three-minute video in [demo-script.md](demo-script.md). Live mode spends real Sarvam credits against the owner-approved cap, so rehearse the clicks in demo mode first and use live mode only for rehearsal runs you need and the final takes.

**Never on screen:** the API key, `.env.local` (or any `.env*` file), a terminal that prints environment variables, shell history, the Sarvam dashboard, browser autofill or password pop-ups, personal email or notifications. Record a browser window, not the whole desktop.

## 1. The day before

- [ ] Latest code built: `npm run build` (from the repository root, after the other engineer's last change).
- [ ] `npm run check:secrets` passes.
- [ ] The full demo works in **demo mode** in Tamil (question → wrong answer → correct answer → next steps).
- [ ] The presenter has practised the three Tamil lines in `demo-script.md` aloud, at an even pace.
- [ ] Narration drafted and timed against the shot list (3:00 maximum; check the hackathon rules for the exact limit).
- [ ] The hackathon rules re-read for video requirements: length, platform (YouTube), visibility (public or unlisted), title format, and whether captions or edits are allowed.

## 2. Start the servers (two PowerShell windows, not recorded)

Window A, **live** server on port 3200 (on 30 Nov 2026 it was already started this way; skip this if `/api/health` on 3200 answers). The Sarvam key is supplied the way the owner has already set it up (for example `.env.local`, which Next.js loads). Do not open or print that file.

```powershell
$env:NAMMAVAZHI_PROVIDER_MODE = "live"
$env:NAMMAVAZHI_REASONING_PROVIDER = "sarvam"
$env:NAMMAVAZHI_REASONING_MODEL = "sarvam-105b"
npm run start -- --hostname 127.0.0.1 --port 3200
```

Window B, **demo-mode** fallback server on port 3001 (same build). Setting the mode explicitly to `mock` overrides any value in `.env.local`:

```powershell
$env:NAMMAVAZHI_PROVIDER_MODE = "mock"
npm run start -- -p 3001
```

Check both, in a third window (not recorded):

```powershell
Invoke-RestMethod http://localhost:3200/api/health | ConvertTo-Json -Depth 5
Invoke-RestMethod http://localhost:3001/api/health | ConvertTo-Json -Depth 5
```

- [ ] Port 3200 reports `"mode": "live"`, each provider `"source": "live"` (including `reasoning`: live teach-back reasoning also needs `NAMMAVAZHI_REASONING_PROVIDER=sarvam` and `NAMMAVAZHI_REASONING_MODEL`, set as the owner configured them for the 27 Nov verification; otherwise the verdict comes from the labelled rule-based checker, and the narration must not mention the model), and a `liveBudget` block (`limitCredits`, `usedCredits`, `remainingCredits`, `calls`). The health response never contains the key.
- [ ] `liveBudget.remainingCredits` is at least 3 before the take (one full take needs about 2.4, worst case 2.8; see the credit plan in `demo-script.md`; on 30 Nov 2026 about 3.8 were left). Rough guide from the Sarvam prices the app uses for its estimates (1 credit = ₹1): speech costs about ₹3 per 1,000 characters (the Tamil explanation alone is about 540 characters, so about 1.6 credits the first time) and recognition about ₹0.50 per minute of audio. The first full take therefore costs roughly 2–3 credits. The running server caches synthesised speech in memory, so later takes mostly pay only for recognition (well under 1 credit) **as long as the live server is not restarted**. If the remaining credit is low, stop and ask the owner; do not raise `NAMMAVAZHI_LIVE_CREDIT_LIMIT` without the owner's approval.
- [ ] Port 3001 reports `"mode": "mock"` and `"source": "mock"`.
- [ ] One quick live check: open `http://localhost:3200/?lang=ta`, record a short Tamil sentence, confirm the transcript is Tamil text (not the simulated badge), and press Listen once. Note the spend in `/api/health` afterwards.

## 3. Browser

- [ ] Google Chrome, a clean profile or guest window, with no extensions visible and no signed-in account avatar.
- [ ] Only two tabs: `http://localhost:3200/?lang=ta` (live) and `http://localhost:3001/?lang=ta` (demo fallback). Close every other tab and window.
- [ ] Zoom 100% (Ctrl+0). Window about 1440 × 900 so the facts panel is visible beside the conversation.
- [ ] Bookmarks bar hidden (Ctrl+Shift+B). Address bar shows only `localhost`.
- [ ] Microphone permission for `localhost:3200` (and 3001) set to **Allow** beforehand, so no permission prompt appears mid-take. The microphone is used only while recording; check the tab's recording indicator turns off after each answer.
- [ ] Autoplay works: press Listen once before recording and confirm sound plays.
- [ ] Reload the live tab right before each take so the journey starts at the welcome screen.

## 4. Audio and room

- [ ] Quiet room: fans, AC and phones off or away; door closed.
- [ ] One microphone selected in Windows and in Chrome (`chrome://settings/content/microphone`), the same one for the app and for narration if narration is live.
- [ ] Input level checked: speak a test line; no clipping, no echo. Headphones on, so the app's spoken audio does not feed back into the microphone during recording.
- [ ] System audio is captured by the recorder (so the Bulbul voice is heard in the video).

## 5. Computer

- [ ] Windows notifications off (Focus / Do not disturb), and messaging apps (WhatsApp, Slack, mail) closed.
- [ ] Taskbar and desktop free of personal files, names and email addresses; or record only the browser window.
- [ ] Power plugged in, sleep and screen saver disabled for the session.
- [ ] Second screen (not recorded) shows the script and the three Tamil lines, ready to paste for the fallback.

## 6. Screen recorder

- [ ] Records the browser window only, 1080p (1920 × 1080) or the window's native size, 30 fps.
- [ ] Captures system audio and the microphone on separate tracks if possible.
- [ ] Cursor visible; click highlighting on if available.
- [ ] Output saved to a folder **outside** the repository (recordings of a real voice must never be committed).
- [ ] A 10-second test recording played back: Tamil text crisp, audio in sync, both voices audible.

## 7. During the take

- [ ] Follow the shot list; leave short pauses while verdicts load rather than talking over them.
- [ ] If live voice fails, use the 20-second fallback in `demo-script.md` and say on camera that the demo mode is labelled.
- [ ] Do not switch to a terminal, `.env.local`, or the Sarvam dashboard at any point.

## 8. After recording

- [ ] Watch the whole video once at full screen: no key, no `.env*` file, no terminal with environment values, no personal notifications, email addresses or names that should not be public.
- [ ] The mode badge is readable in the shots that claim live behaviour; if any part used demo mode, the narration and the video description say so.
- [ ] Length within the limit (3:00 target); audio levels even; Tamil lines intelligible.
- [ ] `Invoke-RestMethod http://localhost:3200/api/health` once more, and record `usedCredits` for the owner. It must stay under the approved cap.
- [ ] Stop both servers (Ctrl+C in each window) and close the windows, so the key is no longer in a running shell.
- [ ] Upload to YouTube as **public or unlisted, whichever the hackathon rules require** (owner action). Title: "NammaVazhi AI: Explain → Teach-Back → Act (HackOS 2026)". Description: one-paragraph summary, the statement that facts come from the official TN DIPR Press Release No. 1513 (29 July 2023), that Tamil and Hindi text are drafts awaiting native review, and that the app gives guidance, not decisions. No repository link until the repository is public.
- [ ] Open the YouTube link in a private window (logged out) to confirm it plays.
- [ ] Paste the link into `readiness-checklist.md` and the submission form.
- [ ] Keep the raw recording outside the repository; delete it when no longer needed if it contains the presenter's voice and the owner prefers that.
