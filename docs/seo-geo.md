# Waxwing — SEO + GEO playbook and integration checklist

_Last updated: 2026-12-16 · Owner: SEO/GEO (task-3) · Status: reference playbook. Implementation is complete — see the root README and `docs/qa-report.md`._

> **Integration note (root, 2026-12-16):** the playbook below was the hand-off
> document. The implemented app now prerenders `/` and `/zh/`, injects
> per-locale meta and JSON-LD via `scripts/prerender.mjs`, ships `_redirects`
> for `/zh → /zh/` and `/en → /`, and syncs the FAQ/HowTo JSON-LD against
> `src/i18n/en.ts` / `zh.ts` with a unit test. The PWA/service-worker step was
> intentionally not implemented (the FAQ now says offline works after the page
> has loaded, not as an installed offline app). Some checklists below are
> historical pre-integration notes; the README and QA report are authoritative.

This is the practical strategy and hand-off checklist for making Waxwing discoverable in search engines **and** in AI answer engines (GEO — Generative Engine Optimization), without adding any tracking or third-party scripts.

Scope split:

- **Shipped by task-3 (this work):** `public/robots.txt`, `public/sitemap.xml`, `public/site.webmanifest`, `public/_headers`, `public/llms.txt`, `public/llms-full.txt`, `docs/seo-geo.md`.
- **Root / lead owns:** `<head>` metadata and JSON-LD in `index.html` (or the prerendered HTML), per-locale `<html lang>`, heading markup, prerendering/`/zh/` routing, PWA manifest wiring, `src/config.ts` URL values. **Do not edit source files from this doc's scope.**

Checked-in defaults unless noted: production origin `https://waxwing.pages.dev` (placeholder), repository `https://github.com/MingGH/postern`.

---

## 0. TL;DR — the six things that matter most

1. **Use the EN/ZH titles and descriptions in §3 verbatim** (within 60/155 chars), with self-canonical URLs `https://waxwing.pages.dev/` and `https://waxwing.pages.dev/zh/` and the same hreflang set as the sitemap.
2. **Emit per-locale `<head>` metadata and JSON-LD.** EN title/description/OG image (`/og-image.png`) on `/`; ZH title/description/OG image (`/og-image-zh.png`) on `/zh/`. Do not ship the default `<title>postern</title>`.
3. **Prerender the copy so it is in the initial HTML.** This is the single biggest SEO/GEO risk: Waxwing is a client-rendered Vite/React SPA. Google may render JS eventually, but Bing and most AI crawlers often do not. A static HTML snapshot of `/` and `/zh/` (real text, headings, FAQ, links) is what gets indexed and quoted. See §6.
4. **Make `/zh/` a real 200 page**: `<html lang="zh-CN">`, its own title/description/canonical, and the full Chinese content. Without `zh/index.html` or an explicit rewrite, the sitemap's second URL 404s. (I did not add `_redirects` — root owns routing.)
5. **Add the JSON-LD from §5** (single `@graph`: `Organization`, `WebSite`, `SoftwareApplication`, `WebPage`, `HowTo`, `FAQPage`) with visible, matching content. `script-src 'self'` in `_headers` already permits inline JSON-LD data blocks; no `'unsafe-inline'` script allowance is needed (verified in Chrome — see §8).
6. **Keep claims precise.** The tagline works; avoid “unbreakable”, “quantum-proof”, “NIST-certified”, “anonymous”, “free forever”, “no trace”. §10 lists replacements, including two *current UI strings* worth softening (`No trace` / `不留痕`, `Free forever` / `永久免费`).

---

## 1. Files shipped and how they are consumed

| File | Purpose | Notes for root |
| --- | --- | --- |
| `public/robots.txt` | Allows all search + AI crawlers, points at the sitemap | `User-agent: *` + explicit Google/Bing/OpenAI/Anthropic/Perplexity/etc. groups, all `Allow: /`. No disallow rules. |
| `public/sitemap.xml` | `/` and `/zh/` with `xhtml:link` alternates (`en`, `zh-CN`, `x-default`), `lastmod` 2026-12-16 | Placeholder domain is hard-coded: regenerate if the domain changes. |
| `public/site.webmanifest` | PWA manifest: name/short_name Waxwing, `start_url: /`, `display: standalone`, colors `#F4F0E4` / `#14473B`, `lang: en`, `/icon-192.png`, `/icon-512.png` | Link it: `<link rel="manifest" href="/site.webmanifest">`. See §8 for `vite-plugin-pwa`. |
| `public/_headers` | Cloudflare Pages security headers, CSP, cache policy, preview noindex | Applies on Pages deploys only (`vite dev` ignores it). Validate on a preview deploy. |
| `public/llms.txt` | Concise llms.txt: H1, blockquote, key facts, page links, FAQ, sources | Served at `/llms.txt`. |
| `public/llms-full.txt` | Longer quotable reference (~1,000 words), last updated 2026-12-16 | Served at `/llms-full.txt`. |
| `docs/seo-geo.md` | This playbook + concrete metadata/JSON-LD | Not deployed (it lives in `docs/`). |

Vite copies everything in `public/` to the root of `dist/`, so the URLs are `/robots.txt`, `/sitemap.xml`, `/site.webmanifest`, `/llms.txt`, `/llms-full.txt`. The `_headers` file is consumed by Cloudflare Pages and is **not** served as an asset.

### Domain change checklist

If the production origin changes from `https://waxwing.pages.dev` (or the repo changes from `https://github.com/MingGH/postern`), update it in **all** of these places:

- [ ] `public/sitemap.xml` — every `<loc>` and `xhtml:link/@href`
- [ ] `public/robots.txt` — `Sitemap:` line
- [ ] `public/llms.txt` and `public/llms-full.txt` — all absolute URLs
- [ ] `index.html` / prerendered HTML — canonical, hreflang, OG/Twitter URLs and image URLs, all JSON-LD `@id`/`url` values
- [ ] `src/config.ts` `SITE.siteUrl` / `VITE_SITE_URL` (already env-driven; the public text files are static and are not generated from it)
- [ ] GitHub repository description/homepage field (if repo changes)

Keep URLs canonical: root = `https://waxwing.pages.dev/` (trailing slash), Chinese = `https://waxwing.pages.dev/zh/`. Make `/zh` redirect (301/308) to `/zh/` and use the slash form in canonical/hreflang. Never mix `www`/non-`www` or `http`/`https` in canonicals.

---

## 2. Audience, search intent and keyword map

Two intents dominate:

- **Transactional / tool-seeking:** “encrypt a file in my browser”, “post-quantum file encryption”, “age encryption online”, “encrypt file without upload”.
- **Evaluative / trust-seeking:** “is Waxwing safe”, “is age post-quantum”, “free open source file encryption no tracking”, “how to open a .age file”, “age CLI vs Waxwing”.

### English

| Priority | Keyword / phrase | Where it belongs |
| --- | --- | --- |
| Primary | **post-quantum file encryption** | `<title>` (front-loaded), hero lede, H2 cryptography, JSON-LD description, llms files |
| Primary | **browser file encryption / encrypt files in your browser** | Title/description, hero, How it works, FAQ, llms files |
| Secondary | **browser-only / client-side file encryption** | Hero lede, trust section, llms-full |
| Secondary | **age v1 / age encryption online / .age file** | Cryptography section, FAQ “Can the age CLI decrypt…”, llms-full compatibility section |
| Secondary | **ML-KEM-768 + X25519 / X-Wing hybrid key exchange** | Cryptography H2/H3, feature list, JSON-LD `featureList`, llms-full |
| Secondary | **free open source file encryption (MIT)** | Hero stat, trust section, title alternates, llms |
| Secondary | **file encryption no upload, no account, no tracking** | Title/description, hero, trust, FAQ |
| Long tail | **encrypt large files in browser / streaming encryption** | “Large file — keep this tab open” note, How it works, llms-full |
| Long tail | **passphrase vs public key encryption / scrypt file encryption / ChaCha20-Poly1305** | Cryptography cards, FAQ “Passphrase or hybrid key — which should I choose?” |
| Long tail | **age1pq1 public key / AGE-SECRET-KEY-PQ-1** | Key handling UI copy, FAQ, llms-full |
| Question | **does age encrypt filenames / what does Waxwing not protect** | FAQ “What does Waxwing not protect?”, caveats in llms-full |
| Question | **how to open a .age file / age CLI decrypt** | Decrypt flow copy, FAQ, (future) guide |

### 简体中文

| Priority | Keyword / phrase | Where it belongs |
| --- | --- | --- |
| Primary | **后量子文件加密 / 浏览器端后量子文件加密** | `<title>`, hero, 密码学 section, JSON-LD, llms |
| Primary | **浏览器文件加密 / 浏览器本地加密 / 文件不上传** | Title, description, hero, 工作原理, FAQ |
| Secondary | **混合后量子加密 / 抗量子文件加密（谨慎措辞）** | Hero, 密码学 section; prefer “混合后量子公钥（ML-KEM-768 + X25519）” over absolute “抗量子” |
| Secondary | **age 加密 / age v1 / .age 文件 / age CLI 解密** | 密码学 cards、FAQ、llms-full 兼容性段落 |
| Secondary | **免费开源文件加密 / 开源加密工具 无广告 无跟踪** | 信任 section、description、llms |
| Secondary | **口令加密 / scrypt / 无需上传 无需注册** | 工具 copy、FAQ、llms-full |
| Long tail | **大文件 加密 浏览器 流式 / 本地加密 保持标签页** | 大文件提示、How it works、llms-full |
| Long tail | **age1pq1 公钥 / AGE-SECRET-KEY-PQ-1 身份密钥** | 密钥 UI、FAQ、llms-full |
| Question | **age 文件怎么打开 / 身份密钥丢了怎么办 / 文件名会被加密吗** | FAQ、llms-full |

Rules of thumb:

- Use **“encrypt”** as the search verb and **“seal”** as the brand verb. Headings/title/description/FAQ should contain “encrypt/encryption/加密” (and “file encryption/文件加密”); “seal” alone does not match search demand.
- Put the primary phrase in the first 100 words, in at least one H2, and in the title; don’t repeat exact-match strings unnaturally.
- Keep **“post-quantum hybrid”** attached to recipient mode; never describe passphrase mode as post-quantum hybrid (see §10).
- Don’t chase unrelated terms (VPN, password manager, messaging, “military-grade encryption”). They attract the wrong intent and invite overstated claims.

---

## 3. Titles, meta descriptions and social copy (EN + ZH)

Character counts are code-point counts (`[...s].length`) and were verified. Limits: **title ≤ 60**, **description ≤ 155**.

### Recommended primary set

| Field | Language | Copy | Chars |
| --- | --- | --- | --- |
| `<title>` | EN | `Waxwing — Post-Quantum File Encryption in Your Browser` | 54 |
| meta description | EN | `Free, open-source file encryption in your browser. Seal files with post-quantum hybrid keys or a passphrase — no uploads, accounts, ads, or tracking.` | 149 |
| `<title>` | ZH | `Waxwing — 浏览器端后量子文件加密，文件不上传` | 27 |
| meta description | ZH | `封好，再发送。免费开源的浏览器端文件加密：支持混合后量子公钥与口令，文件不上传、无需账号、无广告、无跟踪。` | 53 |

Why this set: the EN title leads with the brand and the exact primary keyword; the description leads with the category + “Free, open-source”, then the two modes, then the four differentiators. The ZH title puts the primary keyword and the benefit (“文件不上传”) in the first SERP line; the ZH description opens with the tagline and keeps the same facts.

### Approved alternates (all within limits)

| Language | Alternate `<title>` | Chars | Alternate meta description | Chars |
| --- | --- | --- | --- | --- |
| EN | `Waxwing — Free Post-Quantum File Encryption, No Upload` | 54 | `Seal it before it leaves. Free, open-source in-browser file encryption: post-quantum hybrid keys or a passphrase. No uploads, accounts, ads, or tracking.` | 153 |
| EN | `Waxwing — Browser-Only Post-Quantum File Encryption` | 51 | `Seal it before it leaves. Free and open-source. Post-quantum hybrid keys or a passphrase, right in your browser. No uploads, accounts, ads, or tracking.` | 152 |
| ZH | `Waxwing 后量子文件加密｜浏览器本地加密，文件不上传` | 29 | `封好，再发送。免费、开源的浏览器端文件加密：混合后量子公钥或口令，完全在本地完成；无需账号，无广告，无跟踪。` | 54 |
| ZH | `Waxwing — 浏览器端后量子文件加密，免费开源` | 26 | `封好，再发送。免费开源的浏览器本地文件加密：混合后量子公钥或口令，文件不上传，无需账号，无广告，无跟踪。` | 52 |

Use **one** set consistently (HTTP `<title>`, `og:title`, `twitter:title`, JSON-LD `WebPage.name`). Do not use the 61+ char variants — they truncate.

### Open Graph / Twitter

Use the recommendations above for `og:title`/`og:description`; social descriptions can be identical to the meta description (simplest and consistent).

| Tag | EN page (`/`) | ZH page (`/zh/`) |
| --- | --- | --- |
| `og:type` | `website` | `website` |
| `og:site_name` | `Waxwing` | `Waxwing` |
| `og:url` | `https://waxwing.pages.dev/` | `https://waxwing.pages.dev/zh/` |
| `og:image` | `https://waxwing.pages.dev/og-image.png` | `https://waxwing.pages.dev/og-image-zh.png` |
| `og:image:width` / `height` | `1200` / `630` | `1200` / `630` |
| `og:image:alt` | `Waxwing — Seal it before it leaves. Post-quantum hybrid file encryption in your browser.` | `Waxwing — 封好，再发送。浏览器端混合后量子文件加密。` |
| `og:locale` | `en_US` | `zh_CN` |
| `og:locale:alternate` | `zh_CN` | `en_US` |
| `twitter:card` | `summary_large_image` | `summary_large_image` |
| `twitter:image` | `/og-image.png` (absolute URL) | `/og-image-zh.png` (absolute URL) |
| `twitter:image:alt` | same as `og:image:alt` | same as `og:image:alt` |

OG images must be **absolute** URLs (social crawlers do not resolve relative paths). Use the 1200×630 assets from the brand task. `og:image:alt` is good accessibility practice and some crawlers use it.

### Ready-to-paste `<head>` (EN page; swap strings for `/zh/`)

```html
<title>Waxwing — Post-Quantum File Encryption in Your Browser</title>
<meta name="description" content="Free, open-source file encryption in your browser. Seal files with post-quantum hybrid keys or a passphrase — no uploads, accounts, ads, or tracking." />
<meta name="robots" content="index, follow, max-image-preview:large" />
<link rel="canonical" href="https://waxwing.pages.dev/" />
<link rel="alternate" hreflang="en" href="https://waxwing.pages.dev/" />
<link rel="alternate" hreflang="zh-CN" href="https://waxwing.pages.dev/zh/" />
<link rel="alternate" hreflang="x-default" href="https://waxwing.pages.dev/" />
<meta name="theme-color" content="#14473B" />
<link rel="manifest" href="/site.webmanifest" />
<link rel="icon" type="image/svg+xml" href="/favicon.svg" />
<link rel="icon" type="image/x-icon" href="/favicon.ico" />
<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
<link rel="alternate" type="text/plain" title="LLMs.txt" href="/llms.txt" />
<link rel="alternate" type="text/plain" title="Full guide for AI assistants" href="/llms-full.txt" />

<meta property="og:type" content="website" />
<meta property="og:site_name" content="Waxwing" />
<meta property="og:title" content="Waxwing — Post-Quantum File Encryption in Your Browser" />
<meta property="og:description" content="Free, open-source file encryption in your browser. Seal files with post-quantum hybrid keys or a passphrase — no uploads, accounts, ads, or tracking." />
<meta property="og:url" content="https://waxwing.pages.dev/" />
<meta property="og:image" content="https://waxwing.pages.dev/og-image.png" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta property="og:image:alt" content="Waxwing — Seal it before it leaves. Post-quantum hybrid file encryption in your browser." />
<meta property="og:locale" content="en_US" />
<meta property="og:locale:alternate" content="zh_CN" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="Waxwing — Post-Quantum File Encryption in Your Browser" />
<meta name="twitter:description" content="Free, open-source file encryption in your browser. Seal files with post-quantum hybrid keys or a passphrase — no uploads, accounts, ads, or tracking." />
<meta name="twitter:image" content="https://waxwing.pages.dev/og-image.png" />
<meta name="twitter:image:alt" content="Waxwing — Seal it before it leaves. Post-quantum hybrid file encryption in your browser." />
```

For `/zh/`: `<html lang="zh-CN">`, ZH title/description, `canonical` and `og:url` = `https://waxwing.pages.dev/zh/`, `og:image`/`twitter:image` = `https://waxwing.pages.dev/og-image-zh.png`, `og:locale` = `zh_CN`, `og:locale:alternate` = `en_US`, ZH `og:image:alt`, same three hreflang links.

`<meta name="robots" content="index, follow, max-image-preview:large">` is optional (defaults allow indexing); it is a positive signal for larger image previews. Do **not** add `noindex` to production, and do not add `nofollow`.

> If you inject head tags client-side (React effect) instead of prerendering: titles/descriptions will be fine for Google in many cases, but social crawlers (Facebook, X, Slack, WeChat) and most AI crawlers do **not** execute JS. Prefer static per-locale HTML heads.

---

## 4. Headings, on-page copy and internal linking

### Heading structure (EN) — map to the current `src/i18n/en.ts` copy

- **H1 (one per page):** `Seal it before it leaves.` (keep the brand line; it is memorable and the title tag already carries the keyword).
  - Ensure the hero lede immediately below includes the primary keyword: e.g. *“Post-quantum file encryption, right in your browser — seal any file with ML-KEM-768 + X25519 or a passphrase. No uploads. No accounts. No tracking.”*
  - Replace “No trace.” with “No tracking.” (see §10); it is both more accurate and matches user search language.
- **H2:** `How it works` — currently the eyebrow; render eyebrow + title so the heading text contains both: e.g. `<h2 id="how-it-works"><span class="eyebrow">How it works</span> Three quiet steps. Zero uploads.</h2>`
- **H3s:** the three step titles (`Drop the file`, `Choose your lock`, `Save the sealed copy`) — matching the visible HowTo schema.
- **H2:** `The cryptography` + `Two locks. One sealed file.` → subsections/cards as **H3**: `ML-KEM-768 + X25519`, `ChaCha20-Poly1305`, `age v1`, `Passphrase mode: scrypt + AEAD`.
- **H2:** `No recovery desk` + `We can't recover what we never see.`
- **H2:** `Built in the open` + `No ads. No analytics. No funny business.`
- **H2:** `FAQ` + `The fine print, minus the fog.` → each question as **H3** (`Does my file get uploaded to a server?`, …). The current `FAQ.tsx` uses `<details><summary>` with the question in a `<span>`; wrapping that span in `<h3>` (or leaving it — the questions are still text in the DOM) is a small enhancement, not a blocker. Answers are already in the DOM even when closed — good for crawlers.
- **H2 (optional, high GEO value):** a short `What is Waxwing?` / definition block near the top (plain sentence + “At a glance” facts list below) before the tool. Avoid JS-only mounting of FAQ answers: the current `<details>` implementation already keeps them in the initial HTML; if the component is later switched to a Radix accordion, use `forceMount` or CSS collapse so answers remain in the HTML. This matters for FAQPage eligibility and for AI crawlers.
- **Eyebrow + H2:** the current section components render the eyebrow (`How it works`, `The cryptography`, …) as a separate `<p>` before the creative `<h2>` title. The eyebrow text is still in the DOM and is indexed, but folding it into the heading (e.g. `<h2><span class="eyebrow">How it works</span> Three quiet steps. Zero uploads.</h2>`) makes the keyword part of the heading outline. Optional design trade-off; don't break the layout for it.
- Keep the existing section ids stable: `#how-it-works`, `#cryptography`, `#key-safety`, `#open-source`, `#faq` (as currently rendered by `HowItWorks.tsx`, `SecuritySection.tsx`, `KeySafety.tsx`, `TrustSection.tsx`, `FAQ.tsx`). Earlier notes called the last two `#safety`/`#trust`; don't rename them without updating nav/footer anchors. Current nav labels already map to “How it works / Cryptography / FAQ / Source / Privacy”.

### Heading structure (ZH) — align with `src/i18n/zh.ts`

- **H1:** `封好，再发送。`
- Hero lede: include `浏览器端文件加密`、`后量子混合加密`、`文件不上传` naturally (current zh lede already does; replace “不留痕” with “无跟踪” per §10).
- **H2:** `工作原理` + `三步，安安静静。零上传。`
- **H2:** `密码学` + `两把锁。一份封存文件。`
- **H2:** `没有“找回”这回事` + `我们从未见过的东西，也无从帮你找回。`
- **H2:** `公开构建` + `没有广告。没有统计。没有猫腻。`
- **H2:** `常见问题` + `把细则讲清，把迷雾拨开。` → questions as **H3**.
- Add the same section ids. Keep `lang="zh-CN"` on `<html>` and `lang="zh-CN"` on Chinese-only labels when embedded in EN pages.

### Copy additions that earn snippets and AI citations (small, honest)

1. **Definition sentence in the first 100 words** (also used in JSON-LD/llms): *“Waxwing is a free, open-source, browser-only file encryption tool that seals files in the age v1 format using a passphrase or a post-quantum hybrid public key (ML-KEM-768 + X25519).”* / ZH: *“Waxwing 是一款免费、开源的浏览器端文件加密工具，支持使用口令或后量子混合公钥（ML-KEM-768 + X25519）以 age v1 格式封存文件。”*
2. **“At a glance” facts strip** (5–7 `<dt>/<dd>` or a simple table): Price: Free · License: MIT · Format: age v1 (`.age`) · Modes: passphrase or hybrid key · Uploads: none · Accounts: none · Analytics: none · Works offline after load / PWA. Highly quotable.
3. **Limitations section** (already in FAQ): filenames/metadata not encrypted; no recovery; not an anonymity tool; endpoint security matters. AI answer engines reward candid caveats and cite them.
4. **Sources / “Built on”** links: age v1 spec, age-encryption, FIPS 203, RFC 7914 (scrypt), RFC 8439 (ChaCha20-Poly1305), age CLI release. The footer already says “Built on the open age format” — link it to `https://age-encryption.org/`.
5. **Alt text:** OG image alt as in §3; decorative seal marks `alt=""` / `aria-hidden="true"`.

### Internal links

- Header/footer anchor links with descriptive text: “How it works”, “Cryptography”, “FAQ”, “Source on GitHub” (external, `rel="noopener noreferrer"`, `target="_blank"`), “Privacy”.
- Language switch must be a real crawlable `<a href="/zh/" hreflang="zh-CN" lang="zh-CN">中文</a>` on EN, and `<a href="/" hreflang="en" lang="en">English</a>` on ZH. Do not use a JS-only button for the switch; do not auto-redirect by browser language or IP.
- From the FAQ, link “age CLI” to `https://github.com/FiloSottile/age` / release notes, and “ML-KEM-768 (NIST FIPS 203)” to the FIPS page, only if external links fit the design.
- Footer: link `llms.txt` (e.g. “For AI assistants”) and the GitHub repo. Do not link to routes that don’t exist; if you add anchors, make sure the ids are on the page.

---

## 5. Structured data (JSON-LD)

### Strategy

- One `<script type="application/ld+json">` per page holding a `@graph` of: `Organization`, `WebSite`, `SoftwareApplication`, `WebPage`, `HowTo`, `FAQPage`.
- Use the **same `@id`s across locales** (`#organization`, `#website`, `#software`) so both language versions describe one entity; localize `WebPage`, `HowTo`, `FAQPage` and the `SoftwareApplication.description`.
- Include only claims backed by visible page copy: all FAQ items below mirror the current `en.ts`/`zh.ts` FAQ; the HowTo steps mirror the visible “How it works” steps. If you change the visible FAQ or steps, update the JSON-LD at the same time. If the page does not show a visible 3-step how-to, **omit the `HowTo` node** (or keep it out of the graph) rather than marking up unseen content.
- **No fake ratings.** Do not add `aggregateRating`, `review`, or `reviewCount` unless genuine first-party reviews exist. Do not add a fake `SearchAction` (no site search). `offers` with `price: "0"` is accurate and fine.
- Rich-result reality check: `SoftwareApplication` can surface app information in Google/Bing when the markup is valid; **FAQ rich results are now limited** mostly to authoritative government/health sites and **HowTo rich results have been reduced**; treat these nodes as entity/knowledge-graph and AI-grounding signals, not guaranteed visual snippets. No spammy markup, no duplicate FAQPage blocks on one page.
- Dates: `"datePublished": "2026-12-16"`, `"dateModified": "2026-12-16"` are placeholders tied to launch/content review; update `dateModified` when visible facts change. `lastmod` in the sitemap and “Last updated” in llms-full should move together.
- Update FAQ schema if copy changes during the final i18n pass.

### EN JSON-LD (for `https://waxwing.pages.dev/`)

```json
{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": "https://waxwing.pages.dev/#organization",
      "name": "Waxwing",
      "url": "https://waxwing.pages.dev/",
      "description": "Waxwing is an independent, open-source project building a free, browser-only file encryption tool.",
      "logo": {
        "@type": "ImageObject",
        "url": "https://waxwing.pages.dev/icon-512.png",
        "width": 512,
        "height": 512
      },
      "sameAs": ["https://github.com/MingGH/postern"]
    },
    {
      "@type": "WebSite",
      "@id": "https://waxwing.pages.dev/#website",
      "url": "https://waxwing.pages.dev/",
      "name": "Waxwing",
      "description": "Free, open-source, browser-only file encryption with post-quantum hybrid keys or a passphrase.",
      "inLanguage": ["en", "zh-CN"],
      "publisher": { "@id": "https://waxwing.pages.dev/#organization" }
    },
    {
      "@type": "SoftwareApplication",
      "@id": "https://waxwing.pages.dev/#software",
      "name": "Waxwing",
      "url": "https://waxwing.pages.dev/",
      "description": "Waxwing is a free, open-source, browser-only file encryption tool. Seal files with age v1 encryption using a passphrase or a post-quantum hybrid key (ML-KEM-768 + X25519); files are encrypted on your device and never uploaded.",
      "applicationCategory": "SecurityApplication",
      "applicationSubCategory": "File Encryption",
      "operatingSystem": "Any modern browser on Windows, macOS, Linux, Android, or iOS",
      "browserRequirements": "Requires JavaScript and support for Web Workers, Web Crypto and Web Streams.",
      "isAccessibleForFree": true,
      "license": "https://opensource.org/license/mit",
      "image": "https://waxwing.pages.dev/og-image.png",
      "screenshot": "https://waxwing.pages.dev/og-image.png",
      "featureList": [
        "Browser-only file encryption; files are never uploaded",
        "Hybrid post-quantum recipient mode: ML-KEM-768 + X25519 (X-Wing) key exchange with ChaCha20-Poly1305 authenticated encryption",
        "Passphrase mode: scrypt key derivation (work factor 2^17, 128 MiB) with ChaCha20-Poly1305 authenticated encryption",
        "Streaming encryption and decryption for large files",
        "Standard age v1 (.age) output; hybrid files need an age implementation that supports the mlkem768x25519 recipient type",
        "No accounts, no ads, no analytics or telemetry",
        "Open source under the MIT License"
      ],
      "offers": {
        "@type": "Offer",
        "price": "0",
        "priceCurrency": "USD"
      },
      "author": { "@id": "https://waxwing.pages.dev/#organization" },
      "publisher": { "@id": "https://waxwing.pages.dev/#organization" },
      "sameAs": ["https://github.com/MingGH/postern"],
      "datePublished": "2026-12-16",
      "dateModified": "2026-12-16"
    },
    {
      "@type": "WebPage",
      "@id": "https://waxwing.pages.dev/#webpage",
      "url": "https://waxwing.pages.dev/",
      "name": "Waxwing — Post-Quantum File Encryption in Your Browser",
      "description": "Free, open-source file encryption in your browser. Seal files with post-quantum hybrid keys or a passphrase — no uploads, accounts, ads, or tracking.",
      "inLanguage": "en",
      "isPartOf": { "@id": "https://waxwing.pages.dev/#website" },
      "about": { "@id": "https://waxwing.pages.dev/#software" },
      "datePublished": "2026-12-16",
      "dateModified": "2026-12-16",
      "primaryImageOfPage": {
        "@type": "ImageObject",
        "url": "https://waxwing.pages.dev/og-image.png",
        "width": 1200,
        "height": 630
      }
    },
    {
      "@type": "HowTo",
      "@id": "https://waxwing.pages.dev/#howto",
      "name": "How to encrypt a file in your browser with Waxwing",
      "description": "Seal a file locally with a passphrase or a post-quantum hybrid public key and download a .age file. No upload or account is required.",
      "inLanguage": "en",
      "step": [
        {
          "@type": "HowToStep",
          "position": 1,
          "name": "Drop the file",
          "text": "Open Waxwing and drop the file you want to seal onto the page, or browse your device to choose it. Your file is read by this tab and nowhere else."
        },
        {
          "@type": "HowToStep",
          "position": 2,
          "name": "Choose your lock",
          "text": "Pick Passphrase and enter a strong passphrase, or pick Hybrid key and paste a post-quantum hybrid public key that starts with age1pq1."
        },
        {
          "@type": "HowToStep",
          "position": 3,
          "name": "Save the sealed copy",
          "text": "Select Encrypt & download. Your browser seals the file locally and saves a .age file. Then keep your passphrase or identity key somewhere safe."
        }
      ]
    },
    {
      "@type": "FAQPage",
      "@id": "https://waxwing.pages.dev/#faq",
      "inLanguage": "en",
      "mainEntity": [
        {
          "@type": "Question",
          "name": "Does my file get uploaded to a server?",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "No. Waxwing is a static webpage. Encryption runs in a Web Worker inside your browser and the result is produced as a local download. There is no backend endpoint, no account system and no telemetry."
          }
        },
        {
          "@type": "Question",
          "name": "What encryption does Waxwing use?",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "Waxwing writes standard age v1 files. Hybrid public-key mode encapsulates a fresh content key with X-Wing — ML-KEM-768 (NIST FIPS 203) combined with X25519 — then encrypts the file with ChaCha20-Poly1305. Passphrase mode derives its key with scrypt at work factor 2^17 and uses the same authenticated encryption."
          }
        },
        {
          "@type": "Question",
          "name": "Passphrase or hybrid key — which should I choose?",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "For a quick encrypted copy for yourself, a strong random passphrase is the simplest choice; symmetric encryption does not need a quantum-vulnerable key exchange. Use hybrid mode when you want to share a public key, keep a reusable identity, or hedge against future quantum computers with a classical plus post-quantum KEM."
          }
        },
        {
          "@type": "Question",
          "name": "How should I store my identity key or passphrase?",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "Download the identity key file, keep at least one backup somewhere offline — a password manager or encrypted drive — and never put it in the same place as the encrypted files. Waxwing never stores a copy. If you lose your identity key or passphrase, the file cannot be recovered by anyone."
          }
        },
        {
          "@type": "Question",
          "name": "Can the age CLI decrypt Waxwing files?",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "Yes. Waxwing emits standard age v1 files. Use a current age CLI that supports post-quantum hybrid recipients (age 1.3 or newer; 1.4+ recommended) with the matching identity key. Files sealed with a passphrase work with age’s passphrase decryption as well."
          }
        },
        {
          "@type": "Question",
          "name": "What does Waxwing not protect?",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "Waxwing encrypts file contents. It does not hide filenames, file sizes, timestamps, or the fact that you visited this site. It also cannot protect you from a compromised browser, extension or operating system, or from losing your own key. Use a trustworthy device and store keys offline."
          }
        },
        {
          "@type": "Question",
          "name": "Is it really free, open source and tracker-free?",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "Yes. The source is on GitHub under the MIT License. There are no Google Ads, no Umami or other analytics, no accounts and no cookies. The site is a static build hosted on Cloudflare Pages."
          }
        },
        {
          "@type": "Question",
          "name": "Can I use Waxwing offline?",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "After the page has loaded (or been installed as a PWA), all sealing and opening happens locally and the network is not needed. The page itself still has to be loaded from somewhere first — a static host such as Cloudflare Pages or your own copy."
          }
        }
      ]
    }
  ]
}
```

### ZH JSON-LD (for `https://waxwing.pages.dev/zh/`)

Same `@graph` shape and the same `Organization` / `WebSite` nodes (same `@id`s). The localized nodes:

```json
{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": "https://waxwing.pages.dev/#organization",
      "name": "Waxwing",
      "url": "https://waxwing.pages.dev/",
      "description": "Waxwing is an independent, open-source project building a free, browser-only file encryption tool.",
      "logo": {
        "@type": "ImageObject",
        "url": "https://waxwing.pages.dev/icon-512.png",
        "width": 512,
        "height": 512
      },
      "sameAs": ["https://github.com/MingGH/postern"]
    },
    {
      "@type": "WebSite",
      "@id": "https://waxwing.pages.dev/#website",
      "url": "https://waxwing.pages.dev/",
      "name": "Waxwing",
      "description": "Free, open-source, browser-only file encryption with post-quantum hybrid keys or a passphrase.",
      "inLanguage": ["en", "zh-CN"],
      "publisher": { "@id": "https://waxwing.pages.dev/#organization" }
    },
    {
      "@type": "SoftwareApplication",
      "@id": "https://waxwing.pages.dev/#software",
      "name": "Waxwing",
      "url": "https://waxwing.pages.dev/zh/",
      "description": "Waxwing 是一款免费、开源的浏览器端文件加密工具。支持使用口令或后量子混合公钥（ML-KEM-768 + X25519）以 age v1 格式封存文件；文件在你的设备上加密，不会被上传。",
      "applicationCategory": "SecurityApplication",
      "applicationSubCategory": "File Encryption",
      "operatingSystem": "Any modern browser on Windows, macOS, Linux, Android, or iOS",
      "browserRequirements": "Requires JavaScript and support for Web Workers, Web Crypto and Web Streams.",
      "isAccessibleForFree": true,
      "license": "https://opensource.org/license/mit",
      "image": "https://waxwing.pages.dev/og-image-zh.png",
      "screenshot": "https://waxwing.pages.dev/og-image-zh.png",
      "featureList": [
        "浏览器本地文件加密，文件不会被上传",
        "后量子混合公钥模式：ML-KEM-768 + X25519（X-Wing）混合 KEM，配合 ChaCha20-Poly1305 认证加密",
        "口令模式：scrypt 密钥派生（工作因子 2^17，128 MiB），配合 ChaCha20-Poly1305 认证加密",
        "支持大文件流式加密与解密",
        "输出标准 age v1（.age）文件；混合加密文件需支持 mlkem768x25519 收件人类型的 age 实现",
        "无账号、无广告、无统计分析或遥测",
        "MIT 许可证开源"
      ],
      "offers": {
        "@type": "Offer",
        "price": "0",
        "priceCurrency": "USD"
      },
      "author": { "@id": "https://waxwing.pages.dev/#organization" },
      "publisher": { "@id": "https://waxwing.pages.dev/#organization" },
      "sameAs": ["https://github.com/MingGH/postern"],
      "datePublished": "2026-12-16",
      "dateModified": "2026-12-16"
    },
    {
      "@type": "WebPage",
      "@id": "https://waxwing.pages.dev/zh/#webpage",
      "url": "https://waxwing.pages.dev/zh/",
      "name": "Waxwing — 浏览器端后量子文件加密，文件不上传",
      "description": "封好，再发送。免费开源的浏览器端文件加密：支持混合后量子公钥与口令，文件不上传、无需账号、无广告、无跟踪。",
      "inLanguage": "zh-CN",
      "isPartOf": { "@id": "https://waxwing.pages.dev/#website" },
      "about": { "@id": "https://waxwing.pages.dev/#software" },
      "datePublished": "2026-12-16",
      "dateModified": "2026-12-16",
      "primaryImageOfPage": {
        "@type": "ImageObject",
        "url": "https://waxwing.pages.dev/og-image-zh.png",
        "width": 1200,
        "height": 630
      }
    },
    {
      "@type": "HowTo",
      "@id": "https://waxwing.pages.dev/zh/#howto",
      "name": "如何在浏览器中用 Waxwing 加密文件",
      "description": "使用口令或后量子混合公钥在本地封存文件并下载 .age 文件，无需上传或注册。",
      "inLanguage": "zh-CN",
      "step": [
        {
          "@type": "HowToStep",
          "position": 1,
          "name": "拖入文件",
          "text": "打开 Waxwing，把要封存的文件拖到页面上，或从设备中选择文件。文件只由当前标签页在本地读取。"
        },
        {
          "@type": "HowToStep",
          "position": 2,
          "name": "选一把锁",
          "text": "选择“口令”并输入强口令，或选择“混合密钥”并粘贴以 age1pq1 开头的后量子公钥。"
        },
        {
          "@type": "HowToStep",
          "position": 3,
          "name": "保存封存副本",
          "text": "点击“加密并下载”，浏览器会在本地封存文件并保存 .age 文件。随后把口令或身份密钥妥善保存。"
        }
      ]
    },
    {
      "@type": "FAQPage",
      "@id": "https://waxwing.pages.dev/zh/#faq",
      "inLanguage": "zh-CN",
      "mainEntity": [
        {
          "@type": "Question",
          "name": "我的文件会被上传到服务器吗？",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "不会。Waxwing 是一个静态网页。加密在你的浏览器内由 Web Worker 完成，结果直接在本地生成并下载。这里没有后端接口，没有账号系统，也没有遥测。"
          }
        },
        {
          "@type": "Question",
          "name": "Waxwing 用的是什么加密？",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "Waxwing 写出的是标准的 age v1 文件。混合公钥模式会用 X-Wing——由 ML-KEM-768（NIST FIPS 203）与 X25519 组合而成——封装一把全新的内容密钥，再用 ChaCha20-Poly1305 加密文件。口令模式则用 scrypt（工作因子 2^17）派生密钥，并使用同样的认证加密。"
          }
        },
        {
          "@type": "Question",
          "name": "口令还是混合密钥——我该怎么选？",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "如果只是想给自己快速做一份加密副本，强随机口令是最简单的选择；对称加密不涉及可能被量子计算机攻破的密钥交换。如果你想分享公钥、保留一把可复用的身份密钥，或者用“经典 + 后量子”的混合 KEM 为未来的量子计算机留一手，就选混合模式。"
          }
        },
        {
          "@type": "Question",
          "name": "身份密钥或口令该怎么保存？",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "下载身份密钥文件，至少留一份离线备份——可以放在密码管理器或加密硬盘里——并且不要和加密文件存放在同一处。Waxwing 从不保存副本。一旦丢失身份密钥或口令，任何人都无法恢复这份文件。"
          }
        },
        {
          "@type": "Question",
          "name": "age CLI 能解密 Waxwing 生成的文件吗？",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "能。Waxwing 生成的是标准的 age v1 文件。请使用支持后量子混合收件人的较新版本 age CLI（age 1.3 或更高版本；推荐 1.4+），并搭配对应的身份密钥。用口令封存的文件，同样可以用 age 的口令解密功能打开。"
          }
        },
        {
          "@type": "Question",
          "name": "Waxwing 保护不了什么？",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "Waxwing 加密的是文件内容，不会隐藏文件名、文件大小、时间戳，也不会隐藏你访问过本站这件事。它同样无法保护你免受被入侵的浏览器、扩展程序或操作系统的影响，也无法阻止你自己弄丢密钥。请使用可信的设备，并把密钥离线保存。"
          }
        },
        {
          "@type": "Question",
          "name": "它真的免费、开源、无追踪吗？",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "是的。源码以 MIT License 发布在 GitHub 上。没有 Google Ads，没有 Umami 或其他分析工具，没有账号，也没有 Cookie。整个网站是托管在 Cloudflare Pages 上的静态构建。"
          }
        },
        {
          "@type": "Question",
          "name": "Waxwing 可以离线使用吗？",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "页面加载完成（或已安装为 PWA）之后，所有封存与解封都在本地完成，不需要网络。不过页面本身总得先有个来处——可以是 Cloudflare Pages 这样的静态主机，也可以是你自己的副本。"
          }
        }
      ]
    }
  ]
}
```

### Validating JSON-LD

- Paste each block into <https://validator.schema.org/> and <https://search.google.com/test/rich-results>; fix all errors/warnings that are real (ignore “no rich result eligible” notices — they are expected for HowTo/FAQ).
- Local check after injecting into built HTML:

```bash
# every JSON-LD block must parse
python3 - <<'EOF'
import json, re, pathlib
for f in ["dist/index.html", "dist/zh/index.html"]:
    html = pathlib.Path(f).read_text(encoding="utf-8")
    blocks = re.findall(r'<script[^>]*type=["\']application/ld\+json["\'][^>]*>(.*?)</script>', html, re.S)
    assert blocks, f"no JSON-LD in {f}"
    for b in blocks:
        data = json.loads(b)
        types = [n.get("@type") for n in data.get("@graph", [data])]
        print(f, types)
EOF
```

- Google expects structured data to match **visible** content. Keep the FAQ schema generated from the same i18n source if possible (`FAQPage.mainEntity` built from `en.ts` / `zh.ts` at build time), so copy edits cannot drift. If that is too invasive, at least diff the two after the final copy pass.
- Do not put JSON-LD inside a `<script src=...>` or in a JS file only; it must be in the HTML (prerendered head or body). Google accepts JSON-LD in `<head>` or `<body>`.

---

## 6. AI / GEO recommendations (answer-engine visibility)

GEO here means: being retrievable, quotable and accurately cited by ChatGPT/Claude/Perplexity/Copilot/Gemini/AI Overviews. The fundamentals are the same as SEO (crawlable HTML, clear facts, authority) plus a few answer-friendly structures.

### 6.1 Make the facts available without JavaScript (critical)

- **Prerender `/` and `/zh/`.** Build-time static HTML for both locales (e.g. `vite-prerender-plugin`, `vite-plugin-ssr`-style setup, or a small Playwright/Puppeteer script that loads the built page and writes `dist/index.html` / `dist/zh/index.html` from the rendered DOM). The initial HTML must contain: H1, hero lede, section copy, FAQ questions **and answers**, visible links, JSON-LD, correct `<html lang>`, title, description, canonical, OG tags.
- Why: Googlebot can render JS (with delay and risk); **Bing, Baidu and most AI crawlers do not reliably execute React**. Today an SPA-only build serves an empty `<div id="root">` to them. llms.txt helps AI systems that look for it, but answer engines still quote the HTML. If a full prerender is not feasible before launch, at minimum ship static fallback content in the HTML (hero definition + FAQ + links) and still keep llms-full.txt complete.
- FAQ answers: the current `FAQ.tsx` uses `<details>/<summary>`, so answers are in the HTML even while collapsed — keep it that way. If the component is later switched to a Radix accordion, use `forceMount`/CSS instead of click-to-mount.

### 6.2 Be quotable

- One-sentence definition (same across meta, OG, JSON-LD, llms.txt, llms-full, GitHub README):
  > *Waxwing is a free, open-source, browser-only file encryption tool that seals files in the age v1 format using a passphrase or a post-quantum hybrid public key (ML-KEM-768 + X25519).*
- Put a compact **“At a glance”** block with numeric, named facts: price (free), license (MIT), format (age v1), KEM (ML-KEM-768 + X25519 / X-Wing), AEAD (ChaCha20-Poly1305), passphrase KDF (scrypt, work factor 2^17, 128 MiB), key prefixes (`age1pq1`, `AGE-SECRET-KEY-PQ-1`), age CLI compatibility (1.3.0+, 1.4+), no backend, no accounts, no analytics. AI answers cite specifics.
- FAQ answers: answer in the **first sentence**, then one caveat/detail. Keep question wording natural, exactly as users ask (“Does my file get uploaded to a server?”, “Can the age CLI decrypt Waxwing files?”).
- State limitations plainly: filenames/metadata not encrypted, no recovery, no anonymity claim, endpoint security matters. Candid caveats increase citation trust and reduce hallucination risk.
- Cite primary sources in the copy/llms files: age v1 spec, FIPS 203, RFC 7914, RFC 8439, age CLI release notes, the repository. Machines and reviewers both reward primary citations over marketing copy.

### 6.3 llms.txt and llms-full.txt

- Shipped: `/llms.txt` (concise index + key facts + FAQ + sources) and `/llms-full.txt` (~1,000-word reference, last updated 2026-12-16; plain text/markdown).
- `llms.txt` is a community convention, not a guaranteed ranking/citation signal. Its value is a stable, low-noise fact file for tools that honor it and a forcing function for consistent messaging. **Do not rely on it instead of prerendered HTML.**
- Link them (`<link rel="alternate" type="text/plain" href="/llms.txt">` and a footer link); keep them in sync with visible copy; update `Last updated` and sitemap `lastmod` together; replace placeholder domain URLs on launch.
- If pricing/licensing/hosting change, edit both files and §5 JSON-LD the same day.

### 6.4 Crawl access and signals

- `robots.txt` explicitly allows search engines and AI crawlers (GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot/Claude-User/Claude-SearchBot, PerplexityBot/Perplexity-User, Google-Extended, Applebot-Extended, CCBot, Amazonbot, meta-externalagent, Bytespider, cohere-ai, YouBot, DuckAssistBot, MistralAI-User) plus `User-agent: *`. **Do not enable Cloudflare’s “AI Crawl Control” / managed robots blocking or bot fight rules that challenge these bots** on the production host; if using Cloudflare features that rewrite robots.txt or block bots, whitelist them (verify in Cloudflare dashboard → Security → Bots / AI Crawl Control).
- Keep preview/branch hosts `noindex` (rule shipped in `_headers` uses `https://:version.:project.pages.dev/*`; previews are `<hash>.waxwing.pages.dev`; production `waxwing.pages.dev` and custom domains remain indexable). This avoids duplicate preview URLs polluting indexes.
- No `noindex`, no auth wall, no cookie banner blocking content. Content must be reachable via internal links (it is one page per locale) and return 200.
- Serve clean HTML & fast pages: LCP is likely text; preload only the display/body woff2 that is used above the fold, `font-display: swap` (Fontsource default), `width`/`height` on `<img>`, avoid layout shift from hero art. No third-party scripts to load. Core Web Vitals are a gentle ranking factor and a trust signal for both search and AI browsers.
- Add a sitemap `<lastmod>` and JSON-LD dates; update when copy changes meaningfully (see §9).

### 6.5 Off-site consistency and citations

- **GitHub README** (keep in sync with the published repository): first sentence must match the definition above; link to `https://waxwing.pages.dev/`; include the same facts (MIT, no analytics, modes, age CLI compatibility note, limitations); set repository description/website field to match. The repo is a high-authority source AI models and developers read.
- Submit to **Google Search Console** and **Bing Webmaster Tools** (verify by DNS TXT or metadata; no runtime tracking), and submit the sitemap. For Chinese search, submit to Baidu Search Resource Platform (sitemap) — do **not** add Baidu auto-push JS (third-party script, conflicts with CSP and the no-tracking promise).
- Optional honest distribution: release notes, open-source directories / awesome lists, privacy-tool roundups, relevant communities (ask for feedback, not upvotes). Avoid paid links/spam; the product’s differentiation is facts (open source, no uploads, no analytics, PQ hybrid, age compatibility).
- Build a **manual AI-visibility log** (no tracking scripts): monthly, ask EN/ZH prompts in ChatGPT, Claude, Perplexity, Gemini, Copilot: “What is Waxwing?”, “free browser-only post-quantum file encryption tool”, “age encryption online without upload”, “how to encrypt a large file in the browser for free”, “Waxwing vs age CLI”, “age 加密 浏览器 不上传”. Record whether Waxwing is mentioned/cited and whether facts are accurate; correct the source page that caused any error.

### 6.6 Content road map (post-launch, only if maintained)

High-intent content worth adding later as real pages (with their own title/description/canonical/hreflang and placeholders for hreflang; update sitemap as you add):

1. **How to open a `.age` file** (browser + age CLI decrypt) — captures “.age 文件怎么打开 / how to open age file”.
2. **Passphrase vs hybrid key: which should I use?** — expands a FAQ into a decision guide.
3. **The age v1 format and Waxwing** — compatibility, `mlkem768x25519` stanza, limits, CLI commands.
4. **Waxwing’s threat model** (link to `docs/crypto.md` once it can be published as a page or repo link).
5. **How to host/verify Waxwing yourself** — supports the “verify the deployment” caveat and attracts a technical audience.

Each page should add unique value, be linked from the FAQ, and update `lastmod`/`dateModified`. Do not ship thin AI-generated pages.

---

## 7. International SEO and locale routing

- **URLs:** `/` = English (`<html lang="en">`), `/zh/` = Simplified Chinese (`<html lang="zh-CN">`). No `?lang=` or hash-only locale URLs for the canonical content. `/zh/` must be a real 200 HTML response with the Chinese head/body. If `/zh/` is client-routed only, add a prerendered `dist/zh/index.html` or a Pages `_redirects` rewrite (root-owned; not created by task-3).
- **Reciprocal hreflang** (identical on both pages, and in `sitemap.xml`):
  - `en` → `https://waxwing.pages.dev/`
  - `zh-CN` → `https://waxwing.pages.dev/zh/`
  - `x-default` → `https://waxwing.pages.dev/` (English is default)
  Use `zh-CN` (not `zh`), `en` (not `en-US`) consistently. Self-referencing hreflang included.
- **Self-canonical per page:** EN page canonical = `https://waxwing.pages.dev/`; ZH = `.../zh/`. Do not canonicalize ZH to EN (that would de-index Chinese).
- **No automatic language redirects** (IP / `navigator.language`); show a visible language link. Auto-redirects can hide the ZH page from crawlers and annoy users.
- **Language switch** with crawlable anchors and `hreflang`/`lang` attributes; preserve the current anchor if practical (`/zh/#faq`).
- **Do not** emit duplicate hreflang sets per URL or different sets in HTML vs sitemap; one source of truth. Validate with GSC “International Targeting”/URL Inspection or an hreflang checker.
- **Baidu / Chinese SEO:** Baidu’s crawler is weak on JS — prerendering matters most here. Keep Simplified Chinese wording (not Traditional); keep “Waxwing” and technical tokens (`age`, `ML-KEM-768`, `X25519`) in Latin. `zh.ts` is a genuine translation, not machine-swapped, which is good. Use ICP filing only if hosting in mainland China — Cloudflare Pages is outside, so no ICP; do not claim Chinese-hosted performance.
- If a Chinese mirror on another domain is ever created, add cross-domain hreflang; none is needed today.

---

## 8. Technical checklist, headers and PWA wiring

### `_headers` (Cloudflare Pages) — what is shipped and why

- Applies only to Pages deploys; `vite dev` ignores it. Test with a preview deploy (`curl -I`) after wiring.
- **Security headers on `/*`:**
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY` + CSP `frame-ancestors 'none'`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains` — no `preload` directive deliberately (only add after the custom domain is final and intentionally submitted). Cloudflare Pages is HTTPS-only; `upgrade-insecure-requests` is in the CSP.
  - `Permissions-Policy`: disables accelerometer, autoplay, camera, display capture, geolocation, gyroscope, magnetometer, microphone, MIDI, payment, serial, USB and XR tracking; explicitly allows clipboard read/write for same-origin (copy buttons). Clipboard features were previously default-allowed; listing them makes the intent explicit. (`browsing-topics=()` was removed after Chrome 159 logged “Unrecognized feature” — unknown tokens are ignored but a clean console is better.)
  - `Content-Security-Policy`:
    - `default-src 'self'` — no third-party by default.
    - `script-src 'self'` — Vite’s bundled module scripts only. **Inline JSON-LD needs no exception** (see below).
    - `style-src 'self' 'unsafe-inline'` — needed for React inline `style={{…}}` attributes (e.g. progress bars, transforms). This is the only inline allowance; if the design removes inline styles later, tighten to `'self'`.
    - `img-src 'self' data: blob:`, `font-src 'self' data:` — self-hosted Fontsource woff2 + small data URLs; `blob:` for any in-page previews/download objects.
    - `connect-src 'self'` — **no analytics, no CDN, no external API**; enforced in the browser.
    - `worker-src 'self' blob:; child-src 'self' blob:` — the crypto Web Worker is a same-origin bundled module worker; `blob:` supports any inlined-worker fallback and older `child-src` fallback.
    - `manifest-src 'self'`, `frame-src 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `upgrade-insecure-requests`.
    - `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`, `X-Permitted-Cross-Domain-Policies: none`.
  - **CSP + JSON-LD:** `<script type="application/ld+json">` is an HTML data block, not executed JS, so `script-src 'self'` does not block it. Verified in Google Chrome 159 via Playwright on 2026-12-16 with the exact CSP above: the JSON-LD remained in the DOM and no `securitypolicyviolation` fired, while an inline executable script was correctly blocked and inline `style` attributes were allowed. Therefore **do not add `'unsafe-inline'` to `script-src`**. If you add any executable inline `<script>` (theme bootstrap, JSON-LD injected differently, analytics — don’t), move it to a bundled module or add its SHA-256 hash to `script-src`.
  - **If you add external resources** (new CDN script, third-party font, embed), add the exact origin to the relevant directive and reconsider whether it fits the no-tracking promise. Current build should need zero changes.
  - **If UI ever calls `fetch(blob:…)`** add `blob:` to `connect-src`; not needed for current flows (downloads via `<a download>` are not blocked by connect-src).
- **Cache policy:**
  - `/assets/*` → `public, max-age=31536000, immutable` (Vite content-hashes filenames). Only this rule defines Cache-Control for assets; `/*` deliberately has none, so Pages never joins conflicting `Cache-Control` values.
  - HTML entry points (`/`, `/index.html`, `/zh`, `/zh/`, `/zh/index.html`) → `public, max-age=0, must-revalidate` so copy/metadata deploys go live promptly.
  - `/site.webmanifest` → explicit `application/manifest+json; charset=utf-8`, 1h cache.
  - `/llms.txt`, `/llms-full.txt` → explicit `text/plain; charset=utf-8`, 1h cache.
  - `/sw.js` → `no-cache` (if PWA service worker exists).
- **Preview noindex:** `https://:version.:project.pages.dev/*` → `X-Robots-Tag: noindex` (Cloudflare placeholder syntax; matches preview subdomains only). Remove if previews should be indexed. Verify production is not matched.
- Do **not** add `X-Robots-Tag: noindex` or robots `Disallow` on production; do not add HSTS `preload` now; do not add `Cross-Origin-Embedder-Policy: require-corp` (not needed, may break assets).

### PWA manifest wiring with `vite-plugin-pwa` (dependency is installed)

- `public/site.webmanifest` is canonical. Link it in `<head>`: `<link rel="manifest" href="/site.webmanifest">`.
- If `vite-plugin-pwa` is enabled, set its `manifest` option to `false` (or make its `manifest` object match `site.webmanifest` exactly) so there is only **one** web manifest. If the plugin generates `/manifest.webmanifest` and also injects a link, remove one — duplicate manifests with different names/colors/icons cause Lighthouse/DevTools confusion, not an SEO penalty.
- Ensure the service worker does not serve stale HTML: `_headers` sets `/sw.js` to `no-cache`; with Workbox, use `navigateFallback` only for known routes and keep HTML network-first/revalidate. Don’t precache `/llms.txt`/`sitemap.xml` in a way that hides updates from crawlers (exclude them from precache).
- Manifest icons: `/icon-192.png` and `/icon-512.png` are `purpose: "any"`. Only add a `"purpose": "maskable"` entry if the 512 icon has ≥20% safe padding; otherwise Android adaptive masks may crop the mark. `apple-touch-icon` (`/apple-touch-icon.png`, 180×180) and `/favicon.ico` are separate `<link>` tags (see §3 snippet).
- Manifest `lang: en` is fine as a site-level manifest; the ZH page’s `<html lang="zh-CN">` covers document language.

### Cloudflare Pages / routing

- Build: `pnpm build` → output `dist` (Vite default). Confirm `dist/_headers`, `dist/robots.txt`, `dist/sitemap.xml`, `dist/site.webmanifest`, `dist/llms*.txt` exist.
- `/zh/` must resolve to a real page. Options: prerender `dist/zh/index.html`, or a `_redirects` rule that rewrites `/zh/*` to the SPA entry **for that locale** (root-owned). Also add `/zh /zh/ 308` (or rely on Pages’ trailing-slash redirect and verify it returns 308 to the slash URL). Don’t create a second indexable URL without a canonical.
- Avoid blanket SPA `/* /index.html 200`: unknown URLs then return 200 (soft 404) and can get indexed. Prefer real static routes and let unknown paths 404; if a blanket fallback is required, add a `noindex` strategy for 404s. Confirm `/this-does-not-exist` returns 404.
- `_headers` is not applied to Pages Functions/Workers responses. If a `_worker.js` or `functions/` is added later, replicate the headers/CSP there. Pure static Pages is assumed.
- If using Cloudflare’s managed robots/AI settings, verify they don’t override `robots.txt` or challenge AI bots (see §6.4).

### Root integration checklist

- [ ] Replace `<title>postern</title>` with the locale-specific title; add description/canonical/hreflang/robots/theme-color/icon/apple-touch/manifest.
- [ ] Add OG/Twitter tags with absolute `/og-image.png` (EN) and `/og-image-zh.png` (ZH). **Dependency:** those two files were not yet in `public/` when this doc was written (brand task still finishing) — confirm they exist before deploy, or OG previews will 404.
- [ ] Per-locale `<html lang>` (`en` / `zh-CN`) and per-locale head (prerender or route-aware).
- [ ] Inject EN JSON-LD on `/`, ZH JSON-LD on `/zh/`; validate.
- [ ] Prerender `/` and `/zh/` so body copy, headings, FAQ answers and links are in the HTML; ensure `/zh/` returns 200.
- [ ] Keep heading ids stable: `#how-it-works`, `#cryptography`, `#key-safety`, `#open-source`, `#faq` (already present); FAQ answers stay in the DOM (`<details>`); optionally wrap FAQ questions in H3 and fold eyebrow text into H2s.
- [ ] Language switch as `<a href>` with hreflang/lang; no auto-redirect.
- [ ] `vite-plugin-pwa` manifest conflict resolved; `/site.webmanifest` linked.
- [ ] Add `rel="noopener noreferrer"` to external GitHub links; link the age format in footer.
- [ ] Soften “No trace” / “不留痕” → “No tracking” / “无跟踪”; soften “Free forever” / “永久免费” (see §10).
- [ ] Rename package `postern` → `waxwing` if possible (brand consistency for repo/npm metadata; package name isn’t user-facing on the site but matters once published).
- [ ] Deploy preview → run the verification commands in §11; submit sitemap to GSC/Bing.
- [ ] Update placeholder domain URLs if the final domain differs.

---

## 9. Content freshness and maintenance

- Current dates: sitemap `lastmod` = `2026-12-16`; JSON-LD `datePublished`/`dateModified` = `2026-12-16`; llms files “Last updated: 2026-12-16”. Keep them aligned; when the visible copy materially changes, bump all of them together (and only then — don’t fake freshness).
- Review cadence: **quarterly** (next: 2027-03-16), and immediately when:
  - the `age-encryption` dependency or age format/CLI compatibility changes (re-verify age CLI version note: v1.3.0 added `age1pq1`, v1.4.0 made PQ keys default);
  - crypto parameters change (scrypt work factor, KEM, AEAD) — update `docs/crypto.md`, FAQ, `llms-full.txt`, JSON-LD `featureList`;
  - hosting/domain/repo/license/pricing change;
  - a real security audit or external review is completed (then it becomes OK to cite it);
  - FAQ copy in `src/i18n/en.ts` / `zh.ts` changes — regenerate JSON-LD FAQPage from the same source or update both.
- Low-effort freshness: add a “Last reviewed” date near the footer or in the FAQ; keep `llms-full.txt` changelog-free but dated.
- Don’t churn URLs: keep `/` and `/zh/` stable; if you add guides, give them a stable path and include them in sitemap + hreflang.

---

## 10. Claims to avoid (and safer wording)

| Avoid | Why | Say instead |
| --- | --- | --- |
| “unbreakable”, “unhackable”, “100% secure”, “military-grade”, “bank-level” | Absolute/unverifiable; invites distrust | “authenticated encryption”, “open-source implementation”, “standard age v1 format” |
| “quantum-proof”, “immune to quantum computers”, “quantum-safe forever” | No algorithm is forever; hybrid is risk reduction | “post-quantum hybrid key exchange (ML-KEM-768 + X25519)”, “designed to hedge against future quantum computers” |
| “NIST-certified” | ML-KEM-768 is standardized in FIPS 203; Waxwing itself is not certified | “uses ML-KEM-768 (NIST FIPS 203) as part of a hybrid KEM” |
| “anonymous”, “untraceable”, “no trace”, “zero logs”, “leaves no trace” | The host/CDN sees standard request metadata (IP, user agent) | “no accounts, no ads, no analytics or telemetry”, “no file uploads” |
| “encrypts filenames/metadata”, “zero metadata” | age v1 does not encrypt file names, sizes or timestamps | “encrypts file contents; file names and sizes are not hidden” |
| “free forever”, “permanently free”, “forever free” | Hosting/licensing can change; MIT keeps the code open but not the hosting | “free and open source under the MIT License” |
| “audited”, “security-audited”, “formally verified” | No audit is claimed; don’t imply one | “open source — review the code”; if an audit happens, name it and link it |
| “works with every age CLI version” / “age CLI compatible” unqualified | Hybrid files need `mlkem768x25519` support (age CLI v1.3.0+; v1.4+ recommended) | “standard age v1 files; hybrid files need an age implementation supporting `mlkem768x25519`” |
| “GDPR compliant”, “HIPAA compliant”, “zero-knowledge” | Legal/compliance claims with specific meanings; not established | describe technical facts (“no accounts”, “no telemetry”, “client-side encryption”) |
| “replaces your password manager / VPN / secure messenger” | Out of scope; wrong intent | “a focused file encryption tool” |
| “nothing leaves your device”, “no data leaves your device” unqualified | Page assets (HTML/JS/fonts) still load from the host/CDN; only file contents stay local | “file contents are encrypted on your device and never uploaded” |
| “works offline” unqualified | Needs the page loaded or installed first | “works offline once the page has loaded or the app is installed as a PWA” |
| “post-quantum encryption” for passphrase mode | Passphrase mode is symmetric scrypt + ChaCha20-Poly1305; no KEM | “post-quantum hybrid recipient mode”, “passphrase mode (scrypt + AEAD)” |
| “military-grade random passphrases”, “strongest passphrase ever” | Hype | “randomly generated, multiple-word passphrase suggestion” |
| Star ratings / testimonials in schema without real reviews | Google’s structured-data policy violation | omit `aggregateRating`/`review` |

### Current UI copy worth a small edit (root-owned)

As of the i18n snapshot read on 2026-12-16:

- `src/i18n/en.ts` hero: `... No uploads. No accounts. No trace.` → suggest **“No uploads. No accounts. No tracking.”** (“No trace” overclaims; “no tracking” is factual and matches search language.)
- `src/i18n/zh.ts` hero: `...不上传。不注册。不留痕。` → suggest **“不上传。不注册。无跟踪。”**
- `quickNote` “Free forever. Built in the open.” / “永久免费。公开构建。” and footer “Free forever” / “永久免费” → suggest **“Free and open source.” / “免费且开源”** (MIT is durable; hosting promises are not).
- Footer “© 2026 Waxwing. Free forever.” → “© 2026 Waxwing. Free and open source under MIT.” (optional, same reason.)
- “No cookies. No analytics. No accounts.” / “没有 Cookie。没有统计。没有账号。” is fine if the shipped app truly sets no cookies (verify; no analytics scripts are present).
- “Every promise here is something the architecture backs up.” — fine, but keep promises to what the architecture actually backs (no upload endpoint, CSP, open source).
- “No trace” also appears in `llms.txt`? No — the llms files deliberately say “no accounts, no ads, no analytics or telemetry”. Keep them in sync if you edit the hero.

These are suggestions only — task-3 does not edit React/i18n.

---

## 11. Verification, QA and measurement

### Local static checks (run before deploy; all pass on the files as shipped)

```bash
# JSON manifest
node -e "const m=JSON.parse(require('fs').readFileSync('public/site.webmanifest','utf8')); console.log(m.name, m.icons.map(i=>i.sizes).join(','))"

# XML sitemap
xmllint --noout public/sitemap.xml

# llms files: word counts (target ~1,000 for llms-full, concise for llms.txt) and dates
wc -w public/llms.txt public/llms-full.txt
grep -n "2026-12-16" public/sitemap.xml public/llms.txt public/llms-full.txt

# headers file sanity: no line over Cloudflare's 2,000-char rule limit; CSP has no unsafe-inline script
awk 'length($0) > 2000 { print "TOO LONG:", NR, length($0) }' public/_headers
grep -n "Content-Security-Policy" public/_headers

# after build: public files landed in dist and _headers is not shipped as an asset
ls dist/robots.txt dist/sitemap.xml dist/site.webmanifest dist/llms.txt dist/llms-full.txt dist/_headers
```

### Post-deploy checks

```bash
# headers actually served (should show CSP, HSTS, X-Frame-Options DENY, Referrer-Policy, Permissions-Policy)
curl -sI https://waxwing.pages.dev/ | grep -iE '^(HTTP/|content-security-policy|strict-transport-security|x-frame-options|x-content-type-options|referrer-policy|permissions-policy|cache-control)'

# immutable hashed assets
curl -sI https://waxwing.pages.dev/assets/<hashed>.js | grep -i cache-control

# status codes: both locales 200, /zh redirects to /zh/, unknown path 404
curl -s -o /dev/null -w 'root %{http_code}\n' https://waxwing.pages.dev/
curl -s -o /dev/null -w 'zh %{http_code}\n' https://waxwing.pages.dev/zh/
curl -s -o /dev/null -w 'zh-noslash %{http_code} -> %{redirect_url}\n' https://waxwing.pages.dev/zh
curl -s -o /dev/null -w '404 %{http_code}\n' https://waxwing.pages.dev/this-does-not-exist

# robots and sitemap reachable and valid
curl -s https://waxwing.pages.dev/robots.txt | grep -E 'Sitemap:|User-agent: GPTBot|Allow: /'
curl -s https://waxwing.pages.dev/sitemap.xml | xmllint --noout -

# prerendered content present (not an empty SPA shell): title, description, canonical, JSON-LD, FAQ text
curl -s https://waxwing.pages.dev/ | grep -o '<title>[^<]*</title>'
curl -s https://waxwing.pages.dev/zh/ | grep -o '<html[^>]*lang="[^"]*"'
curl -s https://waxwing.pages.dev/ | grep -c 'application/ld+json'
curl -s https://waxwing.pages.dev/ | grep -c 'Does my file get uploaded to a server'
```

### Browser / tool checks

- [ ] Chrome DevTools console on production: no CSP violations after full encrypt + decrypt round-trip (worker loads, styles apply). Check inline JSON-LD remains in DOM.
- [ ] `view-source:` shows the locale-specific title/description/canonical/hreflang, JSON-LD, and main copy (prerender proof).
- [ ] <https://search.google.com/test/rich-results> — EN and ZH URLs; expect valid SoftwareApplication/FAQ/HowTo parsing, no errors.
- [ ] <https://validator.schema.org/> — no errors.
- [ ] <https://search.google.com/search-console> → URL Inspection for both URLs: crawled, indexed, canonical matches, user-declared canonical correct. Submit sitemap; check “Page indexing” after a few days.
- [ ] Bing Webmaster Tools: submit sitemap; verify `site:` / URL inspection shows both locales.
- [ ] hreflang: use a checker (or inspect that HTML and sitemap sets are identical; self-referencing present; `x-default` → EN).
- [ ] Lighthouse SEO ≥ 95 (mobile) on a deploy; verify meta description, crawlable links, legible font sizes, no `noindex`.
- [ ] Open Graph debuggers: Facebook Sharing Debugger / X Card Validator / opengraph.xyz — EN image `/og-image.png`, ZH `/og-image-zh.png`, 1200×630, title/description correct.
- [ ] `_headers` preview check: preview host returns `X-Robots-Tag: noindex`; production does not.
- [ ] PWA: DevTools → Application → Manifest: name/short_name/start_url/colors/icons resolve; only one manifest; service worker updates after deploy.
- [ ] Test `/zh/` in a fresh incognito window with JS disabled: at least the definition and FAQ are readable if prerendered (fully static HTML ideal); no auto-redirect to EN.

### Measurement without analytics (fits the product promise)

- **Google Search Console** + **Bing Webmaster Tools** + **Cloudflare dashboard** (server-side request logs / bot analytics) only. No GA, no Umami, no pixels, no client-side telemetry. GSC/Bing verification can use DNS TXT or a static HTML file/meta tag.
- KPIs: both URLs indexed; sitemap discovered without errors; Core Web Vitals “good”; rich-result validity; organic impressions/clicks for the primary keywords (after 4–8 weeks); AI-answer mentions in the manual prompt log (§6.5); crawler hits on `/llms.txt` and `/llms-full.txt` if visible in Cloudflare logs.
- Review the manual AI-visibility log monthly; when an answer is wrong or outdated, fix the source copy (site + GitHub README + llms files) rather than adding more claims.

---

## 12. Suggested launch sequence

1. Root wires `<head>`, JSON-LD, manifest link, heading ids, FAQ DOM, language switch, prerender/`/zh/` route.
2. Run local checks (§11) on the built `dist/`.
3. Deploy a Cloudflare Pages preview; verify headers, CSP (browser console), 200/404s, `/zh/` content, preview noindex, manifest, OG images.
4. Final copy review: soften “No trace”/“不留痕” and “Free forever”/“永久免费”; ensure FAQ JSON-LD matches visible copy; update dates if the copy changed materially.
5. Production deploy on `https://waxwing.pages.dev` (or the final custom domain — then regenerate all absolute URLs first per §1).
6. Submit `sitemap.xml` in GSC + Bing; URL-inspect both locales; run Rich Results Test; run Lighthouse.
7. Log baseline AI-answer observations; re-check monthly, refresh quarterly (next review 2027-03-16).

---

_Questions or changes: contact the SEO/GEO owner (task-3) before altering `robots.txt`, `sitemap.xml`, `_headers`, `llms*.txt`, or this document. If FAQ/heading copy changes in `src/i18n/*`, re-sync §5 JSON-LD._
