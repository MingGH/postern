# Waxwing QA report — 2026-12-16

Environment: macOS 14.4.1 (arm64), Node 24.22.3, pnpm 11.28.5, Google Chrome
159.0.8154.59, Playwright 1.66.0, Vitest 5.1.2.

## Commands and results

| Check | Command | Result |
| --- | --- | --- |
| Production build | `pnpm run build` | Pass — TypeScript, client bundle, SSR entry and `/` + `/zh/` prerender all complete; `dist/index.html` and `dist/zh/index.html` written |
| Type check | `pnpm run typecheck` | Pass |
| Lint | `pnpm run lint` | 0 errors, 4 advisory React Compiler warnings (no rule violations) |
| Unit tests | `pnpm test` | 3 files, 58 tests passed (crypto protocol round trips, work-factor guard, passphrase generation, filename/format helpers, EN/ZH dictionary parity, JSON-LD copy sync) |
| Browser E2E | `PLAYWRIGHT_CHANNEL=chrome pnpm exec playwright test` | 17 tests passed in 26.4 s (final run) |
| Accessibility | AxeBuilder inside the Playwright suite (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`) | 0 violations on `/`, `/zh/`, and the open Key Studio dialog |

CI-style setup without system Chrome: `pnpm exec playwright install chromium`,
then run `pnpm exec playwright test` without `PLAYWRIGHT_CHANNEL`. If Chrome
is installed elsewhere, set `PLAYWRIGHT_CHANNEL=chrome`. The config starts its
own `vite preview` on port 4180 (`E2E_PORT` overrides) and reuses it when one is
already running.

## Covered by the automated suite (`e2e/waxwing.spec.ts`)

1. Passphrase encrypt → download → decrypt → download produces byte-identical
   plaintext. The actual `dragenter`/`dragover`/`drop` path is exercised with a
   real `DataTransfer`; the rest uses the hidden file input. No external
   requests, cookies, `localStorage`, console errors or page errors occur.
2. A real `.age` file auto-switches to Decrypt; a wrong passphrase shows a
   friendly error and leaves the form usable; the pre-switch encryption
   passphrase is cleared rather than carried into the decrypt field.
3. Content, not extension, drives detection: a plain file named `archive.age`
   stays on Encrypt, is sealed and round-trips; the resulting ciphertext renamed
   to `renamed.bin` auto-switches to Decrypt.
4. A crafted logN 20 scrypt header is rejected in the UI with the localized
   `work-factor-too-high` message and no download.
5. Dropping two files uses the first and keeps the “One file at a time” notice
   visible — including when the first file is ciphertext and triggers the
   auto-switch, where the two notices are combined.
6. Selecting a replacement file disables Submit until its async magic
   classification resolves, so the previously selected file cannot be
   submitted in its place (tested with an artificially delayed 22-byte read);
   once resolved, the new ciphertext opens normally.
7. Hybrid key flow: generate pair → save identity key → confirm saved → use
   public key → encrypt (`.age` header contains `mlkem768x25519`) → decrypt
   with the session identity → byte-identical plaintext; the recipient field
   receives focus.
8. Weak passphrases (including the padded `"abc       "` raw 10-character
   bypass) and malformed recipients are rejected before a worker job starts.
9. Importing an identity from a downloaded identity file works.
10. `/zh/` sets `lang="zh-CN"`, uses the Chinese title/H1/trust copy and
    completes an encryption; header **and footer** language links point back to
    `/` and carry `hreflang`/`lang` = `en`.
11. Required trust statements are visible: “Fully open source on GitHub”, “No
    Google Ads”, “No Umami tracking”, “Hosted on Cloudflare Pages” (and Chinese
    equivalents on `/zh/`); the footer language link uses `zh-CN`.
12. Both locales are prerendered HTML with unique title/description/canonical,
    hreflang alternates, one valid JSON-LD `@graph` (Organization, WebSite,
    SoftwareApplication, WebPage, HowTo, FAQPage), FAQ content in the initial
    HTML, sitemap/robots/llms files and OG images.
13. Axe WCAG A/AA scans of EN home, ZH home and the key dialog.
14. Horizontal overflow at 390 / 768 / 1440 px for both locales.
15. Keyboard method radio switching with ArrowRight, and Escape closing the
    key dialog with focus returned to its opener.
16. Reopening the key studio starts with the identity masked, the save
    checkbox unchecked and “Use this public key” disabled (reveal/save state is
    not retained from the previous visit).
17. Using a key opened from the “Make a hybrid key pair” KeySafety CTA fills,
    scrolls to and focuses the recipient field.

Network capture during the passphrase flow confirmed that every request was
same-origin (no analytics or beacon hosts), that the browser context had zero
cookies, and that `localStorage` stayed empty.

## Manual interoperability checks (age v1.4.0 reference implementation)

Built `age` and `age-keygen` v1.4.0 from `filippo.io/age@v1.4.0` (Go):

- Waxwing-generated hybrid `.age` file → `age -d -i waxwing-identity.txt` →
  original bytes matched (`cmp`).
- `age -r "$(age-keygen -y waxwing-identity.txt)"` output → opened in Waxwing
  with the matching identity → original bytes matched.
- Waxwing passphrase `.age` → decrypted by the official Go
  `filippo.io/age` API (`age.NewScryptIdentity`) → matched. In reverse,
  `age.NewScryptRecipient` output (scrypt `logN=18`) decrypted in Waxwing →
  matched. This logN 18 fixture was re-run in Chrome after adding the decrypt
  work-factor cap and still decrypted correctly. The CLI's interactive
  passphrase prompt cannot be driven in this sandbox (PTY unavailable), so the
  library's passphrase API was used.

See `docs/crypto.md` §7 for the repeatable checklist and commands.

## Independent code review and resolution (2026-12-16)

A separate read-only subagent reviewed the code and reported
`docs/code-review.md` (first round: no Critical/High, one Medium, eight Low
findings plus nits). All confirmed findings were then fixed:

- **M1 (Medium)** — decrypt-side scrypt guard: a hostile passphrase header can
  no longer force logN 19–20 (512 MiB–1 GiB). The worker reads at most the first
  64 KiB, rejects any `-> scrypt … <logN>` above 18 with the new typed
  `work-factor-too-high` error before running the KDF, and accepts the CLI
  default 18. Covered by unit tests (19, 20, 999999 rejected; 18 boundary and
  pure parser) and E2E (localized error, no download).
- **L1** — file detection now uses the `age-encryption.org/v1\n` magic bytes,
  so `.age`-named plaintext can be encrypted and ciphertext with another
  extension still auto-switches. Covered by E2E and format tests.
- **L2** — the passphrase field is cleared on automatic and manual tab switches
  and when a key is used from the studio, so an encryption secret is not
  silently reused as a decrypt attempt.
- **L3** — the multi-file drop notice is now passed through the selection and
  combined with the auto-switch notice when both apply, so it is always
  visible. Covered by E2E for plain and ciphertext-first drops.
- **L4** — after using a key, focus moves to the populated recipient field
  (including when the dialog was opened from the KeySafety CTA). Covered by
  E2E, while Escape still returns focus to the opener.
- **L5** — reveal/copy/save/download state is cleared on every dialog
  open/close transition; a reopened studio starts masked and requires a fresh
  confirmation. Covered by E2E.
- **L6** — the UI now uses the exported `validatePassphrase` as its single
  policy (trims surrounding whitespace for the minimum length); the documented
  strength heuristic is explicitly marked as not currently displayed. Covered
  by E2E and existing helper tests; docs corrected.
- **L7** — the footer language link now uses `zh-CN`/`en` for `hrefLang` and
  `lang`, matching the header and head metadata. Covered by E2E.
- **L8** — during header open, only `no identity matched` and `invalid header
  HMAC` map to `decrypt-failed`; all other open-phase errors (malformed
  stanza/CBOR, invalid scrypt stanza, etc.) map to `invalid-file`. Covered by a
  malformed-scrypt test and existing corrupt-header/MAC tests.
- **L9** — removed the unused `fileTypeUnsupported` copy, wrapped the clipboard
  fallback in `try/finally` so the hidden textarea is always removed, corrected
  the worker backpressure comment (worker-side buffering only), and handled a
  synchronous `worker.postMessage` failure.

Earlier QA fixes remain in place: Axe contrast/label fixes (final count 0),
dialog focus restoration, softened claims (“No tracking”, “free and open
source”), and removal of the PWA/offline-install implication. The initial
review document is preserved as-is for history.

A second independent reviewer then re-reviewed the fixed code in
`docs/code-review-round-2.md`: verdict **Ship**; M1 and L1, L2, L4–L9 were
fixed-verified, and L3 was fixed for its reported case. That review found two
new Low, non-blocking follow-ups plus a stale docs count, all fixed and then
delta-verified by the same reviewer:

- **N1 (race):** while a newly selected file's async magic check was pending,
  Submit could still start a job on the previous file. The UI now tracks
  `isClassifyingFile` plus a `pendingSelectionRef`, disables Submit for that
  interval, and `handleSubmit` guards against it. A new E2E test delays the
  22-byte read, attempts a programmatic click while pending, and confirms the
  old file is not submitted; the new ciphertext then auto-switches and opens.
- **N2 (L3 edge):** when the first of several dropped files was ciphertext,
  the auto-switch notice replaced the one-file notice. `extraNotice` is now
  threaded through `chooseFile` and the notices are combined. Covered by E2E;
  reviewer probe showed “Sealed file detected — switched to Decrypt. One file
  at a time — using the first one.”
- **N3 (docs):** crypto suite count corrected to 39 tests (58 across the three
  test files); README/QA counts corrected to 17 E2E tests.

The reviewer's **follow-up verification (task-8)** confirmed N1, N2 and N3
fixed, L3 fully fixed, **no open findings**, and the **Ship** verdict unchanged
(independently re-ran typecheck, 58/58 unit tests, 17/17 Playwright tests, and
targeted Chrome probes including delayed classification and tab/remove race
cases).

## Known limitations / not covered

- No formal third-party security audit has been performed. The subagent review
  is an extra code-reading and test pass, not a substitute for an external
  audit.
- Only Chrome 159 was exercised automatically. Firefox and Safari are not
  installed in this environment; the crypto implementation is portable, but
  those engines are unverified.
- Encryption is streamed through a Web Worker, but the encrypted result is
  assembled in memory and downloaded as a Blob. Very large files need enough
  browser memory.
- Passphrase decryption accepts declared scrypt work factors up to 18. A hostile
  file within that limit can still cost up to 256 MiB of transient memory; files
  above 18 are rejected before scrypt runs. Files from other tools using
  logN 19–20 (allowed by the upstream library) are intentionally not opened.
- The checked-in production URL (`https://waxwing.pages.dev`) remains a
  placeholder until `VITE_SITE_URL` is set by the maintainer. GitHub links
  default to `https://github.com/MingGH/postern` and can be overridden with
  `VITE_GITHUB_URL`.
- The app is not a service worker/PWA and does not hide file metadata (name,
  size, timestamps), as documented in the FAQ.
