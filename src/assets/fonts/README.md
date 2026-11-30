# Bundled fonts

All fonts are licensed under the **SIL Open Font License 1.1**. Each family's licence is kept next to its files as `OFL.txt`, unchanged. None of the families declares a Reserved Font Name. The files are unmodified Google Fonts web subsets: no glyphs were added, removed or renamed by this project.

The fonts are served from this app (via `next/font/local` in `src/ui/theme/fonts.ts`), so browsers never contact Google at runtime.

| Family | Role | Designer | File | Subset | Bytes |
|---|---|---|---|---|---|
| Anek Latin | Display and UI labels, weight 600 | Ek Type | `anek-latin/anek-latin-600-latin.woff2` | latin | 20,164 |
| Anek Latin | | | `anek-latin/anek-latin-600-latin-ext.woff2` | latin-ext (includes ₹) | 17,320 |
| Anek Tamil | Display and UI labels, weight 600 | Ek Type | `anek-tamil/anek-tamil-600-tamil.woff2` | tamil | 18,168 |
| Anek Devanagari | Display and UI labels, weight 600 | Ek Type | `anek-devanagari/anek-devanagari-600-devanagari.woff2` | devanagari | 95,068 |
| Mukta | Body text, weight 400 | Ek Type (Girish Dalvi) | `mukta/mukta-400-latin.woff2` | latin | 20,480 |
| Mukta | | | `mukta/mukta-400-latin-ext.woff2` | latin-ext | 14,676 |
| Mukta | | | `mukta/mukta-400-devanagari.woff2` | devanagari | 99,352 |
| Mukta Malar | Body text, weight 400 | Ek Type | `mukta-malar/mukta-malar-400-tamil.woff2` | tamil | 31,380 |
| Anek Tamil | The name "தமிழ்" only (language menus) | Ek Type | `anek-tamil/anek-tamil-600-names.woff2` | 5 glyphs | 1,540 |
| Anek Devanagari | The name "हिन्दी" only (language menus) | Ek Type | `anek-devanagari/anek-devanagari-600-names.woff2` | 6 glyphs | 2,928 |

Each subset is declared with its own `unicode-range`, so a page downloads only the scripts it actually shows. Measured first-view font transfer: English ≈ 41 KB, Tamil ≈ 90 KB, Hindi ≈ 235 KB (end-to-end budgets: 60, 120 and 260 KB). The two name-only subsets let any page show "தமிழ்" and "हिन्दी" in their own design for about 4 KB.

## Provenance (downloaded 2026-11-23)

- **Font files:** Google Fonts CSS API (`https://fonts.googleapis.com/css2`), requests `family=Anek+Latin:wght@600`, `Anek+Tamil:wght@600`, `Anek+Devanagari:wght@600`, `Mukta:wght@400` and `Mukta+Malar:wght@400`. Files served from `fonts.gstatic.com` at font versions `aneklatin/v11`, `anektamil/v18`, `anekdevanagari/v17`, `mukta/v17`, `muktamalar/v14`.
- **Name-only subsets (same day):** the same API with `&text=`: `family=Anek+Tamil:wght@600&text=தமிழ்` and `family=Anek+Devanagari:wght@600&text=हिन्दी` (unmodified Google Fonts output).
- **Licences:** `ofl/<family>/OFL.txt` from the official `google/fonts` repository at commit `06bfe0d62a98375cb09c942fa18e68bd32cff057` (2026-11-20).

## SHA-256

```
26d7e061d122de79249bb59e8bbdf9d4af45c914dd6237bfa5beb3be381199af  anek-devanagari/anek-devanagari-600-devanagari.woff2
6ff90d5b2a5f37b938608bf2e40e1918919340f775f21a77ef21eef2dd5a44da  anek-latin/anek-latin-600-latin-ext.woff2
7ee0305d946155214aa32c5269dd9df3422fd6ebabd2e92130c9dc32d9317a45  anek-latin/anek-latin-600-latin.woff2
427a88a0941f1204fdbb9014e3aff521a897c92b88b30c9ca56690bebd36e387  anek-tamil/anek-tamil-600-tamil.woff2
1c5e771087a1a8d3079c3cdf3958397e2ac5dce94ef4651c1e6a0e86e09be21e  anek-tamil/anek-tamil-600-names.woff2
8921bb2078610b5e23a444a518719561993442022147a3adca4a1c24063db239  anek-devanagari/anek-devanagari-600-names.woff2
0d7af641f651bcb741e2a45fb53f46a5032ae1b1f7bb4c268866f73baf9ae66c  mukta-malar/mukta-malar-400-tamil.woff2
afc56ae914fef150c28299cd40e295a61f41598615e8aa9a833cd7478167f5d5  mukta/mukta-400-devanagari.woff2
7e12e48e1547755eefdba66c7a701d69a143b848309399891f8db292af5a2442  mukta/mukta-400-latin-ext.woff2
510168c767781af2e91c8c62b29baef5673b3b00445e9ab97fc2d0cdc99fd8c3  mukta/mukta-400-latin.woff2
```

## Rules

- Do not modify these files. If a different weight or subset is needed, download it the same way, record it here and keep the licence.
- Weight 600 exists only in Anek and weight 400 only in Mukta. Bold text therefore uses the display family, and `font-synthesis: none` prevents browsers from faking bold or italic forms of Tamil and Devanagari.
