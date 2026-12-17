# Waxwing — independent security & correctness review

> **Resolution note (lead, 2026-12-16):** all confirmed findings below (M1,
> L1–L9) were fixed after this snapshot; see `docs/qa-report.md` for the fix
> list and `docs/code-review-round-2.md` for independent re-verification. This
> report is kept verbatim for history; its line numbers describe the reviewed
> revision before those fixes.

Date: 2026-12-16 · Reviewer: independent review agent (read-only; did not author the project) · Task: `task-6`
Scope: `/Users/domina/Workspace/IdeaWorkspace/just-chat/postern` at the built state of 11:39–11:41.
Only file written by this review: `docs/code-review.md`. No source, test, config or asset was changed.

## Verdict

**Ship with fixes.** I found **no Critical or High** security vulnerability. The crypto boundary, recipient/identity policy, secret flow and the production CSP all held up under adversarial reading and targeted execution. One **Medium** availability-hardening issue (untrusted scrypt work factor up to 1 GiB in the worker) and a set of **Low** functional/UX/a11y issues should be fixed; none blocks a launch, but the Medium item is worth closing before or right after it.

Prior-test claims spot-checked: `pnpm test` → **52/52 passed**; Playwright E2E → **11/11 passed**; two production builds behaved correctly under an emulated copy of the `_headers` CSP in real Chrome. The Go-`age` interop claim was **not** re-run (no `age` binary in this environment).

---

## Findings (confirmed, prioritised)

### M1 — Medium · confidence high — A crafted `.age` passphrase header can force ~1 GiB allocation (and ~2.2 s CPU) in the crypto worker
**Where:** `src/workers/crypto.worker.ts:220-245` (passphrase decrypt adds the passphrase and calls `decrypter.decrypt()`), root cause in `node_modules/age-encryption/dist/recipients.js` (`ScryptIdentity.unwrapFileKey`, cap `logN > 20`), documented assumption in `docs/crypto.md:175-183`.

**Scenario / evidence:** Waxwing's "scrypt 2^17 = 128 MiB" choice is only enforced when *encrypting* (`setScryptWorkFactor(17)`). When *decrypting* a passphrase file, `age-encryption` obeys whatever `logN` the file's header declares, up to 20 (1 GiB), and runs scrypt **before** any authentication. I crafted a three-line header (`-> scrypt <salt> 20`, dummy body/MAC) and fed it to `new age.Decrypter().addPassphrase(...).decrypt(...)` in Node 24:

| header logN | result | wall time | max RSS |
| --- | --- | --- | --- |
| 17 | rejected `no identity matched…` | 279 ms | 202 MB |
| 20 | rejected `no identity matched…` | 2,219 ms | **1,129,267,200 bytes (~1.08 GiB)** |
| 21+ | rejected `scrypt work factor is too high` | 3 ms | small |

A sender can hand a victim a file named `invoice.age` that looks like an age file; when the victim types a passphrase to open it, the tab's worker allocates ~1 GiB and spins for seconds. On phones or memory-constrained tabs the worker can be OOM-killed or the tab reloaded; best case is a multi-second freeze and a misleading "check your passphrase" error. No confidentiality or integrity impact (the tag still fails; partial plaintext is never released).

**Suggested fix:** before `openDecryption` for `decrypt/passphrase`, read a small prefix (`file.slice(0, 512).text()`) and match `/^-> scrypt [A-Za-z0-9+/]+ (\d+)$/m` (the stanza is inside the header). Reject `logN > 18` with a new typed code (e.g. `work-factor-too-high`) and localized copy, or cap at 17 with a documented interop exception. 18 keeps compatibility with default `age` CLI files (256 MiB); 17 matches Waxwing's own output. Add unit tests for logN 19/20 rejection and document the decrypt-side cap in `docs/crypto.md`.

### L1 — Low · confidence high — A file whose name ends in `.age` can never be encrypted through the UI
**Where:** `src/components/SealTool.tsx:200-205` (auto-switch on selecting `.age`) and `:181-191` (`switchTab` clears `file`).

**Repro (verified in Chrome):** On Encrypt, choose/drop `archive.age` → app switches to Decrypt. Click the Encrypt tab → the file is cleared. Choose `archive.age` again → switches to Decrypt again. There is no UI path to encrypt a `.age` file, contradicting `dropEncryptHint: "Any file type"` / JSON-LD feature copy; renaming the file is the only workaround.

**Suggested fix:** decide by content, not name: read the first 22 bytes; only auto-switch when they equal `age-encryption.org/v1\n` (and ideally only on drop or when the opposite tab is active). At minimum, do not clear the selected file on `switchTab`, or offer an explicit "Keep on Encrypt" affordance. Add a regression E2E for encrypting a `.age`-named file.

### L2 — Low · confidence high — Auto-switch copies the encryption passphrase into the Decrypt field
**Where:** `src/components/SealTool.tsx:193-206`, shared state at `:126`, `notify`/`setNotice` at `:197-203`.

**Repro (verified):** On Encrypt type `enc-passphrase-12345`, drop a `.age` file. The app switches to Decrypt and the decrypt passphrase field is prefilled with `enc-passphrase-12345`. A user who then types only a filename change or hits Decrypt sends the passphrase they intended for a *new* encryption as the decrypt attempt; it also keeps a secret sitting in a form where it may not be expected.

**Suggested fix:** in the auto-switch branch call `setPassphrase('')` and `setShowPassphrase(false)` (or keep passphrase state per direction). Consider the same on manual tab switch (`switchTab`).

### L3 — Low · confidence high — "One file at a time" toast is silently discarded on multi-file drop
**Where:** `src/components/SealTool.tsx:214-224` (`notify(t('tool.toasts.oneFile'))` followed by `chooseFile(...)`, which calls `setNotice(null)` at `:198`).

**Repro (verified):** Drop two files (`one.txt`, `two.txt`) via a real `DataTransfer` on the dropzone. `one.txt` is selected, no notice and no error is shown — only the first file is taken, with no feedback.

**Suggested fix:** clear notice/error before the batch logic in `handleDrop`, or let `chooseFile` keep a `notice` set by the caller (pass a flag / set notice after `chooseFile` returns).

### L4 — Low (accessibility) · confidence high — After "Use this public key" from the KeySafety CTA, keyboard focus stays on the off-screen opener
**Where:** `src/App.tsx:45-51` (`handleUseRecipient` scrolls to `#seal`), `src/components/KeyStudioDialog.tsx:130-145` (`onCloseAutoFocus` always restores the opener).

**Repro (verified):** Load `/`, click "Make a hybrid key pair" in the KeySafety section, tick the confirm box, click "Use this public key". The page scrolls to the seal tool (`scrollY = 83`) with the recipient filled, but `document.activeElement` is still the "Make a hybrid key pair" button at `y = 2745`. A keyboard user's next Tab jumps back down the page, away from the form. (When opened from the in-tool "Generate key pair" button this is harmless because the opener sits beside the recipient field; Escape-to-opener is correct.)

**Suggested fix:** after a successful "Use key" from a trigger outside the tool, move focus to `#seal-recipient` (or the seal panel heading) after the dialog closes and the scroll begins; keep `onCloseAutoFocus` returning to the opener for Escape/close.

### L5 — Low (privacy nit) · confidence high — Key Studio's reveal/saved state survives closing and reopening the dialog
**Where:** `src/components/KeyStudioDialog.tsx:75-81` (resets only when `keys?.identity` changes) and `:89-91` (on close only clears `generationError`).

**Repro (verified):** Generate a pair, click "Reveal identity key" (input becomes `type=text`), press Escape, reopen "Generate key pair". The same key pair is shown with the identity input **already `type=text`** — no new reveal click. Likewise, after downloading and ticking the checkbox, close and reopen: the checkbox is still checked, "Downloaded. Now store it somewhere safe." is still shown, and "Use this public key" is enabled.

The saved/downloaded persistence is arguably intended ("same key pair, same confirmation"), but silently re-revealing a secret is not. **Fix:** on close (`!open`) reset `revealed`, `copied`, `copyFailed` (and, if the "Before you close this window" confirmation is meant per-dialog, `saved`/`downloaded` too); keep resetting all on key change.

### L6 — Low · confidence high — Passphrase policy is implemented twice and diverges; strength helpers are dead code, docs describe a UI meter that does not exist
**Where:** `src/components/SealTool.tsx:398-409` (empty check `trim()`, length check `Array.from(passphrase).length < 10`, no decrypt-side minimum), `src/lib/crypto.ts:206, 318-373` (`MIN_PASSPHRASE_LENGTH`, `estimatePassphraseStrength`, `validatePassphrase` — referenced only by tests), `docs/crypto.md:186-195`.

**Evidence:** `grep` shows no non-test use of `estimatePassphraseStrength`/`validatePassphrase`. The UI counts untrimmed code points with `Array.from`, while the helper requires `passphrase.trim().length >= 10`. So `"abc       "` (3 letters + 7 spaces) passes the Encrypt form as "at least 10 characters" and also passes the worker's whitespace-only check, while `validatePassphrase()` calls it `too-short`/weak. A 10-emoji passphrase is accepted by the UI but rejected by the helper. `docs/crypto.md` describes the heuristic as if it drives a UI strength meter. No exploit, but the "minimum 10 characters" promise and the documented helper do not match what ships.

**Fix:** pick one validator (`validatePassphrase` or an explicit shared function), use it in `handleSubmit` for both directions where relevant, and either wire `estimatePassphraseStrength` into a visible hint or mark the helpers as unused/remove them and correct `docs/crypto.md`. Also decide whether surrounding whitespace counts toward length.

### L7 — Low (SEO/a11y consistency) · confidence high — Footer language link advertises `hrefLang="zh"`, everything else uses `zh-CN`
**Where:** `src/components/Footer.tsx:56` (`hrefLang={targetLocale}`), compared with `src/components/Header.tsx:35` and all head/hreflang/sitemap entries (`zh-CN`). The footer link also has no `lang` attribute, unlike the header link.

**Impact:** minor inconsistency for crawlers/AT; not a functional bug. **Fix:** `hrefLang={LOCALE_META[targetLocale].htmlLang}` and add `lang={LOCALE_META[targetLocale].htmlLang}`.

### L8 — Low · confidence medium-high (code reading + age source) — Some malformed-header age errors are reported as "wrong passphrase / damaged" (`decrypt-failed`) instead of `invalid-file`
**Where:** `src/workers/crypto.worker.ts:142-182` (`classifyDecryptOpenError` matches a fixed list of message prefixes).

`age-encryption` can throw `cbor: unexpected EOF`, `cbor: expected …`, `cbor: unsupported argument encoding`, `invalid scrypt stanza`, `scrypt recipient is not the only one in the header`, `scrypt work factor is too high`, etc. from `parseHeader`/`unwrapFileKey` for a syntactically broken or hostile header. None match the regex, so they fall through to `decrypt-failed` ("Check your passphrase or identity key"). For example, a non-age file that starts with `age-encryption.org/v1\n` followed by truncated CBOR in a stanza body reports a key error. Not a security issue (no plaintext/secret leak; still rejected), and `docs/crypto.md:348-353` claims malformed header syntax maps to `invalid-file`. **Fix:** in the parse phase treat everything as `invalid-file` except the two credential cases (`no identity matched`, `invalid header HMAC`), or reject any error message not in an allow-list of credential/tag errors as `invalid-file`.

### L9 — Informational / minor code quality
- `tool.errors.fileTypeUnsupported` ("Please choose a regular file, not a folder.") is never referenced; `SealTool.tsx:195` only rejects an entry with no name/size/type, so a dropped folder is not actually detected (the key is dead copy). Either detect directories via `DataTransferItem.webkitGetAsEntry()` or drop the key.
- `src/lib/download.ts:68-81`: in the `execCommand('copy')` fallback, if `execCommand` throws, the hidden `<textarea>` containing the secret is never removed (`area.remove()` sits after it, outside `finally`). Wrap in `try/finally`.
- `SealTool.tsx:320` comment "This keeps memory bounded for large files" is only true inside the worker; the main thread keeps every chunk and builds a Blob. README/`docs/crypto.md` state this honestly, so it is a comment nit, not a hidden limitation.
- No reply from `worker.postMessage(start)` error handling: if it threw synchronously (not expected for a `File` + strings), phase would stay `processing` until Cancel.

---

## Open questions / claims not independently verified

- **Go `age` CLI interop** (QA report's manual checks against `age` v1.4.0, and FAQ's "age 1.3 or newer; 1.4+ recommended"): not re-run; no `age` binary is present here. The `age` v1.3.0 release notes (Dec 2025) confirm post-quantum recipients `age1pq1…` / `AGE-SECRET-KEY-PQ-1…` and `age-keygen -pq`, so the version statement looks right; the byte-level interop claim rests on the QA report. Also the hybrid recipient is 1,959 characters here, so the FAQ should not imply short keys.
- **Cloudflare Pages `_headers` preview rule** at `public/_headers:69` (`https://:version.:project.pages.dev/*` → `X-Robots-Tag: noindex`): I did not confirm that this exact placeholder syntax is honored by Pages at the edge (our tests used a local static server that applied the CSP manually). Likewise per-path `Cache-Control` selection (`/`, `/zh/`, `/assets/*`) and `_redirects` behavior were not exercised on Cloudflare. Verify once on a real preview deployment; it is not a code bug if it works, but it is unproven here.
- **Custom-domain env replacement**: `scripts/prerender.mjs` rewrites placeholders in `dist` text files and head/JSON-LD, but the checked build uses the default placeholder URL, so a non-default `VITE_SITE_URL` build was not exercised. The replacement logic looks correct (trailing slashes stripped; HTML escaped; JSON `<` → `\u003c`). A malformed URL containing `"` would fail `JSON.parse` at build time; an empty-string env var would produce relative canonicals — worth a quick CI build with a test domain.
- **Firefox/Safari** and real mobile devices with 128 MiB scrypt remain untested; only Chrome 159 was exercised here.

---

## What I checked and found sound

**Crypto boundary**
- `validateHybridRecipient` (`src/lib/crypto.ts:146-175`): only canonical lowercase or all-uppercase `age1pq1…` accepted; mixed-case rejected; whitespace/line-wrapping compacted; age's `Encrypter.addRecipient` validates bech32 checksum and the 1,216-byte X-Wing key; legacy `age1…`/`age1tag…` recipients rejected with `legacy-recipient`; worker re-validates independently before `addRecipient` (`crypto.worker.ts:193-201`), so the UI cannot be bypassed for downgrade.
- Key generation (`crypto.ts:49-62`): `generateHybridIdentity()` only (never legacy `generateIdentity`), recipient derived via `identityToRecipient`, defensive prefix assertions. Verified live: `age1pq1…` public key of 1,959 chars, identity file containing `AGE-SECRET-KEY-PQ-1…`, ciphertext header containing `mlkem768x25519`.
- `extractIdentities` (`crypto.ts:74-120`): 58-char data+checksum token, age parser validation, uppercase normalisation, dedupe, hybrid-first ordering; legacy identities accepted for decrypt only. Worker normalises identities again (`:116-122`, `:227-235`).
- Passphrase generation (`crypto.ts:224-257`): `getRandomValues` with rejection sampling above the biased tail, no modulo bias; 7,776 unique EFF words validated at module load and by test; 6 words ≈ 77.55 bits. Work factor 17 is set on encrypt and recorded in the header (asserted by unit test and header regex).
- Secret handling: no `fetch`/XHR/WebSocket/`sendBeacon`, `localStorage`/`sessionStorage`/IndexedDB/cookies, or `console.*` anywhere in `src` (grep). Passphrases are not trimmed end-to-end. Worker→main messages carry only metadata/bytes; unit tests assert the passphrase/identity never appears in outbound messages. Passphrase cleared from React state on success; identity is deliberately kept in session state for re-use (masked) and is only claimed to live in the tab.
- Worker protocol & failure ordering (`src/workers/crypto.worker.ts`): `started` only after the output stream exists and `stream.size()` is read; one chunk in flight with ack-gated pull; buffer transfer with copy fallback for subarray views; `error` is terminal and `done` is never sent after it; malformed jobs/unknown types → `unknown`; payload tamper/truncation → `decrypt-failed` with no `done` (no unauthenticated plaintext emitted); scrypt wrong passphrase and wrong identity fail before `started`; malformed-header HMAC → `decrypt-failed`; no `console` logging of job data.
- Main-thread job lifecycle (`SealTool.tsx:275-392`): `isCurrent()` compares the worker identity so stale/terminated workers' messages are ignored; `stopWorker()`/terminate on cancel, tab/signal switches, success and error; chunks are discarded on error; success URL revoked on state change/unmount; `onerror`/`onmessageerror` mapped to localized errors.

**CSP & production build (executed, not just read)**
- Served `dist/` from a local Node static server with the **exact CSP string** from `public/_headers:27` and drove it in headless Google Chrome (Playwright 1.66). Ran in one session: passphrase encrypt → download `.age` → passphrase decrypt → byte-identical; key generation in Key Studio → download identity → confirm → use recipient → hybrid encrypt (`mlkem768x25519` header) → session-identity decrypt → byte-identical. Result: **0 `securitypolicyviolation` events**, 0 console warnings/errors, 0 page errors, 0 failed requests, 0 foreign-origin requests (only `127.0.0.1:4199` + `blob:`). The inline JSON-LD data block, React inline style attributes, same-origin module Worker and local fonts all load under `script-src 'self'` without `'unsafe-inline'` for scripts.
- Built worker is a single same-origin `/assets/crypto.worker-CTQDOH3Z.js` (263 KB), referenced by the main bundle via `new Worker(new URL(...))`; no `WebAssembly`, `eval`, `new Function` or dynamic `import()` in the worker or age-encryption bundle, so no `wasm-unsafe-eval` need.

**Static / SEO / prerender**
- Both `dist/index.html` and `dist/zh/index.html`: `lang` correct (`en` / `zh-CN`); unique title/description; self-referencing canonical; hreflang set `en` / `zh-CN` / `x-default`; `og:url`/`og:image`/`og:locale` per locale (`og-image-zh.png` for zh); exactly one `application/ld+json` block each, valid JSON, 6-node graph (Organization, WebSite, SoftwareApplication, WebPage, HowTo, FAQPage) with locale-specific WebPage URL/`inLanguage`/FAQ; no leftover `seo:head` placeholder problem (markers remain only as comments); no inline executable scripts.
- `sitemap.xml` valid XML (both URLs + alternates); `robots.txt` valid groups + sitemap; `site.webmanifest` valid JSON with icons present; `og-image.png`/`og-image-zh.png` 1200×630, icons 192/512/180, favicons present. Prerender script escapes HTML, JSON.stringify→`<` escaping for JSON-LD, and rewrites the copied text files.
- Head placeholder block in `index.html` is replaced during `pnpm build`; `build:client` alone would leave placeholder head (documented build command is `pnpm build`).

**Tests actually run here**

| Check | Command | Result |
| --- | --- | --- |
| Unit tests | `"$NODE" "$PNPM" test` (from `postern`, with the provided XDG env) | **3 files, 52 tests passed** (1.85 s) |
| Playwright E2E | `E2E_PORT=4189 PLAYWRIGHT_CHANNEL=chrome "$NODE" "$PNPM" exec playwright test` | **11 passed** (17.4 s), single worker, preview on 4189 |
| CSP browser probe | inline `node --input-type=module` script: Node HTTP server for `dist` + exact `_headers` CSP + Playwright Chrome on `127.0.0.1:4199` | all flows passed; 0 violations / 0 console errors / 0 foreign requests |
| UI probes | same local server + Playwright Chrome (selectors/state assertions for L1–L5) | confirmed repros listed above |
| scrypt work-factor probe | temp `/tmp` script with `age-encryption` Decrypter and crafted 3-line header, `/usr/bin/time -l` | logN 17: 279 ms / 202 MB; logN 20: 2,219 ms / 1.08 GiB; logN 21: rejected in 3 ms |
| Static validation | `python3` XML/JSON/PNG header parsing; `node` parse of `dist` head and JSON-LD | valid; details above |

Not run: `pnpm run build` (the checked `dist` was used), Go-`age` interop, Firefox/Safari, Cloudflare edge behaviour.

---

## Residual risks & test gaps

- **Main-thread memory scales with file size.** The worker's ack backpressure only bounds worker-side buffering; `SealTool` accumulates every chunk in `chunks` and then materialises a `Blob`, so a large file needs at least plaintext+ciphertext in memory (plus ~128 MiB for scrypt). Acknowledged in README and `docs/crypto.md`; the JSON-LD "streaming for large files" wording is fair only with that caveat. There is no size limit/warning other than a one-line note above 100 MB.
- **No E2E coverage for:** Cancel mid-job, worker crash/module-load failure, tampered/truncated files from the UI, bad download handling, `.age`-named file encryption, multi-file drop, key-dialog reopen state, or the KeySafety-CTA focus path. Unit tests cover the worker protocol and error ordering well but not the main-thread handlers.
- **Secret lifetime:** JS strings cannot be zeroised; identities remain in React state and the (masked) textarea for the tab's life, copied secrets remain on the clipboard, and reveal state can persist across dialog reopen (L5). Browser password managers may offer to save passphrases (`autoComplete="new-password"`/`"current-password"`); that is browser-side storage outside Waxwing's claims.
- **`download` attribute filename sanitisation** is delegated to the browser; no explicit stripping of path separators or control characters (input names come from the OS file picker, so low risk).
- **CSP was verified against a local emulation** of `_headers`; a header typo or Cloudflare parsing difference at the edge would not have been caught by the existing E2E suite, which runs on `vite preview` without those headers.
- **Scrypt memory on mobile** (128 MiB for Waxwing-created passphrase files, up to 1 GiB for hostile headers, see M1) is the main robustness caveat; a decrypt-side logN cap is cheap insurance.
- No independent third-party audit, no formal verification of `age-encryption` 0.3.1 / `@noble/*` dependencies; review relies on that library's API and documented behaviour.
