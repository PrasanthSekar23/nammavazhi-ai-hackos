import type { Page } from "@playwright/test";

/*
 * Layout, language and contrast checks that run inside the page. They report problems
 * as readable strings so a failing test says exactly what and where.
 */

export interface DesignReport {
  readonly horizontalOverflow: string[];
  readonly controlsOutsideViewport: string[];
  readonly smallTargets: string[];
  readonly overlappingControls: string[];
  readonly overlappingText: string[];
  readonly clippedText: string[];
  readonly clipRiskForIndic: string[];
  readonly langMismatches: string[];
  readonly tightIndicLeading: string[];
  readonly lowContrast: string[];
  readonly contrastChecked: number;
}

export async function runDesignChecks(page: Page): Promise<DesignReport> {
  return page.evaluate(() => {
    const TAMIL = /[஀-௿]/u;
    const DEVANAGARI = /[ऀ-ॿ]/u;
    const vw = document.documentElement.clientWidth;

    const describe = (el: Element): string => {
      const text = (el.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
      const label = el.getAttribute("aria-label");
      const id = el.id ? `#${el.id}` : "";
      return `<${el.tagName.toLowerCase()}${id}> "${label ?? text}"`;
    };
    const isVisible = (el: Element): boolean => {
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") return false;
      if (el.closest(".nv-visually-hidden, [hidden]")) return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 1 && rect.height > 1;
    };
    const layerOf = (el: Element): string =>
      el.closest("[data-nv-layer]") ? "overlay" : el.closest("[data-nv-fixed]") ? "fixed" : "content";
    const intersects = (a: DOMRect, b: DOMRect, tolerance: number): boolean =>
      a.left < b.right - tolerance &&
      b.left < a.right - tolerance &&
      a.top < b.bottom - tolerance &&
      b.top < a.bottom - tolerance;
    const related = (a: Element, b: Element): boolean => a.contains(b) || b.contains(a);
    // With a modal dialog open, everything else is inert: only check the dialog's layer.
    const modalOpen = Boolean(document.querySelector("dialog[open]"));
    const inScope = (el: Element): boolean => !modalOpen || layerOf(el) === "overlay";

    const report = {
      horizontalOverflow: [] as string[],
      controlsOutsideViewport: [] as string[],
      smallTargets: [] as string[],
      overlappingControls: [] as string[],
      overlappingText: [] as string[],
      clippedText: [] as string[],
      clipRiskForIndic: [] as string[],
      langMismatches: [] as string[],
      tightIndicLeading: [] as string[],
      lowContrast: [] as string[],
      contrastChecked: 0,
    };

    if (document.documentElement.scrollWidth > vw + 1) {
      report.horizontalOverflow.push(`page is ${document.documentElement.scrollWidth}px wide in a ${vw}px viewport`);
    }

    // ---- Controls ----
    const controls = [
      ...document.querySelectorAll("a[href], button, input, textarea, select, [role='button'], [tabindex]:not([tabindex='-1'])"),
    ].filter((el) => isVisible(el) && inScope(el));

    for (const control of controls) {
      const rect = control.getBoundingClientRect();
      if (rect.left < -1 || rect.right > vw + 1) {
        report.controlsOutsideViewport.push(`${describe(control)} spans ${Math.round(rect.left)}–${Math.round(rect.right)}px`);
      }
      // Skip link is off-screen until focused.
      if (rect.bottom < 0) continue;
      let target = rect;
      let minimum = 48;
      // A checkbox or radio inside a <label> is operated through the whole label (WCAG 2.5.8).
      if (control instanceof HTMLInputElement && (control.type === "checkbox" || control.type === "radio")) {
        const label = control.closest("label");
        if (label) target = label.getBoundingClientRect();
      }
      if (control.getAttribute("data-nv-target") === "inline") minimum = 24; // WCAG 2.5.8 inline references
      if (target.width + 0.5 < minimum || target.height + 0.5 < minimum) {
        report.smallTargets.push(`${describe(control)} is ${Math.round(target.width)}×${Math.round(target.height)}px (min ${minimum})`);
      }
    }

    for (let i = 0; i < controls.length; i += 1) {
      for (let j = i + 1; j < controls.length; j += 1) {
        const a = controls[i]!;
        const b = controls[j]!;
        if (related(a, b) || layerOf(a) !== layerOf(b)) continue;
        if (intersects(a.getBoundingClientRect(), b.getBoundingClientRect(), 1)) {
          report.overlappingControls.push(`${describe(a)} overlaps ${describe(b)}`);
        }
      }
    }

    // ---- Text ----
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const textEntries: { el: Element; rects: DOMRect[]; text: string }[] = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent ?? "";
      if (!text.trim()) continue;
      const el = node.parentElement;
      if (!el || !isVisible(el) || !inScope(el) || el.closest("svg, script, style, noscript, textarea")) continue;

      const range = document.createRange();
      range.selectNodeContents(node);
      const rects = [...range.getClientRects()].filter((r) => r.width > 1 && r.height > 1);
      textEntries.push({ el, rects, text });

      const style = getComputedStyle(el);
      if (style.textOverflow === "ellipsis") report.clippedText.push(`${describe(el)} uses text-overflow: ellipsis`);

      const isTamil = TAMIL.test(text);
      const isDevanagari = DEVANAGARI.test(text);
      if (isTamil || isDevanagari) {
        const lang = el.closest("[lang]")?.getAttribute("lang") ?? "";
        if (isTamil && !lang.startsWith("ta")) report.langMismatches.push(`Tamil text in lang="${lang}": ${describe(el)}`);
        if (isDevanagari && !lang.startsWith("hi")) report.langMismatches.push(`Devanagari text in lang="${lang}": ${describe(el)}`);

        const fontSize = parseFloat(style.fontSize);
        const lineHeight = parseFloat(style.lineHeight);
        if (Number.isNaN(lineHeight) || lineHeight / fontSize < 1.3) {
          report.tightIndicLeading.push(`${describe(el)} line-height ${style.lineHeight} at ${style.fontSize}`);
        }
        // Vowel signs extend beyond the line box; any clipping ancestor can cut them off.
        for (let ancestor: Element | null = el; ancestor && ancestor !== document.body; ancestor = ancestor.parentElement) {
          const a = getComputedStyle(ancestor);
          if (/(hidden|clip)/.test(`${a.overflowX} ${a.overflowY}`)) {
            report.clipRiskForIndic.push(`${describe(el)} inside overflow:${a.overflowX}/${a.overflowY} ${describe(ancestor)}`);
            break;
          }
        }
      }

      // Any clipping container whose content is larger than its box.
      for (let ancestor: Element | null = el; ancestor && ancestor !== document.body; ancestor = ancestor.parentElement) {
        const a = getComputedStyle(ancestor);
        if (/(hidden|clip)/.test(`${a.overflowX} ${a.overflowY}`) && !ancestor.classList.contains("nv-visually-hidden")) {
          if (ancestor.scrollWidth > ancestor.clientWidth + 1 || ancestor.scrollHeight > ancestor.clientHeight + 1) {
            report.clippedText.push(`${describe(el)} is clipped by ${describe(ancestor)}`);
          }
          break;
        }
      }
    }

    // Fonts' content boxes are taller than the line box, so text on consecutive lines
    // "touches" by design. Compare the glyph core (middle half of each box) instead.
    const core = (r: DOMRect): DOMRect => new DOMRect(r.x, r.y + r.height * 0.25, r.width, r.height * 0.5);
    for (let i = 0; i < textEntries.length; i += 1) {
      for (let j = i + 1; j < textEntries.length; j += 1) {
        const a = textEntries[i]!;
        const b = textEntries[j]!;
        if (a.el === b.el || related(a.el, b.el) || layerOf(a.el) !== layerOf(b.el)) continue;
        const hit = a.rects.some((ra) => b.rects.some((rb) => intersects(core(ra), core(rb), 1)));
        if (hit) report.overlappingText.push(`${describe(a.el)} overlaps ${describe(b.el)}`);
      }
    }

    // ---- Contrast of rendered text ----
    const parse = (value: string): [number, number, number, number] | null => {
      const m = /^rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)$/.exec(value);
      return m ? [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])] : null;
    };
    const lum = ([r, g, b]: number[]): number => {
      const c = [r!, g!, b!].map((v) => {
        const s = v / 255;
        return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
    };
    const blend = (top: number[], bottom: number[]): number[] => {
      const a = top[3]!;
      return [0, 1, 2].map((i) => top[i]! * a + bottom[i]! * (1 - a)).concat(1);
    };
    const checked = new Set<Element>();
    for (const { el } of textEntries) {
      if (checked.has(el) || el.closest("[aria-disabled='true'], :disabled")) continue;
      checked.add(el);
      const style = getComputedStyle(el);
      const fg = parse(style.color);
      if (!fg) continue;
      let opacity = 1;
      const layers: number[][] = [];
      let unknown = false;
      for (let node: Element | null = el; node; node = node.parentElement) {
        const s = getComputedStyle(node);
        opacity *= Number(s.opacity);
        if (s.backgroundImage !== "none") unknown = true;
        const bg = parse(s.backgroundColor);
        if (bg && bg[3] > 0) {
          layers.push(bg);
          if (bg[3] >= 1) break;
        }
      }
      if (unknown || opacity < 1) continue;
      let background = [255, 255, 255, 1];
      for (const layer of layers.reverse()) background = blend(layer, background);
      const foreground = fg[3] < 1 ? blend(fg, background) : fg;
      const [l1, l2] = [lum(foreground), lum(background)].sort((x, y) => y - x);
      const ratio = (l1! + 0.05) / (l2! + 0.05);
      const size = parseFloat(style.fontSize);
      const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
      const minimum = large ? 3 : 4.5;
      report.contrastChecked += 1;
      if (ratio + 0.005 < minimum) {
        report.lowContrast.push(`${describe(el)} ${ratio.toFixed(2)}:1 (needs ${minimum}) color ${style.color}`);
      }
    }

    return report;
  });
}

/** Names of the font faces the page actually loaded, with their scripts. */
export async function loadedScripts(page: Page): Promise<{ tamil: boolean; devanagari: boolean; latin: boolean }> {
  return page.evaluate(async () => {
    await document.fonts.ready;
    const loaded = [...document.fonts].filter((face) => face.status === "loaded").map((face) => face.unicodeRange.toUpperCase());
    return {
      tamil: loaded.some((range) => /U\+B82/.test(range)),
      devanagari: loaded.some((range) => /U\+900/.test(range)),
      latin: loaded.some((range) => /U\+0-FF|U\+0000-00FF/.test(range)),
    };
  });
}
