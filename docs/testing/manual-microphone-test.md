# Manual microphone test (owner)

Automated tests use Chrome's fake microphone with synthetic audio (a generated tone, no human voice). They prove the audio pipeline works, but not that it works with a real microphone, a real room or a real voice. This checklist covers that gap. Allow about 20 minutes.

**What this does not test:** speech recognition. The speech service is still the mock, so every transcript is a fixed, **simulated** text in your chosen language, whatever you say. That is expected. Real recognition arrives with the Phase 1c provider.

**Privacy:** your voice is recorded in the browser, sent only to this app's local server (`127.0.0.1`), checked and thrown away. Nothing is stored or sent elsewhere. Don't save any recordings.

## 1. Start the app

```powershell
cd namma-vazhi-hackos   # your copy of the repository
npm run design
```

Open `http://localhost:3000/design` in Chrome or Edge (localhost counts as a secure origin, so the microphone is allowed). Use a laptop microphone or headset.

## 2. Checklist

Tick each line, and note the browser, device and anything odd.

| # | Do | Expect |
|---|---|---|
| 1 | Open the conversation screen (any language) and wait 10 s | No permission prompt; the browser's recording indicator stays off |
| 2 | Tap the mic once | Permission prompt (first time only). Allow it. The status shows "Listening…", the timer counts, and the browser's indicator comes on |
| 3 | Speak normally for 3–5 s | The kolam dots move with your voice and calm down when you stop. Note whether your first word was cut off |
| 4 | Tap the mic again | "Making a simulated transcript…", then the check dialog with the **Simulated transcript** badge. The browser's indicator goes **off** |
| 5 | Press Confirm without ticking the box | You're told to tick the details box. Tick it, then Confirm |
| 6 | Press and hold the mic, speak, then release | Recording stops when you release, and the check dialog opens |
| 7 | Tap the mic and stay silent for 10 s | "We can't hear you yet" after about 3 s; at 8 s the recording is discarded with Record again and Type instead |
| 8 | Tap the mic and speak very quietly from about 1 m away | Note whether it was accepted or reported as too quiet. This calibrates the threshold |
| 9 | Tap the mic and let it run | "Recording stops in 5 seconds" at 0:20; at 0:25 it stops and the dialog says it hit the limit |
| 10 | Tap the mic, then press Escape | "Recording cancelled. Nothing was sent." The indicator goes off |
| 11 | Tap the mic, then switch to another browser tab | Recording stops: "Recording stopped when you left the page". The indicator goes off |
| 12 | Press "Listen again" | A short chime plays (a demo sound, not speech), and the status says so. Stop and Escape end it at once |
| 13 | In Chrome's site settings, block the microphone, then tap the mic | "Microphone access is blocked", with Try again and Type instead. Allow it again afterwards |
| 14 | Unplug or disable the headset mic while recording (if possible) | The recording ends with "No microphone found" and the indicator goes off |
| 15 | Switch the language with the menu, then record | The dialog is in the new language. Earlier confirmed answers are still listed |
| 16 | With a screen reader (NVDA on Windows), repeat steps 2–5 | Each status ("Listening…", "Making a simulated transcript…", "Check the simulated transcript", "Answer saved") is read once; the dialog title and badge are read |
| 17 | Optional: Android phone (Chrome) on the same Wi-Fi | See below |

## 3. Optional: Android phone

A phone browser only allows the microphone on HTTPS or `localhost`. The simplest local option is USB port forwarding, so nothing goes on the network:

1. Enable USB debugging on the phone and connect it by USB.
2. In desktop Chrome, open `chrome://inspect/#devices` and turn on **Port forwarding**: `3000 → localhost:3000`.
3. On the phone, open `http://localhost:3000/design` and repeat steps 2–12.

Don't expose the dev server on the LAN or the internet for this test.

## 4. Report back

For each failed or surprising step, send the step number, browser and version, device and microphone, language, and what happened. Thresholds to calibrate from steps 3, 7 and 8: the speech level (`SPEECH_DETECTION.rmsThreshold`, about -42 dBFS), 250 ms of voiced sound, the 3 s hint and the 8 s give-up, all in `src/core/audio/level.ts`.
