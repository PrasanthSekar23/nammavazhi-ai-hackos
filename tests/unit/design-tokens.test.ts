import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrastRatio, formatRatio, parseHex } from "@/core/design/contrast";
import { color, contrastRequirements, cssVariableBlocks, scriptTypography, tokensCss } from "@/core/design/tokens";

describe("contrast maths", () => {
  it("matches known WCAG reference values", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 5);
    expect(contrastRatio("#FFFFFF", "#FFFFFF")).toBeCloseTo(1, 5);
    expect(contrastRatio("#767676", "#FFFFFF")).toBeGreaterThanOrEqual(4.5); // the classic AA grey
    expect(contrastRatio("#777777", "#FFFFFF")).toBeLessThan(4.5);
  });

  it("is symmetric and never rounds up", () => {
    expect(contrastRatio(color.ink, color.canvas)).toBe(contrastRatio(color.canvas, color.ink));
    expect(formatRatio(4.4999)).toBe("4.49:1");
  });

  it("rejects malformed colours", () => {
    expect(() => parseHex("#FFF")).toThrow();
    expect(() => parseHex("rgb(0,0,0)")).toThrow();
  });
});

describe("design tokens", () => {
  it("defines every colour as a six-digit hex value", () => {
    for (const [name, value] of Object.entries(color)) {
      expect(value, name).toMatch(/^#[0-9A-F]{6}$/);
    }
  });

  it("every approved colour pairing meets its WCAG minimum", () => {
    const failures = contrastRequirements
      .map((pair) => ({ ...pair, ratio: contrastRatio(color[pair.foreground], color[pair.background]) }))
      .filter((pair) => pair.ratio < pair.minimum)
      .map((pair) => `${pair.foreground} on ${pair.background}: ${formatRatio(pair.ratio)} < ${pair.minimum}:1 (${pair.use})`);
    expect(failures).toEqual([]);
    expect(contrastRequirements.length).toBeGreaterThan(40);
  });

  it("keeps turmeric decorative on light surfaces (it fails 3:1 there by design)", () => {
    expect(contrastRatio(color.turmeric, color.canvas)).toBeLessThan(3);
    const misuse = contrastRequirements.filter(
      (pair) => pair.foreground === "turmeric" && ["canvas", "surface"].includes(pair.background),
    );
    expect(misuse).toEqual([]);
  });

  it("gives Tamil and Devanagari more line height than Latin", () => {
    for (const script of ["tamil", "devanagari"] as const) {
      expect(Number(scriptTypography[script].leadingBody)).toBeGreaterThan(Number(scriptTypography.latin.leadingBody));
      expect(Number(scriptTypography[script].leadingDisplay)).toBeGreaterThanOrEqual(1.3);
      expect(Number(scriptTypography[script].leadingTight)).toBeGreaterThanOrEqual(1.3);
    }
  });

  it("lists each script's own font first, so shared characters use the matching design", () => {
    expect(scriptTypography.tamil.fontText.startsWith("var(--nv-font-mukta-malar-tamil)")).toBe(true);
    expect(scriptTypography.devanagari.fontText.startsWith("var(--nv-font-mukta-devanagari)")).toBe(true);
    expect(scriptTypography.tamil.fontDisplay.startsWith("var(--nv-font-anek-tamil)")).toBe(true);
    expect(scriptTypography.devanagari.fontDisplay.startsWith("var(--nv-font-anek-devanagari)")).toBe(true);
  });

  it("tokens.css is exactly what tokens.ts generates (run `npm run tokens` after changes)", () => {
    const css = readFileSync("src/ui/theme/tokens.css", "utf8").replace(/\r\n/g, "\n");
    expect(css).toBe(tokensCss());
    expect(Object.keys(cssVariableBlocks())).toEqual([":root", ":lang(en)", ":lang(ta)", ":lang(hi)"]);
  });
});
