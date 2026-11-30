import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { contentPackSchema } from "@/core/content/content-pack";
import { formatClock, isVoiceError, isVoiceState, VOICE_ERRORS, VOICE_STATES } from "@/core/voice/states";
import { en } from "@/core/i18n/messages/en";
import { parseOptions, screenHref } from "@/prototype/options";
import { SAMPLE_PACK, SAMPLE_TEACH_BACK } from "@/prototype/sample-content";

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? filesUnder(full) : [full];
  });
}

describe("content packs", () => {
  it("the fictional sample pack is valid and marked as sample", () => {
    const parsed = contentPackSchema.parse(SAMPLE_PACK);
    expect(parsed.sample).toBe(true);
    expect(parsed.facts.length).toBeGreaterThan(0);
  });

  it("rejects facts and steps that cite an unknown source", () => {
    const broken = { ...SAMPLE_PACK, facts: [{ ...SAMPLE_PACK.facts[0]!, sourceId: "missing-source" }] };
    expect(contentPackSchema.safeParse(broken).success).toBe(false);
  });

  it("teach-back samples only cite facts that exist (evidence validation)", () => {
    const ids = new Set(SAMPLE_PACK.facts.map((fact) => fact.id));
    for (const [verdict, sample] of Object.entries(SAMPLE_TEACH_BACK)) {
      for (const item of sample.evidence) expect(ids.has(item.factId), `${verdict}:${item.factId}`).toBe(true);
    }
  });

  it("reusable code does not hard-code a scheme (adaptable to the Round 2 challenge)", () => {
    const scheme = /pudhumai|புதுமைப்|पुदुमई|college support|கல்லூரி உதவி|कॉलेज सहायता/i;
    // Phase 1b-B: the browser layer, providers (mock transcripts) and server code are generic too.
    const offenders = ["src/core", "src/ui", "src/app", "src/browser", "src/providers", "src/server"]
      .flatMap(filesUnder)
      .filter((file) => /\.(ts|tsx|css)$/.test(file))
      .filter((file) => scheme.test(readFileSync(file, "utf8")));
    expect(offenders).toEqual([]);
  });
});

describe("voice states", () => {
  it("every state and error has interface text", () => {
    for (const state of VOICE_STATES) expect(Object.keys(en)).toContain(`voice.status.${state}`);
    for (const error of VOICE_ERRORS) {
      expect(Object.keys(en)).toContain(`error.${error}.title`);
      expect(Object.keys(en)).toContain(`error.${error}.body`);
    }
  });

  it("validates states and formats the recording clock", () => {
    expect(isVoiceState("recording")).toBe(true);
    expect(isVoiceState("listening")).toBe(false);
    expect(isVoiceError("micDenied")).toBe(true);
    expect(formatClock(7)).toBe("0:07");
    expect(formatClock(25)).toBe("0:25");
    expect(formatClock(-3)).toBe("0:00");
  });
});

describe("prototype options", () => {
  it("parses query parameters defensively, falling back to safe defaults", () => {
    expect(parseOptions({})).toMatchObject({ locale: "en", state: "idle", error: null, verdict: "PARTIAL", frozen: false });
    expect(parseOptions({ lang: "xx", state: "nonsense", verdict: "WRONG" })).toMatchObject({
      locale: "en",
      state: "idle",
      verdict: "PARTIAL",
    });
    expect(parseOptions({ lang: "ta", state: "error" })).toMatchObject({ locale: "ta", state: "error", error: "micDenied" });
    expect(parseOptions({ lang: ["hi", "ta"], freeze: "1", mode: "compose" })).toMatchObject({
      locale: "hi",
      frozen: true,
      mode: "compose",
    });
  });

  it("builds screen links that keep language and state", () => {
    expect(screenHref("conversation", { locale: "ta", state: "error", error: "offline" })).toBe(
      "/design/screens/conversation?lang=ta&state=error&error=offline",
    );
    expect(screenHref("teach-back", { locale: "hi", verdict: "UNCLEAR" })).toBe(
      "/design/screens/teach-back?lang=hi&verdict=UNCLEAR",
    );
    expect(screenHref("welcome", {})).toBe("/design/screens/welcome");
  });
});
