import localFont from "next/font/local";

/*
 * Self-hosted OFL fonts (see src/assets/fonts/README.md). One loader call per script
 * subset, each with its own `unicode-range`, so a page downloads only the scripts it
 * shows. Only the two Latin faces are preloaded; Tamil and Devanagari load on demand.
 * The per-language font stacks that use these variables live in src/core/design/tokens.ts.
 *
 * next/font requires literal option values, so the ranges are written out in each call.
 */

export const anekLatin = localFont({
  src: "../../assets/fonts/anek-latin/anek-latin-600-latin.woff2",
  weight: "600",
  style: "normal",
  display: "swap",
  variable: "--nv-font-anek-latin",
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
    },
  ],
});

export const anekLatinExt = localFont({
  src: "../../assets/fonts/anek-latin/anek-latin-600-latin-ext.woff2",
  weight: "600",
  style: "normal",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  variable: "--nv-font-anek-latin-ext",
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF",
    },
  ],
});

export const anekTamil = localFont({
  src: "../../assets/fonts/anek-tamil/anek-tamil-600-tamil.woff2",
  weight: "600",
  style: "normal",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  variable: "--nv-font-anek-tamil",
  declarations: [{ prop: "unicode-range", value: "U+0964-0965, U+0B82-0BFA, U+200C-200D, U+20B9, U+25CC" }],
});

export const anekDevanagari = localFont({
  src: "../../assets/fonts/anek-devanagari/anek-devanagari-600-devanagari.woff2",
  weight: "600",
  style: "normal",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  variable: "--nv-font-anek-devanagari",
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0900-097F, U+1CD0-1CF4, U+1CF7-1CF9, U+200C-200D, U+20A8, U+20B9, U+20F0, U+25CC, U+A830-A839, U+A8E0-A8FF, U+11B00-11B0A",
    },
  ],
});

export const muktaLatin = localFont({
  src: "../../assets/fonts/mukta/mukta-400-latin.woff2",
  weight: "400",
  style: "normal",
  display: "swap",
  variable: "--nv-font-mukta-latin",
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
    },
  ],
});

export const muktaLatinExt = localFont({
  src: "../../assets/fonts/mukta/mukta-400-latin-ext.woff2",
  weight: "400",
  style: "normal",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  variable: "--nv-font-mukta-latin-ext",
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF",
    },
  ],
});

export const muktaDevanagari = localFont({
  src: "../../assets/fonts/mukta/mukta-400-devanagari.woff2",
  weight: "400",
  style: "normal",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  variable: "--nv-font-mukta-devanagari",
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0900-097F, U+1CD0-1CF4, U+1CF7-1CF9, U+200C-200D, U+20A8, U+20B9, U+20F0, U+25CC, U+A830-A839, U+A8E0-A8FF, U+11B00-11B0A",
    },
  ],
});

export const muktaMalarTamil = localFont({
  src: "../../assets/fonts/mukta-malar/mukta-malar-400-tamil.woff2",
  weight: "400",
  style: "normal",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  variable: "--nv-font-mukta-malar-tamil",
  declarations: [{ prop: "unicode-range", value: "U+0964-0965, U+0B82-0BFA, U+200C-200D, U+20B9, U+25CC" }],
});

/*
 * Name-only subsets: just the glyphs of "தமிழ்" and "हिन्दी", so a language menu can show
 * each name in its own design on any page without downloading the whole script.
 */
export const anekTamilNames = localFont({
  src: "../../assets/fonts/anek-tamil/anek-tamil-600-names.woff2",
  weight: "600",
  style: "normal",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  variable: "--nv-font-anek-tamil-names",
  declarations: [{ prop: "unicode-range", value: "U+0BA4, U+0BAE, U+0BB4, U+0BBF, U+0BCD" }],
});

export const anekDevanagariNames = localFont({
  src: "../../assets/fonts/anek-devanagari/anek-devanagari-600-names.woff2",
  weight: "600",
  style: "normal",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  variable: "--nv-font-anek-devanagari-names",
  declarations: [{ prop: "unicode-range", value: "U+0926, U+0928, U+0939, U+093F-0940, U+094D" }],
});

/** Class names that declare every font CSS variable; applied once on <html>. */
export const fontVariableClassNames = [
  anekLatin,
  anekLatinExt,
  anekTamil,
  anekDevanagari,
  muktaLatin,
  muktaLatinExt,
  muktaDevanagari,
  muktaMalarTamil,
  anekTamilNames,
  anekDevanagariNames,
]
  .map((font) => font.variable)
  .join(" ");
