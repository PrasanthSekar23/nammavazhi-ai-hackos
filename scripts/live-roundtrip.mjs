// Live verification through the app's own guarded endpoints (Round 2). It talks only to the
// local server (which holds the key); this script never sees or prints a credential.
// Usage: start the app in live mode, then `node scripts/live-roundtrip.mjs http://127.0.0.1:3200`.
const base = process.argv[2] ?? "http://127.0.0.1:3200";

const pack = { // Must be reviewed app text (live text-to-speech refuses anything else).
  ta: "உங்கள் சொந்த வார்த்தைகளில் சொல்லுங்கள்: இந்த உதவி யாருக்குக் கிடைக்கும், எவ்வளவு கிடைக்கும்?",
};
const wrongAnswer = "பிரைவேட் ஸ்கூல்ல படிச்சாலும் மாசம் ஆயிரம் ரூபாய் கிடைக்கும்னு நினைக்கிறேன்.";

async function post(path, body, headers) {
  const started = Date.now();
  const response = await fetch(`${base}${path}`, { method: "POST", body, headers });
  const json = await response.json().catch(() => null);
  return { status: response.status, ms: Date.now() - started, json };
}

const health = await (await fetch(`${base}/api/health`)).json();
console.log("health:", JSON.stringify(health));

// 1. Text-to-speech (Bulbul) of a reviewed Tamil sentence.
const ttsBody = JSON.stringify({ text: pack.ta, language: "ta-IN" });
const tts = await post("/api/tts", ttsBody, { "content-type": "application/json", "content-length": String(Buffer.byteLength(ttsBody)) });
console.log("tts:", tts.status, `${tts.ms} ms`, tts.json && { source: tts.json.source, kind: tts.json.kind, providerId: tts.json.providerId, durationMs: tts.json.durationMs, error: tts.json.error });
if (tts.status !== 200) process.exit(1);

// 2. Speech-to-text (Saaras v4) of that real speech.
const wav = Buffer.from(tts.json.audioBase64, "base64");
const form = new FormData();
form.set("audio", new Blob([wav], { type: "audio/wav" }), "speech.wav");
form.set("language", "ta-IN");
form.set("purpose", "intake");
form.set("durationMs", String(Math.min(tts.json.durationMs, 25_000)));
const encoded = new Response(form);
const multipart = Buffer.from(await encoded.arrayBuffer());
const stt = await post("/api/stt", multipart, { "content-type": encoded.headers.get("content-type"), "content-length": String(multipart.length) });
console.log("stt:", stt.status, `${stt.ms} ms`, stt.json && { source: stt.json.source, simulated: stt.json.simulated, language: stt.json.language, transcript: stt.json.transcript, error: stt.json.error });
console.log("spoken text :", pack.ta);

// 3. Teach-back with the deliberately wrong answer.
const tbBody = JSON.stringify({ answer: wrongAnswer, language: "ta-IN" });
const tb = await post("/api/teach-back", tbBody, { "content-type": "application/json", "content-length": String(Buffer.byteLength(tbBody)) });
console.log("teach-back:", tb.status, `${tb.ms} ms`, JSON.stringify(tb.json));

const after = await (await fetch(`${base}/api/health`)).json();
console.log("budget after:", JSON.stringify(after.liveBudget ?? null));
