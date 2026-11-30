/**
 * NammaVazhi design tokens — Direction A′ "Kolam: Margazhi Dawn".
 *
 * This file is the single source of truth. `src/ui/theme/tokens.css` mirrors it as CSS
 * custom properties, and a unit test fails if the two drift apart. It is framework-free so
 * the future mobile app can import the same values.
 *
 * Kolam are drawn in white rice flour on the swept threshold at dawn, especially in the
 * month of Margazhi. The palette follows that scene: rice-white reading surfaces, a
 * pre-dawn indigo threshold band used once (welcome hero and voice bar), sunrise turmeric
 * for the user's voice, mango-leaf green for understanding and action, and kumkum red
 * reserved for system errors only, never for a learner's mistake.
 */

export const color = {
  /** Reading surfaces. Neutral rice-white, deliberately not cream. */
  canvas: "#F7F7F3",
  surface: "#FFFFFF",
  surfaceSunken: "#EFEFE8",
  ink: "#161A33",
  inkMuted: "#4F5470",
  /** Boundaries of interactive controls (meets 3:1). */
  border: "#80849A",
  /** Decorative dividers only; never the sole boundary of a control. */
  divider: "#DCDCD3",

  primary: "#2B3990",
  primaryHover: "#222D78",
  onPrimary: "#FFFFFF",
  indigoTint: "#E7E9F5",

  /** The threshold band: welcome hero and voice bar. */
  dawn: "#1B2140",
  dawnRaised: "#262D52",
  onDawn: "#F7F7F3",
  onDawnMuted: "#B9BEDA",

  /** The user's voice. Fill or decoration only on light surfaces (2.0:1). */
  turmeric: "#E8A317",
  /** Turmeric for state graphics on light surfaces (meets 3:1). */
  turmericStrong: "#A87400",
  turmericTint: "#FBF0D4",
  onTurmeric: "#161A33",

  leaf: "#2F6B3F",
  leafTint: "#E4EFE6",
  leafOnDawn: "#7FC79A",

  /** System errors only. */
  kumkum: "#B1251B",
  kumkumTint: "#FAE8E5",
  kumkumOnDawn: "#FF9A8F",
} as const;

export type ColorToken = keyof typeof color;

/** Font sizes. Fluid sizes keep a rem term so browser zoom still enlarges them. */
export const fontSize = {
  xs: "0.8125rem",
  sm: "0.875rem",
  md: "1rem",
  /** Default reading size (18 px). */
  lg: "1.125rem",
  xl: "1.375rem",
  "2xl": "clamp(1.5rem, 1.3rem + 0.9vw, 1.875rem)",
  "3xl": "clamp(1.75rem, 1.35rem + 1.8vw, 2.625rem)",
  display: "clamp(2.125rem, 1.45rem + 3vw, 4rem)",
} as const;

export type ScriptId = "latin" | "tamil" | "devanagari";

export interface ScriptTypography {
  /** Unitless line heights. Indic scripts need more room for vowel signs above and below. */
  readonly leadingBody: string;
  readonly leadingHeading: string;
  readonly leadingDisplay: string;
  readonly leadingTight: string;
  /** Multiplier for display and large headings; long Tamil words need a smaller size to fit. */
  readonly displayScale: string;
  readonly headingScale: string;
  readonly fontDisplay: string;
  readonly fontText: string;
}

const SYSTEM_LATIN = "system-ui, sans-serif";
const SYSTEM_TAMIL = '"Nirmala UI", "Noto Sans Tamil", "Tamil Sangam MN", sans-serif';
const SYSTEM_DEVANAGARI = '"Nirmala UI", "Noto Sans Devanagari", "Kohinoor Devanagari", sans-serif';

/**
 * Per-script typography. Font stacks list the script's own face first, so shared
 * characters such as ₹ and the danda come from the matching design. Each face has a
 * `unicode-range`, so the browser downloads only the scripts a page actually contains.
 */
export const scriptTypography: Readonly<Record<ScriptId, ScriptTypography>> = {
  latin: {
    leadingBody: "1.5",
    leadingHeading: "1.2",
    leadingDisplay: "1.08",
    leadingTight: "1.25",
    displayScale: "1",
    headingScale: "1",
    fontDisplay: `var(--nv-font-anek-latin-ext), var(--nv-font-anek-latin), ${SYSTEM_LATIN}`,
    fontText: `var(--nv-font-mukta-latin-ext), var(--nv-font-mukta-latin), ${SYSTEM_LATIN}`,
  },
  tamil: {
    leadingBody: "1.7",
    leadingHeading: "1.4",
    leadingDisplay: "1.32",
    leadingTight: "1.45",
    displayScale: "0.84",
    headingScale: "0.92",
    fontDisplay: `var(--nv-font-anek-tamil), var(--nv-font-anek-latin-ext), var(--nv-font-anek-latin), ${SYSTEM_TAMIL}`,
    fontText: `var(--nv-font-mukta-malar-tamil), var(--nv-font-mukta-latin-ext), var(--nv-font-mukta-latin), ${SYSTEM_TAMIL}`,
  },
  devanagari: {
    leadingBody: "1.65",
    leadingHeading: "1.35",
    leadingDisplay: "1.32",
    leadingTight: "1.4",
    displayScale: "0.94",
    headingScale: "1",
    fontDisplay: `var(--nv-font-anek-devanagari), var(--nv-font-anek-latin-ext), var(--nv-font-anek-latin), ${SYSTEM_DEVANAGARI}`,
    fontText: `var(--nv-font-mukta-devanagari), var(--nv-font-mukta-latin-ext), var(--nv-font-mukta-latin), ${SYSTEM_DEVANAGARI}`,
  },
};

/** System fonts for labels written in a language other than the page's (e.g. the language menu). */
export const nativeSystemFontStack =
  'system-ui, "Nirmala UI", "Noto Sans Tamil", "Noto Sans Devanagari", "Tamil Sangam MN", "Kohinoor Devanagari", sans-serif';

/** 4-point spacing scale, in rem so it follows the user's font size. */
export const space = {
  "1": "0.25rem",
  "2": "0.5rem",
  "3": "0.75rem",
  "4": "1rem",
  "5": "1.25rem",
  "6": "1.5rem",
  "8": "2rem",
  "10": "2.5rem",
  "12": "3rem",
  "16": "4rem",
  "20": "5rem",
  "24": "6rem",
} as const;

/** Radii vary by role so surfaces do not all look alike. */
export const radius = {
  xs: "6px",
  sm: "10px",
  md: "16px",
  lg: "24px",
  xl: "32px",
  pill: "999px",
} as const;

export const motion = {
  durationInstant: "80ms",
  durationFast: "160ms",
  durationBase: "240ms",
  durationSlow: "400ms",
  /** The one orchestrated moment: the welcome kolam drawing itself. */
  durationDraw: "1200ms",
  /** One loop of the "processing" trace around the voice ring. */
  durationTrace: "1600ms",
  easeStandard: "cubic-bezier(0.2, 0, 0, 1)",
  easeExit: "cubic-bezier(0.4, 0, 1, 1)",
  easeDraw: "cubic-bezier(0.65, 0, 0.35, 1)",
} as const;

/**
 * Component sizes. The voice bar is 90 px (status line over a 60 px ring row) and
 * 64 px in compact mode (short viewports or keyboard open). The ring is the mic's
 * touch target; the 48 px mic disc inside it is the visual centre.
 */
export const size = {
  targetMin: "3rem",
  topBar: "3.5rem",
  voiceBar: "5.625rem",
  voiceBarCompact: "4rem",
  mic: "3rem",
  ring: "3.75rem",
  micCompact: "2.25rem",
  ringCompact: "3.5rem",
  measure: "38rem",
  column: "45rem",
  aside: "20rem",
  shell: "80rem",
} as const;

export const shadow = {
  raise: "0 0.125rem 0.5rem rgba(22, 26, 51, 0.08)",
  bar: "0 0.75rem 2rem rgba(22, 26, 51, 0.12)",
  sheet: "0 -0.5rem 2rem rgba(22, 26, 51, 0.18)",
} as const;

export const zIndex = {
  sticky: "10",
  bar: "20",
  overlay: "100",
} as const;

/**
 * Layout breakpoints in CSS pixels. Media queries use the em equivalents
 * (px / 16) so they respond to text zoom as well.
 */
export const breakpoints = {
  /** Phones: everything below `medium`. Small phones are 320–360 px wide. */
  medium: 600,
  /** Tablet layouts start here; the voice bar stays docked. */
  expanded: 1024,
  /** Three-column desktop layout with the journey rail. */
  wide: 1280,
  /** Viewports shorter than this (keyboard open, landscape) use the 64 px compact voice bar. */
  shortHeight: 600,
} as const;

export interface ContrastRequirement {
  readonly foreground: ColorToken;
  readonly background: ColorToken;
  /** 4.5 for text, 3 for state graphics, focus indicators and control boundaries. */
  readonly minimum: 4.5 | 3;
  readonly use: string;
}

/** Every colour pairing the interface is allowed to use. Unit-tested against WCAG 2.x. */
export const contrastRequirements: readonly ContrastRequirement[] = [
  ...(["canvas", "surface", "surfaceSunken", "turmericTint", "leafTint", "kumkumTint", "indigoTint"] as const).flatMap(
    (background) => [
      { foreground: "ink", background, minimum: 4.5, use: "Body text" } as const,
      { foreground: "inkMuted", background, minimum: 4.5, use: "Secondary text" } as const,
      { foreground: "primary", background, minimum: 4.5, use: "Links and primary text" } as const,
      { foreground: "border", background, minimum: 3, use: "Control boundary" } as const,
    ],
  ),
  { foreground: "onPrimary", background: "primary", minimum: 4.5, use: "Primary button label" },
  { foreground: "onPrimary", background: "primaryHover", minimum: 4.5, use: "Primary button label (hover)" },
  { foreground: "onTurmeric", background: "turmeric", minimum: 4.5, use: "Label on turmeric fill (mic, start)" },
  { foreground: "leaf", background: "canvas", minimum: 4.5, use: "Understood and success text" },
  { foreground: "leaf", background: "surface", minimum: 4.5, use: "Understood and success text" },
  { foreground: "leaf", background: "leafTint", minimum: 4.5, use: "Understood panel text" },
  { foreground: "kumkum", background: "canvas", minimum: 4.5, use: "Error text" },
  { foreground: "kumkum", background: "surface", minimum: 4.5, use: "Error text" },
  { foreground: "kumkum", background: "kumkumTint", minimum: 4.5, use: "Error panel text" },
  { foreground: "turmericStrong", background: "canvas", minimum: 3, use: "Partial-understanding glyph" },
  { foreground: "turmericStrong", background: "surface", minimum: 3, use: "Partial-understanding glyph" },
  { foreground: "turmericStrong", background: "turmericTint", minimum: 3, use: "Partial panel glyph" },
  { foreground: "onDawn", background: "dawn", minimum: 4.5, use: "Text on the threshold band" },
  { foreground: "onDawn", background: "dawnRaised", minimum: 4.5, use: "Text on raised band controls" },
  { foreground: "onDawnMuted", background: "dawn", minimum: 4.5, use: "Secondary text on the band" },
  { foreground: "onDawnMuted", background: "dawnRaised", minimum: 4.5, use: "Secondary text on band controls" },
  { foreground: "turmeric", background: "dawn", minimum: 4.5, use: "Recording state and focus ring on the band" },
  { foreground: "turmeric", background: "dawnRaised", minimum: 3, use: "Focus ring on band controls" },
  { foreground: "leafOnDawn", background: "dawn", minimum: 4.5, use: "Speaking state on the band" },
  { foreground: "kumkumOnDawn", background: "dawn", minimum: 4.5, use: "Error state on the band" },
];

function kebab(value: string): string {
  return value.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
}

function scriptVariables(script: ScriptTypography): Record<string, string> {
  return {
    "--nv-leading-body": script.leadingBody,
    "--nv-leading-heading": script.leadingHeading,
    "--nv-leading-display": script.leadingDisplay,
    "--nv-leading-tight": script.leadingTight,
    "--nv-display-scale": script.displayScale,
    "--nv-heading-scale": script.headingScale,
    "--nv-font-display": script.fontDisplay,
    "--nv-font-text": script.fontText,
  };
}

/**
 * CSS custom properties grouped by selector, exactly as `tokens.css` must declare them.
 * `:lang(en)` restores Latin values for English text inside a Tamil or Hindi page.
 */
export function cssVariableBlocks(): Record<string, Record<string, string>> {
  const root: Record<string, string> = {};
  for (const [name, value] of Object.entries(color)) root[`--nv-color-${kebab(name)}`] = value;
  for (const [name, value] of Object.entries(fontSize)) root[`--nv-text-${name}`] = value;
  for (const [name, value] of Object.entries(space)) root[`--nv-space-${name}`] = value;
  for (const [name, value] of Object.entries(radius)) root[`--nv-radius-${name}`] = value;
  for (const [name, value] of Object.entries(motion)) root[`--nv-${kebab(name)}`] = value;
  for (const [name, value] of Object.entries(size)) root[`--nv-size-${kebab(name)}`] = value;
  for (const [name, value] of Object.entries(shadow)) root[`--nv-shadow-${name}`] = value;
  for (const [name, value] of Object.entries(zIndex)) root[`--nv-z-${name}`] = value;
  root["--nv-font-native-system"] = nativeSystemFontStack;
  Object.assign(root, scriptVariables(scriptTypography.latin));

  return {
    ":root": root,
    ":lang(en)": scriptVariables(scriptTypography.latin),
    ":lang(ta)": scriptVariables(scriptTypography.tamil),
    ":lang(hi)": scriptVariables(scriptTypography.devanagari),
  };
}

/** The exact contents of `src/ui/theme/tokens.css`. */
export function tokensCss(): string {
  const lines = [
    "/* Generated from src/core/design/tokens.ts by `npm run tokens`. Do not edit by hand. */",
    "",
  ];
  for (const [selector, variables] of Object.entries(cssVariableBlocks())) {
    lines.push(`${selector} {`);
    for (const [name, value] of Object.entries(variables)) lines.push(`  ${name}: ${value};`);
    lines.push("}", "");
  }
  return lines.join("\n");
}
