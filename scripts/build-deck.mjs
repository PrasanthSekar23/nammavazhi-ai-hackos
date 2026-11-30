// Renders the pitch deck (docs/submission/deck/index.html) to
// docs/submission/NammaVazhi-AI-pitch-deck.pdf with the locally installed Google Chrome,
// driven by Playwright from node_modules. No network: the deck is self-contained.
//
//   node scripts/build-deck.mjs                    # build the PDF and check its page count
//   node scripts/build-deck.mjs --preview <dir>    # also write one PNG per slide into <dir>
//
// The PDF must have exactly one page per <section class="slide">; the script fails otherwise.

import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const deckHtml = path.join(root, "docs", "submission", "deck", "index.html");
const outPdf = path.join(root, "docs", "submission", "NammaVazhi-AI-pitch-deck.pdf");

const previewIndex = process.argv.indexOf("--preview");
const previewDir = previewIndex > -1 ? path.resolve(process.argv[previewIndex + 1] ?? "") : null;
if (previewIndex > -1 && !process.argv[previewIndex + 1]) {
  console.error("--preview needs a directory");
  process.exit(2);
}

if (!existsSync(deckHtml)) {
  console.error(`Deck not found: ${deckHtml}`);
  process.exit(1);
}

const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  // Only local files may load; anything else would mean the deck is not self-contained.
  const external = [];
  await page.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith("file:") || url.startsWith("data:")) return route.continue();
    external.push(url);
    return route.abort();
  });
  await page.goto(pathToFileURL(deckHtml).href, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  if (external.length > 0) throw new Error(`Deck tried to load external resources: ${external.join(", ")}`);

  const broken = await page.$$eval("img", (images) => images.filter((img) => !img.complete || img.naturalWidth === 0).map((img) => img.getAttribute("src")));
  if (broken.length > 0) throw new Error(`Images failed to load: ${broken.join(", ")}`);

  // Content that spills past the slide or into the footer band (bottom 52 px). Decorative
  // elements (aria-hidden) may bleed off the edge on purpose.
  const overflowing = await page.$$eval("section.slide", (slides) =>
    slides
      .map((slide, index) => {
        const box = slide.getBoundingClientRect();
        const over = [...slide.querySelectorAll("*")].some((element) => {
          if (element.closest("[aria-hidden='true']")) return false;
          const rect = element.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) return false;
          return rect.bottom > box.bottom - 52 + 1 || rect.right > box.right + 1 || rect.left < box.left - 1;
        });
        return { index: index + 1, over };
      })
      .filter((slide) => slide.over)
      .map((slide) => slide.index),
  );
  if (overflowing.length > 0) console.warn(`Warning: content overflows on slide(s) ${overflowing.join(", ")}`);

  const slideCount = await page.locator("section.slide").count();

  if (previewDir) {
    mkdirSync(previewDir, { recursive: true });
    const slides = page.locator("section.slide");
    for (let index = 0; index < slideCount; index += 1) {
      const file = path.join(previewDir, `slide-${String(index + 1).padStart(2, "0")}.png`);
      await slides.nth(index).screenshot({ path: file });
    }
    console.log(`Preview PNGs: ${previewDir}`);
  }

  await page.emulateMedia({ media: "print" });
  await page.pdf({ path: outPdf, width: "13.333in", height: "7.5in", printBackground: true, preferCSSPageSize: true });

  const pdf = readFileSync(outPdf).toString("latin1");
  const pageCount = (pdf.match(/\/Type\s*\/Page(?![a-zA-Z])/g) ?? []).length;
  const sizeKb = Math.round(statSync(outPdf).size / 1024);
  console.log(`Slides: ${slideCount}. PDF pages: ${pageCount}. ${path.relative(root, outPdf)} (${sizeKb} KB)`);
  if (pageCount !== slideCount) {
    throw new Error(`Page count ${pageCount} does not match slide count ${slideCount}`);
  }
} finally {
  await browser.close();
}
