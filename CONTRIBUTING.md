# Contributing to Waxwing

Thanks for helping make private file sealing a little better.

## Set up

Requires Node `^20.19.0 || >=22.12.0` and pnpm 11.

```bash
pnpm install
pnpm dev
```

Before opening a pull request:

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm run build
PLAYWRIGHT_CHANNEL=chrome pnpm exec playwright test   # or install Playwright Chromium
```

If Chrome is unavailable, run `pnpm exec playwright install chromium` and omit
the channel variable.

## Ground rules

- **No analytics, ads or telemetry.** No Umami, Google Ads, third-party pixels,
  remote fonts, remote scripts or beacons. The app should work from a static
  host with a strict `connect-src 'self'` CSP.
- **Never upload files, keys or passphrases.** New network calls need a very
  good reason and a security review.
- **Do not invent cryptography.** Use the existing `age-encryption` library
  and age v1 format. If you change the Worker protocol, update
  `docs/crypto.md` and the tests. Preserve backpressure (one chunk in flight).
- **Do not silently downgrade.** A hybrid recipient must stay `age1pq1...`;
  legacy keys are accepted for decryption only, never as a new encryption
  default.
- **Keep translations in sync.** Update both `src/i18n/en.ts` and
  `src/i18n/zh.ts`; `src/i18n/parity.test.ts` checks key parity. If you change
  visible FAQ/HowTo copy, copy the same text into `src/seo/jsonld-{en,zh}.json`
  (the parity test enforces this).
- **Claims need to be true.** Avoid “unbreakable”, “quantum-proof”,
  “anonymous” or “no trace”. See `docs/seo-geo.md` §10 for safer wording.
- **Accessibility is part of done.** Keep labels, focus behaviour, keyboard
  interactions and contrast. Run the Axe checks in `e2e/`.
- Use plain, direct prose in UI copy. Keep the English default UI and Chinese
  translation natural and complete.

## Pull request checklist

- [ ] `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm run build` pass.
- [ ] `pnpm exec playwright test` passes (with `PLAYWRIGHT_CHANNEL=chrome` if
      needed).
- [ ] New UI strings are in both languages; no placeholder text or TODOs left.
- [ ] No new external origins, analytics or persistent secret storage.
- [ ] Screenshots or a short description of visual changes are attached when
      relevant.
- [ ] `dist/` is not committed; Cloudflare Pages builds it.

## Reporting security problems

Do not open a public issue. Follow [SECURITY.md](SECURITY.md).
