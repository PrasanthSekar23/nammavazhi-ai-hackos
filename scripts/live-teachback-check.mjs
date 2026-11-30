// Live check of the teach-back with real Tamil speech (Round 2): the app's own endpoints
// speak each demo answer (Bulbul), transcribe that audio (Saaras v4), then judge the
// transcript (reasoning model + rules). Talks only to the local server; prints no key.
// Usage: node scripts/live-teachback-check.mjs http://127.0.0.1:3200
const base = process.argv[2] ?? "http://127.0.0.1:3200";
const answers = [
  ["wrong", "பிரைவேட் ஸ்கூல்ல படிச்ச பொண்ணுங்களுக்கும் மாசம் ஆயிரம் ரூபாய் கிடைக்கும்."],
  ["right", "அரசுப் பள்ளியில ஆறாம் வகுப்பு முதல் பன்னிரண்டாம் வகுப்பு வரை படிச்ச பொண்ணுங்களுக்கு, காலேஜ் படிக்கும்போது மாசம் ஆயிரம் ரூபாய் அவங்க பேங்க் அக்கவுண்டுக்கே வரும். பிரைவேட் ஸ்கூலுக்கு கிடையாது."],
];

const jsonPost = async (path, data) => {
  const body = JSON.stringify(data);
  const response = await fetch(`${base}${path}`, { method: "POST", body, headers: { "content-type": "application/json", "content-length": String(Buffer.byteLength(body)) } });
  return { status: response.status, json: await response.json().catch(() => null) };
};

for (const [label, text] of answers) {
  const tts = await jsonPost("/api/tts", { text, language: "ta-IN" });
  if (tts.status !== 200) {
    console.log(label, "tts failed", tts.status, JSON.stringify(tts.json));
    continue;
  }
  const form = new FormData();
  form.set("audio", new Blob([Buffer.from(tts.json.audioBase64, "base64")], { type: "audio/wav" }), "answer.wav");
  form.set("language", "ta-IN");
  form.set("purpose", "teachback");
  form.set("durationMs", String(Math.min(tts.json.durationMs, 25_000)));
  const encoded = new Response(form);
  const multipart = Buffer.from(await encoded.arrayBuffer());
  const sttResponse = await fetch(`${base}/api/stt`, {
    method: "POST",
    body: multipart,
    headers: { "content-type": encoded.headers.get("content-type"), "content-length": String(multipart.length) },
  });
  const stt = await sttResponse.json();
  console.log(`\n[${label}] tts ${tts.json.kind} ${tts.json.durationMs} ms; stt ${sttResponse.status} source=${stt.source}`);
  console.log("  heard :", stt.transcript);
  const verdict = await jsonPost("/api/teach-back", { answer: stt.transcript ?? text, language: "ta-IN" });
  const j = verdict.json;
  console.log(`  judged: ${j?.verdict} via ${j?.method}${j?.model ? ` (${j.model})` : ""} fallback=${j?.fallback} rejected=${j?.rejectedClaims} disagreements=${j?.disagreements} modelAdded=${j?.modelAdded}`);
  console.log("  points:", j?.results?.map((r) => `${r.checkpointId}:${r.status}`).join(" "));
}
const health = await (await fetch(`${base}/api/health`)).json();
console.log("\nbudget:", JSON.stringify(health.liveBudget));
