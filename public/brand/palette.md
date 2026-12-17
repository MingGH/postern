# Waxwing brand — “The Sealed Gate”

> **Seal it before it leaves.**
> Post-quantum hybrid encryption, right in your browser. No uploads. No accounts. No tracking.

Waxwing is a free, open-source, browser-only file-encryption tool. Its brand should feel
like warm letterpress stationery rather than a security dashboard: quiet confidence,
editorial type, craft, and a little wit. No neon, no padlocks, no hooded figures.

---

## 1. The mark

**Concept — the Sealed Gate.** One compact shape carries all three parts of the name and
the promise:

| Part | What it is | Why it is there |
| --- | --- | --- |
| **Wax-seal roundel** | deep-pine disc with an inset lime rim | wax seals mean privacy, intent, something sealed by hand — the craft layer |
| **Waxwing crest** | a swept two-feather crest breaking the rim at top-left | the bird; the one asymmetric, living gesture in an otherwise formal seal |
| **Postern gate + wax drop** | a pointed arch cut out in lime, with one tangerine drop inside | a threshold only the key-holder can pass; the drop reads as sealing wax, as a keyhole, and as the full stop in “Seal it before it leaves.” |

At **16 px** it is a dark roundel, a light pointed arch, one warm dot and a tiny crest nub —
still unmistakably “a seal with a door in it”. At **96 px+** the inset rim, the feather
sweep and the drop reward a closer look. The artwork is original; no third-party marks are
used in the logo.

### Master geometry — `viewBox="0 0 512 512"` (y-down)

| Part | Geometry | Fill |
| --- | --- | --- |
| Crest, main feather | `M168 152C158 100 190 50 258 22C238 60 238 92 256 128Z` | `#0C2B24` |
| Crest, rear feather | `M138 176C132 140 148 110 182 88C176 114 184 134 204 150Z` | `#0C2B24` |
| Wax-seal roundel | `<circle cx="256" cy="286" r="198"/>` | `#0C2B24` |
| Inset rim | `<circle cx="256" cy="286" r="173" fill="none"/>`, stroke-width 5 | `#D9F36F`, opacity 0.42 |
| Pointed postern gate | `M204 406V308C204 264 224 230 256 204C288 230 308 264 308 308V406Z` | `#D9F36F` |
| Wax drop / keyhole | `<circle cx="256" cy="340" r="14"/>` | `#F27649` |

- Art bounds: x 58–454, y 22–484 (visual centre **256, 253**; the roundel centre is 256, 286).
- `logo-mark.svg` keeps the loose 512-square canvas. `favicon.svg` is the same mark tight-cropped
  to `viewBox="9 6 494 494"` with a slightly heavier rim (stroke 6, opacity 0.45) and drop (r 15)
  so the mark fills a 16 px tab icon.
- `logo-mark-light.svg` swaps roles for dark backgrounds: lime `#D9F36F` roundel + crest,
  deep-pine `#0C2B24` gate, pine rim at 0.24, same tangerine drop.

### Usage rules

- **Clear space:** at least one crest height (~64 units at 512, ≈ 12% of the mark) on every side.
  Never let type sit closer than half a crest height.
- **Minimum sizes:** `favicon.svg` ≥ 16 px · `logo-mark.svg` ≥ 24 px · `logo-mark-light.svg` ≥ 28 px.
  Below 32 px always use the tight-cropped favicon geometry.
- **Pairing:** mark left + wordmark “Waxwing” in Instrument Serif 400, gap ≈ 0.28 × mark height.
  The live header uses a 36 px mark with the 1.95 rem wordmark; the footer uses 43 px (light mark).
- **Backgrounds:** `logo-mark.svg` is for paper/cream and other light fields. `logo-mark-light.svg`
  is for deep pine `#0C2B24`, forest `#14473B` and darker. Never put the dark mark on forest.
- **Do not:** rotate, squash, outline, glow, gradient, crop the crest, colour the drop anything but
  tangerine, or add a padlock / key / text inside the seal. Do not use the seal as a background
  pattern at small sizes — the 6% footer watermark is the only large decorative use.
- **Single-colour reproduction:** use the silhouette (crest + roundel + gate knocked out) in ink or
  paper. If one accent is possible, keep the tangerine drop. Do not leave the gate a solid fill with
  no negative space — the arch is the idea.

### Inline SVG for React (header / footer)

`Header.tsx` and `Logo.tsx` already consume `/brand/logo-mark.svg` (36 px) and
`/brand/logo-mark-light.svg` (43 px; plus the 580 px, 6%-opacity footer watermark). **That is
the recommended default** — it keeps one source of truth and lets the browser cache the mark.
If you would rather inline the mark (no extra request, easy to animate or recolour), copy this
exact geometry:

```tsx
// Header — ink-on-paper, 36 × 36. Add className="logo__mark" to the <svg> in React.
<svg viewBox="0 0 512 512" width="36" height="36" aria-hidden="true" focusable="false">
  <g fill="#0C2B24">
    <path d="M168 152C158 100 190 50 258 22C238 60 238 92 256 128Z" />
    <path d="M138 176C132 140 148 110 182 88C176 114 184 134 204 150Z" />
  </g>
  <circle cx="256" cy="286" r="198" fill="#0C2B24" />
  <circle cx="256" cy="286" r="173" fill="none" stroke="#D9F36F" strokeWidth="5" opacity="0.42" />
  <path d="M204 406V308C204 264 224 230 256 204C288 230 308 264 308 308V406Z" fill="#D9F36F" />
  <circle cx="256" cy="340" r="14" fill="#F27649" />
</svg>
```

```tsx
// Footer on deep pine — the light mark, 43 × 43 (or 560 for the 6%-opacity watermark)
<svg viewBox="0 0 512 512" width="43" height="43" aria-hidden="true" focusable="false">
  <g fill="#D9F36F">
    <path d="M168 152C158 100 190 50 258 22C238 60 238 92 256 128Z" />
    <path d="M138 176C132 140 148 110 182 88C176 114 184 134 204 150Z" />
  </g>
  <circle cx="256" cy="286" r="198" fill="#D9F36F" />
  <circle cx="256" cy="286" r="173" fill="none" stroke="#0C2B24" strokeWidth="5" opacity="0.24" />
  <path d="M204 406V308C204 264 224 230 256 204C288 230 308 264 308 308V406Z" fill="#0C2B24" />
  <circle cx="256" cy="340" r="14" fill="#F27649" />
</svg>
```

```html
<!-- 16px favicon if you ever need it inline: tight crop, heavier rim/drop -->
<svg viewBox="9 6 494 494" width="16" height="16" aria-hidden="true" focusable="false">
  <g fill="#0C2B24">
    <path d="M168 152C158 100 190 50 258 22C238 60 238 92 256 128Z" />
    <path d="M138 176C132 140 148 110 182 88C176 114 184 134 204 150Z" />
    <circle cx="256" cy="286" r="198" />
  </g>
  <circle cx="256" cy="286" r="173" fill="none" stroke="#D9F36F" stroke-width="6" opacity="0.45" />
  <path d="M204 406V308C204 264 224 230 256 204C288 230 308 264 308 308V406Z" fill="#D9F36F" />
  <circle cx="256" cy="340" r="15" fill="#F27649" />
</svg>
```

---

## 2. Colour

Primary tokens are the brief's; the asset files use these exact values. `src/styles/index.css`
currently rounds two of them by one step (`--pine-deep: #0b2c24`, `--orange: #f2774d`) —
visually identical, but worth unifying in CSS if exact parity matters.

| Token | Hex | Role | Notes |
| --- | --- | --- | --- |
| **Paper** | `#F4F0E4` | page and card base, app-icon tile, OG copy field | warm cream; never pure white |
| **Ink** | `#14201C` | primary text, inverted chips, headline | 14.7 : 1 on paper |
| **Forest** | `#14473B` | italic display (“leaves.” / “再发送”), kicker & microtype, secondary text | 9.2 : 1 on paper |
| **Deep pine** | `#0C2B24` | seal roundel, OG panel, footer field | 13.3 : 1 on paper |
| **Lime** | `#D9F36F` | the gate, seal rim, highlight, light mark, CTA | 12.3 : 1 on pine — light, not a text colour on paper |
| **Tangerine** | `#F27649` | wax drop, full stop, kicker dot — accent only | 5.4 : 1 on pine; only 2.5 : 1 on paper → never small text on paper |

Supporting tones used in the OG artwork and UI tokens:
`#FBF8EF` paper-light (chip fill), `#EBE4D3` paper-deep, `#FBF7EC` cream on pine (top of the
footer gradient), `rgba(20,32,28,.14/.24)` hairlines on paper, `rgba(244,240,228,.6)` sage text
on pine, `#123E33 → #0A241F` pine panel gradient.

**Usage mix:** roughly 60–65 % paper, 28–32 % pine/forest, 3–5 % lime, under 2 % tangerine.
Lime means *light, gate, action*; tangerine means *wax, the dot, the full stop* — it should
appear once per composition as a signature, not as a second primary.

Contrast checks (WCAG 2.1 relative luminance): ink/paper 14.71 · forest/paper 9.24 ·
pine/paper 13.29 · lime/pine 12.26 · tangerine/pine 5.38 · tangerine/paper 2.47 ·
lime/ink 13.57. Use tangerine for decorative marks only; for text use ink or forest.
The lime highlighter (`linear-gradient(transparent 52%, #D9F36F 52% 94%, transparent 94%)`
behind ink text) is a display treatment, so it is out of scope for body copy.

---

## 3. Typography

| Role | Face | Treatment |
| --- | --- | --- |
| Display, headline, wordmark | **Instrument Serif** 400 (regular + italic), self-hosted via `@fontsource/instrument-serif` | tight, editorial; italic for the last word only; tracking −.012 em at display sizes. Headline: `Seal it / before it / *leaves.*` — final period is tangerine |
| UI, chips, microtype | **Manrope Variable** 200–800, self-hosted via `@fontsource-variable/manrope` | body 500; chips 600; uppercase microtype 700 with .16–.20 em tracking; never letterspace body text |
| Chinese display (OG + `--font-display` stack) | **Songti SC** 900, fallback `STSong`, `Noto Serif SC`, serif | 2-line stack `封好，` / `再发送。`; final `。` tangerine; the full-width comma supplies the silence |
| Chinese UI / subline / chips | **PingFang SC** 600, fallback `Noto Sans SC`, `Microsoft YaHei`, sans-serif | short kicker tracked .34 em; subline 27 px semibold; chips 13.5 px |

**OG sizes (English):** headline Instrument Serif 124 px / .855 line-height;
subline Manrope 500 23.5 px; wordmark 45 px; kicker 12 px · 700 · .20 em;
top meta 11 px · 700 · .18 em (second line 10 px · .16 em); chips 13 px · 600;
panel tech line 10.5 px · 700 · .17 em; URL 12.5 px · 600 · .06 em; circular stamp 9.5 px · 700 · 2.6 px tracking.
**OG sizes (Chinese):** headline Songti SC 900 152 px / 1.03; subline PingFang SC 600 27 px;
kicker 14 px · .34 em; top meta 12 px · .20 em; chips 13.5 px; everything else is shared.

Both Chinese faces were available on the macOS build machine and are **baked into the PNG
pixels only** — they are not redistributed. For consistent Chinese display across platforms on
the live site, self-host an OFL face such as Noto Serif SC / Noto Sans SC if pure system-font
fallback is not enough.

---

## 4. Asset inventory

| Path | Format | Size | Notes |
| --- | --- | --- | --- |
| `public/favicon.svg` | SVG | `viewBox 9 6 494 494` | tight-cropped mark, transparent; crisp at 16 px; primary modern favicon |
| `public/favicon.ico` | ICO | 16 / 32 / 48 px frames | multi-resolution, transparent, PNG-compressed frames; fallback for legacy browsers & bookmarks |
| `public/apple-touch-icon.png` | PNG | 180 × 180, RGB (opaque) | cream tile, mark at 80 %; iOS applies its own corner mask — do not pre-round |
| `public/icon-192.png` | PNG | 192 × 192, RGB (opaque) | cream tile, mark at 80 %; manifest icon (`any`) |
| `public/icon-512.png` | PNG | 512 × 512, RGB (opaque) | same; manifest icon + install prompt; mark stays inside the maskable safe circle |
| `public/og-image.png` | PNG | 1200 × 630, RGB | English social card |
| `public/og-image-zh.png` | PNG | 1200 × 630, RGB | Simplified-Chinese social card, same system |
| `public/brand/logo-mark.svg` | SVG | 512 box, transparent | master mark, light backgrounds |
| `public/brand/logo-mark-light.svg` | SVG | 512 box, transparent | master mark, dark backgrounds |
| `public/brand/brand-sheet.png` | PNG | 1600 × 1200 | one-page brand overview for humans (not linked from the site) |
| `public/brand/source/` | HTML + PNG + mjs | — | `og-image.html`, `og-image-zh.html`, `brand-sheet.html`, `grain.png` and `build-og.mjs`; **not linked from the app** — safe to exclude from deploy if you want a lean `public/` |

App icons: the mark is drawn at 80 % of the tile, centred on its optical centre (the art
bounds above), on solid paper `#F4F0E4`. The icon field is opaque everywhere; `favicon.svg`,
`favicon.ico` and the two logo masters are transparent around the mark.

---

## 5. OG social cards — art direction

One 1200 × 630 composition, two languages. The card is a small editorial cover: a cream
copy field (0–840 px) and a full-height deep-pine **postern-gate panel** (840–1200 px).

**Left field (cream).** 64 px side margins. 48 px mark + 45 px wordmark; top-right micro labels;
a 1 px ink hairline with a 38 × 3 px tangerine tick; tangerine-dot kicker; a three-line serif
headline with italic forest final word and tangerine full stop; the one-line subline with a
lime highlighter on the claim; four 37 px pill chips at the bottom (first chip inverted ink
with lime GitHub glyph, remaining outlined with 1.8 px line icons: no-ads, eye-off, cloud).

**Right panel (deep pine).** `#123E33 → #0A241F` gradient + grain; a double pointed-arch
hairline in lime (opacity .34 / .13) that quotes the gate in the mark; the 204 px light seal
centred at (1020, 267) with a soft drop shadow; circular stamp microtype
`SEALED IN YOUR BROWSER · WAXWING` (top arc) and `OPEN SOURCE · NO ACCOUNTS · NO UPLOADS`
(bottom arc); footer rule, `AGE v1 · ML-KEM-768 + X25519` in lime and `waxwing.pages.dev`.

**Texture.** Procedural paper grain (`grain.png`, 256 px RGBA warm noise, numpy seed 20261216),
`mix-blend-mode: normal`, opacity .45; radial warm highlight top-left of the paper; 0.16 lime
radial glow behind the seal. Every text string is live text in the HTML sources, not outlined;
rendered 1× with headless Google Chrome via Playwright at exactly 1200 × 630.

**Copy (English card).** Headline `Seal it before it leaves.` · subline
`Post-quantum hybrid encryption · 100% in your browser` · chips `Open source on GitHub`,
`No ads`, `No tracking`, `Cloudflare Pages` · kicker `PRIVATE BY DESIGN` · top meta
`BROWSER-ONLY FILE ENCRYPTION` / `OPEN SOURCE · MIT LICENSED` · panel `AGE v1 · ML-KEM-768 + X25519`,
`waxwing.pages.dev`.

**Copy (Chinese card).** Headline `封好，再发送。` · subline `混合后量子加密 · 完全在浏览器内完成` ·
chips `开源 · GitHub`, `无广告`, `无跟踪`, `Cloudflare Pages` · kicker `为私密而设计` ·
top meta `浏览器内文件加密` / `开源 · MIT 许可` · panel identical (Latin technical labels and
the circular stamp stay English as a brand signature). Brand name stays Latin: `Waxwing`.
The full-width `。` is coloured tangerine as the Chinese echo of the Latin full stop.

**Editing the cards.** Edit the copy/URL/type in
`public/brand/source/og-image.html` / `og-image-zh.html`, then run
`node public/brand/source/build-og.mjs` from the project root. It rewrites both OG PNGs and
`public/brand/brand-sheet.png` (requires the project's `@playwright/test` and Google Chrome;
override with `CHROME_BIN`). The two OG PNGs are byte-for-byte reproducible from those sources
on this machine. `brand-sheet.html` is the source of the one-page overview in
`public/brand/brand-sheet.png` (1600 × 1200).
`waxwing.pages.dev` is the placeholder domain — update it in both sources, then rebuild, if
the production URL changes.

**Small-preview check.** Both cards were downsampled to 600, 300, 280 and 200 px wide and
inspected: the headline and the lime seal stay legible at every size; chips and the URL are
present as micro-detail. Keep the headline ≥ 120 px and the seal ≥ 200 px if you resize.
`og-image.png` / `og-image-zh.png` are 1200 × 630, RGB, opaque PNGs, ~0.87–0.88 MB each.

**Voice & claims to avoid.** Say “100% in your browser” (scope), not “100% secure” or
“unbreakable”; no “military-grade”, “bank-level”, “NIST certified”. Keep “free”, “open source”,
“no ads”, “no tracking”, “no uploads”, “no accounts” factual. Prefer sentence case for
chips, uppercase only for eyebrow/meta labels.

---

## 6. Attribution & licences

- **Instrument Serif** — Copyright 2022 The Instrument Serif Project Authors
  (<https://github.com/Instrument/instrument-serif>), SIL Open Font License 1.1.
  Installed from `@fontsource/instrument-serif` v5.3.1; licence text at
  `node_modules/@fontsource/instrument-serif/LICENSE`.
- **Manrope** — Copyright 2019 The Manrope Project Authors
  (<https://github.com/googlefonts/manrope>), SIL Open Font License 1.1.
  Installed from `@fontsource-variable/manrope` v5.3.2; licence text at
  `node_modules/@fontsource-variable/manrope/LICENSE`.
- **Chinese faces in `og-image-zh.png`** — Songti SC (Black 900) and PingFang SC (Semibold 600),
  Apple system fonts on the macOS build machine. Used only to rasterise the PNG; not
  redistributed. For the web UI, the CSS stacks fall back to `STSong` / `Noto Serif SC` and
  `Noto Sans SC` / `Microsoft YaHei`; self-host Noto Serif SC (OFL) if cross-platform parity
  matters.
- **Mark, favicon, app icons and OG composition** — original artwork for Waxwing, no stock
  icons or third-party logos. Released with the project under its MIT licence (fonts remain
  under SIL OFL 1.1).
- **GitHub glyph** in the OG chips and header — the Invertocat path adapted from
  [Simple Icons](https://simpleicons.org/) (CC0 1.0); GitHub and the Invertocat are trademarks
  of GitHub, Inc., used nominatively to point at the Waxwing repository. The Cloudflare Pages
  chip uses a generic hand-drawn cloud, not the Cloudflare logo.
- **Grain** — generated procedurally with numpy (no third-party texture).
- **Tooling** — `@playwright/test` 1.66 driving installed Google Chrome for rasterisation;
  Python Pillow 12.3 for multi-size ICO assembly and QA checks.
