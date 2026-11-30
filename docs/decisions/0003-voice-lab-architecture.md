# 0003: Voice Lab architecture (Phase 1b-B)

- Status: implemented on 2026-11-23, awaiting the owner's gate review
- Scope: browser microphone capture, mock speech endpoints, transcript confirmation and playback. No real speech provider, no reasoning model.

## Decision

The voice experience is split into four layers, so the same logic can later drive the Expo app and real providers:

| Layer | Where | What it does | Depends on |
|---|---|---|---|
| State machine | `src/core/voice/machine.ts` | Pure reducer: states, events and the `attempt` counter that discards stale results | nothing (framework-free) |
| Contracts | `src/core/voice/speech-api.ts`, `src/core/audio/*` | Zod schemas for `/api/stt` and `/api/tts`, accepted formats and limits, WAV encoding, level and speech detection, critical-detail detection | Zod |
| Controller | `src/browser/voice/controller.ts` | All side effects, behind injected adapters: microphone, recorder, speech service, player, answer store, clock | core only |
| Browser adapters | `src/browser/audio/*`, `src/browser/speech/*`, `src/browser/voice/answer-store.ts` | getUserMedia + MediaRecorder + AnalyserNode; one `<audio>` element; same-origin `fetch`; sessionStorage | browser APIs |

The React hook (`use-voice-session.ts`) only connects the controller to the page lifecycle: it releases the microphone and stops audio on unmount and `pagehide`, cancels recording when the page is hidden, and handles Escape. The UI components in `src/ui/voice` stay presentational. `src/prototype/voice/VoiceLab.tsx` wires them together for the design-preview screens.

ESLint enforces the boundaries: `src/core` imports nothing from browser, UI or server code; `src/browser` imports nothing from server, provider, prototype or Node code.

## Key choices

1. **The attempt counter is the concurrency model.** Starting, cancelling or replacing any capture, upload or playback increments it. Results that carry an older attempt are ignored, and a microphone granted after a cancel is released at once. This prevents duplicate recordings, overlapping sessions and late results without locks.
2. **Explicit action only.** `startRecording()` is called only from a tap, a key, or once right after "Start speaking" on the welcome screen. That last case uses a one-shot intent in sessionStorage that expires after 15 s, so reloading or sharing the URL never starts the microphone.
3. **Never in the background.** Hiding the page cancels a recording, and leaving the screen releases everything. A recording with no speech for 8 s is discarded. The 25-second limit stops and sends.
4. **Honest mock.** `/api/stt` returns `simulated: true` and the schema refuses a mock result that is not marked simulated. `/api/tts` returns `kind: "demonstrationTone"`, a locally generated chime, never silence or speech, and the schema refuses mock "speech". The UI labels both: a "Simulated transcript" badge, the "Playing a demo sound, not speech" status, and a caption.
5. **Confirmation before use.** Nothing advances on a transcript until the user confirms it. Numbers, amounts, dates and phone numbers must be ticked as correct, and editing a detail un-ticks it.
6. **Validation on both sides.** The server:
   - refuses requests from other sites (Origin and Sec-Fetch-Site);
   - requires Content-Length, but never trusts it: it reads at most the limit, whatever the header says;
   - parses the multipart form, allowing at most 8 parts and checking the fields with Zod;
   - checks size and the declared type against the actual bytes: WebM must declare DocType "webm", Ogg must carry Opus or Vorbis, MP4 must not use an image brand, and WAV must be plausible PCM (8–48 kHz, 1–2 channels, a self-consistent header);
   - checks WAV duration;
   - validates its own response.

   The browser validates every response again, and anything malformed becomes the "invalid response" error.
7. **Recording kept for retry.** After a network, timeout, rate-limit, provider or invalid-response failure, the recording stays in memory and "Send again" resends it. A rejected recording (413/415/400) must be recorded again.
8. **Playback.** Each tap primes the audio element (Safari unlock), and a blocked `play()` becomes a "Press Play" notice. Stop and Escape abort a pending request. The ring follows a precomputed loudness envelope, so no audio routing is needed.

## Independent review

Two read-only reviewers (security, and QA/accessibility) checked the implementation before the gate. Their findings were fixed and covered by tests:
- a microphone left on if the level meter failed to start;
- auto-start on a hidden page;
- quadratic regular expressions;
- trusting Content-Length;
- weak audio sniffing;
- the language menu's Escape also cancelling a recording;
- focus lost after Cancel or Stop;
- a slow-start push-to-talk release being ignored;
- "Send again" failing after a back/forward-cache restore;
- a superseded clip stopping the current one;
- the Android keyboard's first Send being swallowed;
- hiding the page discarding a recording already being sent;
- Enter key-repeat;
- errors being announced twice;
- repeated "saved" messages not being announced;
- the dialog closing on a text-selection drag;
- no Stop button for playback in typing mode.

Remaining items are listed in the Phase 1b-B gate report.

## Consequences

- Real providers (Phase 1c) replace only `src/providers/live/*` and keep the API contracts. The browser needs no changes except honest labels, which already switch on `source`.
- Before any real provider is connected, the server must measure audio duration itself; it currently relies on the client's `durationMs` for compressed formats. It also needs rate limiting and per-user quotas (the same-origin check alone does not limit cost).
- The thresholds in `SPEECH_DETECTION` were tuned on synthetic audio only. They must be checked with real microphones (see `docs/testing/manual-microphone-test.md`).
- With the browser's audio processing on, Chrome delivered about 0.6 s of silence at the start of a recording from its fake device. Real devices need to be checked for the same warm-up. Speech in the first moment after the tap could be lost.
