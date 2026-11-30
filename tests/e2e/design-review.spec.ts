import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { instrumentVoice, openScreen, recordByTap, waitForSound } from "./helpers/voice";

/*
 * Screenshots for the owner's visual review (Phase 1b-A gate). Written to design-review/
 * (gitignored) with an index.html contact sheet. Screens are frozen (?freeze=1) and
 * animations disabled so captures are repeatable. These are review material, not
 * pixel baselines: baselines are created only after the owner approves the design.
 *
 * Whole-screen shots grow the viewport to the page height, so the sticky voice bar sits
 * at the bottom as it does after scrolling (a stitched full-page capture would freeze it
 * mid-page). Voice-state shots keep the real phone viewport: what the user sees.
 */

const OUT = path.resolve("design-review");
const LOCALES = ["ta", "hi", "en"] as const;
const SCREENS = ["welcome", "conversation", "teach-back", "summary"] as const;

interface Shot {
  readonly file: string;
  readonly url: string;
  readonly width: number;
  readonly height: number;
  readonly group: string;
}

const shots: Shot[] = [];
for (const screen of SCREENS) {
  for (const locale of LOCALES) {
    shots.push({ group: "Screens: phone 390 px", file: `${screen}-${locale}-phone.png`, url: `/design/screens/${screen}?lang=${locale}`, width: 390, height: 844 });
    shots.push({ group: "Screens: desktop 1440 px", file: `${screen}-${locale}-desktop.png`, url: `/design/screens/${screen}?lang=${locale}`, width: 1440, height: 900 });
  }
  shots.push({ group: "Small phone 320 px (Tamil, longest text)", file: `${screen}-ta-320.png`, url: `/design/screens/${screen}?lang=ta`, width: 320, height: 640 });
  for (const locale of ["en", "ta"] as const) {
    shots.push({ group: "Tablet 768 px", file: `${screen}-${locale}-tablet.png`, url: `/design/screens/${screen}?lang=${locale}`, width: 768, height: 1024 });
  }
}
for (const locale of LOCALES) {
  for (const [name, query] of [
    ["recording", "state=recording"],
    ["too-quiet", "state=tooQuiet"],
    ["processing", "state=processing"],
    ["review", "state=review"],
    ["speaking", "state=speaking"],
    ["error-mic-denied", "state=error&error=micDenied"],
    ["typing", "mode=compose"],
  ] as const) {
    shots.push({ group: `Voice states: phone (${locale})`, file: `voice-${name}-${locale}.png`, url: `/design/screens/conversation?lang=${locale}&${query}`, width: 390, height: 844 });
  }
  for (const verdict of ["UNDERSTOOD", "PARTIAL", "MISUNDERSTOOD", "UNCLEAR"] as const) {
    shots.push({ group: `Teach-back verdicts: phone (${locale})`, file: `verdict-${verdict.toLowerCase()}-${locale}.png`, url: `/design/screens/teach-back?lang=${locale}&verdict=${verdict}`, width: 390, height: 844 });
  }
}
for (const verdict of ["UNDERSTOOD", "MISUNDERSTOOD"] as const) {
  shots.push({ group: "Teach-back verdicts: desktop", file: `verdict-${verdict.toLowerCase()}-en-desktop.png`, url: `/design/screens/teach-back?lang=en&verdict=${verdict}`, width: 1440, height: 900 });
}
shots.push({ group: "Keyboard open (simulated short viewport)", file: "keyboard-open-ta.png", url: "/design/screens/conversation?lang=ta&mode=compose", width: 390, height: 420 });
shots.push({ group: "Keyboard open (simulated short viewport)", file: "compact-bar-ta.png", url: "/design/screens/conversation?lang=ta", width: 390, height: 420 });
shots.push({ group: "Design preview index", file: "design-index-desktop.png", url: "/design", width: 1440, height: 900 });

/*
 * Voice Lab (Phase 1b-B): LIVE captures of the real flow, not frozen previews. Chrome's fake
 * microphone plays SYNTHETIC audio (no human voice) and the speech service is the MOCK, so
 * transcripts are simulated and playback is a demonstration sound, as the screens say.
 */
interface LiveShot extends Shot {
  readonly permissions?: string[];
  readonly forcedColors?: boolean;
  readonly run: (page: Page) => Promise<void>;
}

const LIVE_GROUP = "Voice Lab (live: fake microphone with synthetic audio, mock speech service)";
const live: LiveShot[] = [
  {
    group: LIVE_GROUP,
    file: "lab-listening-en.png",
    url: "/design/screens/conversation?lang=en (recording)",
    width: 390,
    height: 844,
    run: async (page) => {
      await openScreen(page, "/design/screens/conversation?lang=en");
      await page.locator("[data-nv-mic]").click();
      await waitForSound(page);
      await page.waitForTimeout(1_200);
    },
  },
  ...(["ta", "hi", "en"] as const).map(
    (locale): LiveShot => ({
      group: LIVE_GROUP,
      file: `lab-check-${locale}-phone.png`,
      url: `/design/screens/conversation?lang=${locale} (simulated transcript check)`,
      width: 390,
      height: 844,
      run: async (page) => {
        await openScreen(page, `/design/screens/conversation?lang=${locale}`);
        await recordByTap(page);
        await expect(page.getByRole("dialog")).toBeVisible();
      },
    }),
  ),
  {
    group: LIVE_GROUP,
    file: "lab-check-en-desktop.png",
    url: "/design/screens/conversation?lang=en (simulated transcript check)",
    width: 1440,
    height: 900,
    run: async (page) => {
      await openScreen(page, "/design/screens/conversation?lang=en");
      await recordByTap(page);
      await expect(page.getByRole("dialog")).toBeVisible();
    },
  },
  {
    group: LIVE_GROUP,
    file: "lab-check-editing-hi.png",
    url: "/design/screens/teach-back?lang=hi (editing the transcript)",
    width: 390,
    height: 844,
    run: async (page) => {
      await openScreen(page, "/design/screens/teach-back?lang=hi&verdict=PARTIAL");
      await recordByTap(page);
      await page.getByRole("dialog").getByRole("button", { name: "बदलें" }).click();
    },
  },
  {
    group: LIVE_GROUP,
    file: "lab-confirmed-answers-ta.png",
    url: "/design/screens/conversation?lang=ta (answer confirmed)",
    width: 390,
    height: 844,
    run: async (page) => {
      await openScreen(page, "/design/screens/conversation?lang=ta");
      await recordByTap(page);
      const check = page.getByRole("dialog");
      await check.getByRole("checkbox").check();
      await check.getByRole("button", { name: "உறுதிசெய்யுங்கள்" }).click();
      await page.locator("[data-nv-confirmed-answers]").scrollIntoViewIfNeeded();
    },
  },
  {
    group: LIVE_GROUP,
    file: "lab-demo-playback-en.png",
    url: "/design/screens/conversation?lang=en (Listen: demo sound)",
    width: 390,
    height: 844,
    run: async (page) => {
      await openScreen(page, "/design/screens/conversation?lang=en");
      await page.getByRole("button", { name: "Listen again" }).click();
      await expect(page.locator("[data-nv-fixed='voice-bar']")).toHaveAttribute("data-voice-state", "speaking");
      await page.locator("[data-nv-demo-caption]").scrollIntoViewIfNeeded();
      await page.waitForTimeout(400);
    },
  },
  {
    group: LIVE_GROUP,
    file: "lab-mic-denied-ta.png",
    url: "/design/screens/conversation?lang=ta (permission denied by the browser)",
    width: 390,
    height: 844,
    permissions: [],
    run: async (page) => {
      await openScreen(page, "/design/screens/conversation?lang=ta");
      await page.locator("[data-nv-mic]").click();
      // The notice scrolls into view (smoothly); capture once it has arrived.
      await expect(page.locator("section[data-tone='error']")).toBeInViewport();
      await page.waitForTimeout(600);
    },
  },
  {
    group: LIVE_GROUP,
    file: "lab-upload-failed-hi.png",
    url: "/design/screens/conversation?lang=hi (speech service unavailable, 503)",
    width: 390,
    height: 844,
    run: async (page) => {
      await page.route("**/api/stt", (route) =>
        route.fulfill({ status: 503, json: { error: { code: "PROVIDER_UNAVAILABLE", message: "x" } } }),
      );
      await openScreen(page, "/design/screens/conversation?lang=hi");
      await recordByTap(page);
      // The notice scrolls into view (smoothly); capture once it has arrived.
      await expect(page.locator("section[data-tone='error']")).toBeInViewport();
      await page.waitForTimeout(600);
    },
  },
  {
    group: LIVE_GROUP,
    file: "lab-typing-label-ta.png",
    url: "/design/screens/conversation?lang=ta (typing, visible field label)",
    width: 390,
    height: 844,
    run: async (page) => {
      await openScreen(page, "/design/screens/conversation?lang=ta");
      await page.getByRole("button", { name: "தட்டச்சு", exact: true }).click();
    },
  },
  {
    group: LIVE_GROUP,
    file: "lab-forced-colours-en.png",
    url: "/design/screens/conversation?lang=en (Windows High Contrast, dark)",
    width: 390,
    height: 844,
    forcedColors: true,
    run: async (page) => {
      await openScreen(page, "/design/screens/conversation?lang=en&freeze=1");
    },
  },
];

test.describe.configure({ mode: "parallel" });

for (const shot of live) {
  test.describe(() => {
    if (shot.permissions) test.use({ permissions: shot.permissions });
    test(`screenshot ${shot.file}`, async ({ page }) => {
      await page.setViewportSize({ width: shot.width, height: shot.height });
      if (shot.forcedColors) await page.emulateMedia({ forcedColors: "active", colorScheme: "dark" });
      await instrumentVoice(page);
      await shot.run(page);
      await page.screenshot({ path: path.join(OUT, "screens", shot.file), animations: "disabled" });
    });
  });
}

test.beforeAll(() => {
  mkdirSync(path.join(OUT, "screens"), { recursive: true });
});

for (const shot of shots) {
  test(`screenshot ${shot.file}`, async ({ page }) => {
    await page.setViewportSize({ width: shot.width, height: shot.height });
    const separator = shot.url.includes("?") ? "&" : "?";
    await page.goto(`${shot.url}${shot.url.startsWith("/design/screens") ? `${separator}freeze=1` : ""}`);
    if (shot.url.startsWith("/design/screens")) {
      await page.locator("html[data-nv-hydrated]").waitFor({ state: "attached" });
    }
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator("h1").first()).toBeVisible();
    const wholePage = !/^(voice-|keyboard|compact)/.test(shot.file);
    if (wholePage) {
      // Resizing can change the layout (dvh units), so repeat until the height is stable.
      for (let attempt = 0; attempt < 4; attempt += 1) {
        const height = await page.evaluate(() => document.documentElement.scrollHeight);
        const current = page.viewportSize()?.height ?? shot.height;
        if (height <= current) break;
        await page.setViewportSize({ width: shot.width, height });
      }
    }
    await page.screenshot({ path: path.join(OUT, "screens", shot.file), animations: "disabled" });
  });
}

test.afterAll(() => {
  const available = new Set(readdirSync(path.join(OUT, "screens")));
  const groups = new Map<string, Shot[]>();
  for (const shot of [...shots, ...live].filter((item) => available.has(item.file))) {
    groups.set(shot.group, [...(groups.get(shot.group) ?? []), shot]);
  }
  const sections = [...groups.entries()]
    .map(
      ([group, items]) => `
    <section>
      <h2>${group}</h2>
      <div class="grid">
        ${items
          .map(
            (item) => `<figure><a href="screens/${item.file}"><img src="screens/${item.file}" alt="${item.file}" loading="lazy"></a><figcaption>${item.file}<br><code>${item.url}</code></figcaption></figure>`,
          )
          .join("\n        ")}
      </div>
    </section>`,
    )
    .join("\n");
  writeFileSync(
    path.join(OUT, "index.html"),
    `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>NammaVazhi design review screenshots</title>
<style>
  body{font-family:system-ui,sans-serif;margin:2rem;background:#F7F7F3;color:#161A33}
  h1{margin:0 0 .25rem}p{margin:0 0 2rem;color:#4F5470}
  h2{margin:2.5rem 0 1rem;font-size:1.2rem}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:1.25rem;align-items:start}
  figure{margin:0;background:#fff;border:1px solid #DCDCD3;border-radius:12px;padding:.5rem}
  img{display:block;width:100%;height:auto;border-radius:6px}
  figcaption{font-size:.8rem;margin-top:.4rem;word-break:break-all}code{color:#4F5470}
</style></head><body>
<h1>NammaVazhi design review: Phase 1b-B</h1>
<p>Generated ${new Date().toISOString()} from the local production build. Voice Lab captures use Chrome&rsquo;s fake microphone with synthetic audio and the mock speech service: transcripts are simulated and playback is a demo sound, not speech. Sample content is fictional; Tamil and Hindi are drafts awaiting review. Click any image for full size.</p>
${sections}
</body></html>`,
    "utf8",
  );
});

/*
 * Round 2 journey captures (demo mode): each step of the Tamil journey at phone and desktop
 * size, for the README, the pitch deck and the owner's review.
 */
import { translator as journeyTranslator } from "../../src/core/i18n";
import { pudhumaiPenn as journeyPack } from "../../src/content/pudhumai-penn";

for (const [device, width, height] of [
  ["phone", 390, 844],
  ["desktop", 1440, 900],
] as const) {
  test(`journey screenshots (ta, ${device})`, async ({ page }) => {
    const t = journeyTranslator("ta");
    mkdirSync(path.join(OUT, "journey"), { recursive: true });
    const shot = (name: string) => page.screenshot({ path: path.join(OUT, "journey", `ta-${device}-${name}.png`), animations: "disabled" });
    const record = async () => {
      await page.evaluate(() => ((window as unknown as { __nv: { maxLevel: number } }).__nv.maxLevel = 0));
      await waitForSound(page);
      await page.waitForTimeout(700);
      await page.locator("[data-nv-mic]").click();
      await expect(page.getByRole("dialog")).toBeVisible();
    };
    const confirm = async () => {
      const dialog = page.getByRole("dialog");
      if (await dialog.getByRole("checkbox").count()) await dialog.getByRole("checkbox").check();
      await dialog.getByRole("button", { name: t("review.confirm") }).click();
    };
    await page.setViewportSize({ width, height });
    await instrumentVoice(page);
    await page.goto("/");
    await page.locator("html[data-nv-hydrated]").waitFor({ state: "attached" });
    await page.evaluate(() => document.fonts.ready);
    await shot("1-welcome");
    await page.getByRole("button", { name: t("welcome.start") }).click();
    await page.waitForTimeout(1_200);
    await shot("2-listening");
    await record();
    await shot("3-question-check");
    await confirm();
    await shot("4-topic");
    await page.getByRole("button", { name: t("journey.topic.continue") }).click();
    for (const question of journeyPack.intake) {
      await page.getByRole("group", { name: question.question.ta }).getByLabel(question.options[0]!.label.ta, { exact: true }).check();
    }
    await page.getByRole("heading", { name: t("journey.details.eligible") }).scrollIntoViewIfNeeded();
    await shot("5-details");
    await page.getByRole("button", { name: t("journey.details.explain") }).click();
    await page.getByRole("button", { name: t("explain.listenFirst") }).first().click();
    await page.waitForTimeout(500);
    await shot("6-explain");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: t("explain.ready") }).click();
    await page.getByRole("button", { name: t("teach.answerByVoice") }).click();
    await record();
    await shot("7-teachback-check");
    await confirm();
    await expect(page.locator("[data-verdict-result='MISUNDERSTOOD']")).toBeVisible();
    await page.locator("[data-verdict-result]").scrollIntoViewIfNeeded();
    await shot("8-misunderstood");
    await page.getByRole("button", { name: t("teach.tryAgain") }).click();
    await record();
    await confirm();
    await expect(page.locator("[data-verdict-result='UNDERSTOOD']")).toBeVisible();
    await page.locator("[data-verdict-result]").scrollIntoViewIfNeeded();
    await shot("9-understood");
    await page.getByRole("button", { name: t("teach.goToSteps") }).click();
    await shot("10-next-steps");
    await page.locator("section[aria-labelledby='contacts-title']").scrollIntoViewIfNeeded();
    await shot("11-contacts-documents");
  });
}
