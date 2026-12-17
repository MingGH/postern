# Waxwing

**Seal it before it leaves.**

Waxwing is a free, open-source, browser-only file encryption app with a
post-quantum hybrid mode. Drop a file, choose a strong passphrase or a hybrid
public key, and download a standard `.age` file. Encryption happens in a Web
Worker on your device — there is no upload endpoint.

- **Fully open source on GitHub** (MIT)
- **No Google Ads**
- **No Umami tracking** — no analytics, cookies, accounts or telemetry of any kind
- **Hosted on Cloudflare Pages** as a static site

> Public production defaults live in `.env.production`:
> `https://waxwing.996.ninja` and `https://github.com/MingGH/postern`. Override
> `VITE_SITE_URL` or `VITE_GITHUB_URL` for another deployment origin or fork.

![Waxwing landing page](docs/screenshot-hero-en.png)

## What it does

- **Hybrid post-quantum mode** — generate or import a recipient key; a
  `mlkem768x25519` (X-Wing) KEM establishes a per-file key and
  ChaCha20-Poly1305 seals the file. The local identity key is never uploaded,
  and the UI makes the user download and confirm they have saved it before
  using the public key.
- **Passphrase mode** — a simple local alternative. A generated six-word EFF
  diceware passphrase and scrypt (`logN=17`, 128 MiB) derive the key; the same
  authenticated cipher protects the content. No public-key exchange involved.
- **Local streaming pipeline** — files are read with the Web Streams API and
  encrypted inside a dedicated Web Worker, one acknowledged chunk at a time.
  The browser downloads the result; the file is never sent to a server.
- **Sensible UX** — drag-and-drop, click-to-browse, content-based detection of
  sealed files (magic bytes, not just the extension), progress and cancel,
  error recovery, re-download, a session key studio and explicit warnings that
  lost keys cannot be recovered.
- **Bilingual** — English by default and Simplified Chinese at `/zh/`, with
  identical, tested key structure.
- **Discoverable by design** — `/` and `/zh/` are prerendered at build time with
  per-locale `<title>`, description, canonical URL, `hreflang`, Open Graph and
  one JSON-LD `@graph`: `Organization`, `WebSite`, `SoftwareApplication`,
  `WebPage`, `HowTo` and `FAQPage`. Also included: `robots.txt`, `sitemap.xml`,
  `llms.txt`, `llms-full.txt`, web manifest and social images.
- **Accessible** — Radix Dialog for the key studio, keyboard-operable tabs and
  radio group, focus restoration, labelled fields, reduced-motion support, and
  zero Axe WCAG A/AA violations on the tested pages.

## Stack

| Layer | Choice |
| --- | --- |
| UI | React 19, TypeScript, Vite 8 |
| Crypto | [`age-encryption`](https://github.com/FiloSottile/typage) 0.3.1 (age v1 format), `@noble/*` primitives |
| KEM | ML-KEM-768 + X25519 (X-Wing hybrid), age stanza `mlkem768x25519` |
| Content encryption | ChaCha20-Poly1305 |
| Passphrase KDF | scrypt, work factor 17 (128 MiB), as recorded in the age header |
| i18n | i18next + react-i18next |
| Accessible overlay | Radix Dialog |
| Self-hosted type | Instrument Serif + Manrope via Fontsource |
| Tests | Vitest, Playwright, Axe |

## Run locally

Requires Node `^20.19.0 || >=22.12.0` and pnpm 11.

```bash
pnpm install
pnpm dev          # local dev server
pnpm build        # type check + client + SSR + prerender into dist/
pnpm preview      # preview the production build
```

`pnpm build` runs four steps:

1. `tsc -b` for the app and config type checks.
2. `vite build` for the client bundle and worker.
3. `vite build --ssr src/entry-server.tsx` for the server-render entry.
4. `node scripts/prerender.mjs` to render `/` and `/zh/` into static HTML with
   per-locale `<head>`, JSON-LD and the FAQ copy already in the response.

`dist/` is a plain static directory. There is no server runtime.

### Configuration

Public production defaults live in `.env.production`. Copy `.env.example` to
`.env.local` to override them for local development, or set the variables in
your CI/build environment:

| Variable | Purpose | Production default |
| --- | --- | --- |
| `VITE_SITE_URL` | Canonical origin without trailing slash — used for canonical links, Open Graph, JSON-LD, sitemap, robots and `llms*.txt` | `https://waxwing.996.ninja` |
| `VITE_GITHUB_URL` | “Source on GitHub” links and JSON-LD `sameAs` | `https://github.com/MingGH/postern` |

The prerender script also rewrites the copied `robots.txt`, `sitemap.xml`,
`llms.txt`, `llms-full.txt` and `_headers` in `dist/` to use the configured
origins. If you change domains, also update `package.json` repository/homepage
and the social-card source HTML in `public/brand/source/`, then rebuild the OG
images. The brand source can rebuild them with
`node public/brand/source/build-og.mjs` (Playwright + Chrome) from `postern/`.

### Deploy to Cloudflare Pages

1. Push this directory to a GitHub repository.
2. Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git.
3. Build command: `pnpm build`. Build output directory: `dist`.
4. Set `NODE_VERSION=22` (or another version matching the engine range). The
   checked-in `.env.production` already sets the production domain and
   repository; override `VITE_SITE_URL` or `VITE_GITHUB_URL` only for a fork.
5. No Functions, bindings or environment secrets are needed.

`public/_headers` is picked up by Cloudflare Pages. It sets a strict CSP
(`script-src 'self'`, `connect-src 'self'`, workers allowed, inline styles
needed by React `style` props only), HSTS, `X-Frame-Options: DENY`,
`Referrer-Policy`, a tightened `Permissions-Policy`, immutable hashed assets
and revalidation for HTML. Preview deployments under `*.pages.dev` receive
`X-Robots-Tag: noindex`; the production host stays indexable. There is no
umami host, ad network or other third-party origin anywhere in the page.

Cloudflare, like any host or CDN, necessarily sees standard request metadata
such as IP addresses and user agents in its operational logs. “No tracking”
means Waxwing adds no client-side analytics, cookies or telemetry — no Umami,
no Google Ads, no external scripts.

## Security model and honest limits

- **Files never leave the tab.** The page is static and makes no upload
  requests. `age-encryption` performs the cryptography locally in a Worker.
- **Keys are ephemeral by default.** Passphrases and identities live in React
  state only; there is no `localStorage`, IndexedDB, cookie or network
  persistence. The key studio asks the user to download the identity file,
  confirm they have saved it, and warns there is no recovery path.
- **Hybrid, not a single bet.** X-Wing combines ML-KEM-768 and X25519: the
  shared secret holds as long as either component holds. This hedges future
  quantum computers and unforeseen weaknesses in a newer lattice scheme.
- **No algorithm is forever.** The age format and versioned JSON-LD/UI copy
  make later migration practical; the project avoids “quantum-proof” claims.
- **Decrypt-side resource guard.** Passphrase encryption uses scrypt work factor
  17 (128 MiB). Decryption reads a small header prefix and accepts declared
  work factors up to 18 (256 MiB, the age CLI default), rejecting higher values
  with a clear localized error before running scrypt. A hostile accepted file
  can still request 18 and cost up to 256 MiB of transient memory, so treat
  unknown files cautiously on low-memory devices.
- **Not covered by the age format:** filenames, file sizes, timestamps and
  other filesystem metadata. The FAQ says so explicitly.
- **Browser trust still matters.** A compromised browser, extension or OS can
  read plaintext; JavaScript memory cannot be reliably zeroised.
- **Not audited yet.** No independent security audit or NIST certification is
  claimed. Read [docs/crypto.md](docs/crypto.md) for the full threat model,
  protocol, sizes, CLI compatibility and review checklist.
- **Only Chrome 159 was exercised end-to-end.** Firefox and Safari are not
  tested in this environment.
- The encrypted result is assembled as a Blob in memory before download. Very
  large files need enough RAM; a future version could stream directly to disk.
- There is no service worker; offline reload is not claimed. Once the page is
  loaded in the tab, encryption works without the network. (The page still
  needs to be delivered once from a static host or a local copy.)

For compatibility details: the reference `age` 1.4.0 CLI decrypted a
Waxwing-generated hybrid file, and an `age` CLI hybrid file decrypted in
Waxwing. Passphrase files round-tripped both ways against the official
`filippo.io/age` Go API. See [docs/crypto.md](docs/crypto.md) §7.

## Project layout

```
src/
  App.tsx                     page composition, global key studio state
  components/
    SealTool.tsx              dropzone, encrypt/decrypt forms, worker client
    KeyStudioDialog.tsx       key generation, save prompts, Radix dialog
    FAQ.tsx, HowItWorks.tsx, SecuritySection.tsx, ...
  workers/crypto.worker.ts    age-encryption streaming worker
  lib/crypto.ts               key parsing/validation, passphrase helpers
  lib/crypto-worker-protocol.ts
  lib/format.ts, download.ts
  i18n/en.ts, zh.ts           complete English + Simplified Chinese dictionaries
  seo/jsonld-{en,zh}.json     structured-data graphs (FAQ/HowTo synced by tests)
public/                       brand, OG images, robots, sitemap, llms, _headers
scripts/prerender.mjs         per-locale prerender + head/JSON-LD injection
e2e/waxwing.spec.ts           Playwright flows, SEO checks, Axe, responsive
docs/                         crypto, SEO/GEO and QA reports
```

## Testing

```bash
pnpm typecheck
pnpm lint
pnpm test                    # Vitest: crypto, helpers, i18n parity, JSON-LD sync
pnpm test:e2e                # Playwright; starts preview on port 4180
```

If Chromium is not installed for Playwright:

```bash
pnpm exec playwright install chromium
pnpm exec playwright test
```

To use an installed Google Chrome instead: `PLAYWRIGHT_CHANNEL=chrome pnpm exec playwright test`.
The Playwright config starts its own preview server (port `4180`, overridable
with `E2E_PORT`) and reuses one if already running.

Latest verification: `docs/qa-report.md` — 58 unit tests, 18 E2E tests,
0 Axe WCAG A/AA violations, no horizontal overflow at 390/768/1024/1440 px in
either language, and no external requests or cookies during a full passphrase
round trip. The 4 remaining lint messages are advisory React Compiler hints,
not errors.

Independent subagent reviews: the first round's findings and resolutions are
summarised in `docs/qa-report.md`; the raw report is `docs/code-review.md` and
the round-2 report is `docs/code-review-round-2.md` (verdict: Ship; all
round-1 findings fixed-verified after follow-up, no open findings).

## License

[MIT](LICENSE) © 2026 Waxwing contributors. This is an independent project and
is not affiliated with the age project.

Third-party credits: the [age format](https://age-encryption.org) and
[`age-encryption`](https://github.com/FiloSottile/typage) (BSD-3-Clause),
noble cryptography libraries, React, Vite, Radix, lucide, i18next, Fontsource
fonts (SIL OFL), and the
[EFF Diceware wordlist](https://www.eff.org/dice) (CC BY 3.0 US) used for
generated passphrases. The GitHub mark is used only as a link to the source
repository.

Security reports: please read [SECURITY.md](SECURITY.md). Contributions:
[CONTRIBUTING.md](CONTRIBUTING.md).
