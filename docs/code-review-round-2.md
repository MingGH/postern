# Waxwing — independent security & correctness review, round 2

Date: 2026-12-16 · Reviewer: independent second reviewer (read-only) · Task: `task-7`
Scope: `/Users/domina/Workspace/IdeaWorkspace/just-chat/postern` after the fixes for `docs/code-review.md` (M1, L1–L9).
Only file written by this review: `docs/code-review-round-2.md`. No source, test, config or asset was changed. Temporary probes lived in `/tmp/waxwing-probe2/`.

## Verdict

**Ship.** Every round-1 finding is verified fixed: M1 and L1, L2, L4–L9 fully, L3 for its reported repro with one narrow residual edge. No Critical, High or Medium issue remains. I found **two new Low, non-blocking issues** (a timing race in the new async file classifier, and the L3 one-file notice still being replaced by the auto-switch notice when the first of several dropped files is ciphertext) plus one stale doc count. None blocks launch; the stale-file race is worth a small follow-up patch.

> **Follow-up verification (task-8, appended below):** the lead fixed N1, N2 and N3; I independently re-verified all three. **N1, N2, N3 are Fixed-verified, L3 is now fully fixed, and no open findings remain.** Verdict unchanged: **Ship**.

## Round-1 findings — verification

| # | Status | Evidence (round-2, independent) |
| --- | --- | --- |
| **M1** | **Fixed — verified** | `src/lib/format.ts:54,62,86-95` (`AGE_HEADER_PREFIX_BYTES`, `MAX_DECRYPT_SCRYPT_LOG_N=18`, `maxScryptWorkFactor`); `src/workers/crypto.worker.ts:192-208` reads `file.slice(0,64 KiB).text()` and rejects `>18` before `addPassphrase`/`decrypt` (`:250-254`); typed code in `src/lib/crypto-worker-protocol.ts:81-82,91`, UI mapping `SealTool.tsx:107-108`, copy in `en.ts:106`/`zh.ts:108`. Probes through the real `runCryptoJob` open path: logN 19, 20, 999999, `020`, 400-digit value and LF+CRLF variant → `work-factor-too-high`, `started` false, 0 chunks, **0 ms**. Isolated logN-20-only process max RSS **192.0 MB vs 190.3 MB baseline (+1.7 MB)** (round 1 measured 1.08 GiB for the same header). Bypass attempts: scrypt stanza beyond 64 KiB behind a 70 KB first stanza → `invalid-file` 0 ms (age rejects "not the only one" before KDF); 70 KB salt → `invalid-file` 4 ms; two scrypt stanzas (17 + 20) → `work-factor-too-high`; double-space / tab / trailing-space / `+20` / `2e1` / `018` → `invalid-file`, 0–4 ms. Identity mode on a logN-20 header → `decrypt-failed` 1 ms (no `ScryptIdentity`, no KDF). No false rejection at the boundary: official Go `age` v1.4.0 fixture (`-> scrypt qNVuk2KSgvbM2C2I8pZyGg 18`) opened with `go-passphrase-test-2026` → `started,chunk,done`, 77 B byte-identical to expected; a fresh `age-encryption` logN-18 file (1024 B) also opened correctly; Waxwing logN-17 round-trip fine. In Chrome UI, the logN-18 fixture decrypted to the expected 77 bytes ("Opened and downloaded.", 1.85 s incl. UI). The regex covers every line age's parser can accept as `scrypt` (`argsLine.split(" ")`, `^[1-9][0-9]*$`, 22-char salt); all other forms are rejected by age before scrypt. |
| **L1** | **Fixed — verified** | `format.ts:68-75` `hasAgeV1Magic`; `SealTool.tsx:216-235` detects on content and only on Encrypt. E2E (`.age`-named plaintext encrypts as `archive.age.age`; ciphertext named `renamed.bin` auto-switches) passed. Independent Chrome probe: plain `alpha.txt` stays Encrypt; delayed-magic ciphertext still auto-switches. `.age`-named plaintext is now encryptable. |
| **L2** | **Fixed — verified** | `SealTool.tsx:147-151` `clearPassphraseInput`, called on auto-switch `:227`, manual `switchTab` `:200`, and key signal `:191`. E2E asserts decrypt field is empty after auto-switch. Independent Chrome probe: passphrase typed on Encrypt, click Decrypt, click Encrypt → both fields empty. |
| **L3** | **Partially fixed → Fixed after follow-up** (see end) | Normal case fixed: `handleDrop` `SealTool.tsx:243-256` calls `chooseFile` then `notify(oneFile)`; E2E two-plain-files drop passed and shows "One file at a time — using the first one.". **Residual edge (new N2):** when the *first* of several dropped files is ciphertext on Encrypt, `chooseFile`'s auto-switch `setNotice(autoDecrypt)` (`:228`) resolves after `notify` and replaces the one-file notice. Chrome probe (cipher.age + second.txt): notice = "Sealed file detected — switched to Decrypt.", no one-file notice. |
| **L4** | **Fixed — verified** | `App.tsx:45-54` (140 ms timeout: `#seal` scroll + `#seal-recipient.focus({preventScroll:true})`); `KeyStudioDialog.tsx:147-157` keeps Escape/close restore to opener. E2E (safety-CTA key → recipient focused; Escape → opener focused) passed. |
| **L5** | **Fixed — verified** | `KeyStudioDialog.tsx:92-103` resets `generationError/revealed/copied/copyFailed/saved/downloaded` on every `open` transition (+ existing key-change reset `:74-81`); timer cleared. E2E reopen test passed: masked, unchecked, "Use this public key" disabled. Code reading confirms no reveal/save state survives close. |
| **L6** | **Fixed — verified** | Encrypt submit uses `validatePassphrase` (`SealTool.tsx:439-454`, `crypto.ts:359-373`); decrypt keeps only the empty/whitespace check by design (`SealTool.tsx:472-479`, documented `docs/crypto.md:206-214`). E2E confirms `short` and `abc       ` are rejected before a job. Strength helper documented as not displayed (`docs/crypto.md:199-206`). Single validator, consistent with copy. |
| **L7** | **Fixed — verified** | `Footer.tsx:56-60` now uses `LOCALE_META[targetLocale].htmlLang` for both `hrefLang` and `lang`, matching `Header.tsx:35`. E2E EN/ZH footer link assertions (`href`, `hreflang`, `lang` = `zh-CN`/`en`) passed. |
| **L8** | **Fixed — verified** | `crypto.worker.ts:149-180`: only `no identity matched` and `invalid header HMAC` → `decrypt-failed`; everything else in the open phase → `invalid-file`. Chrome UI probes: truncated scrypt header → "This doesn’t look like a valid .age file…"; scrypt `not-a-number` → same; tampered header MAC → "Couldn’t open this file…". Unit tests for malformed scrypt stanza/corrupt version/MAC pass. |
| **L9** | **Fixed — verified** | `fileTypeUnsupported` exists only in old docs (no `src` reference). `download.ts:74-95` wraps fallback in `try/finally`; Chrome probe with Clipboard API removed + `execCommand` throwing showed the copy-failure notice and **0 textareas** left in the DOM. Worker comment now says worker-side buffering only (`crypto.worker.ts:348-350`). `worker.postMessage(start)` is inside `try/catch` (`SealTool.tsx:425-430`); initial worker construction is guarded too (`:324-331`). |

## New / residual issues

### N1 — Low · confidence high — Submitting while a newly selected file's magic check is pending encrypts the *previous* file
**Where:** `src/components/SealTool.tsx:216-235` (file is only replaced after `await hasAgeV1Magic`) and `:433-489` (`handleSubmit` acts on the still-current `file`); `startJob` bumps `selectionSeqRef` at `:315`, so the pending check's result is then discarded at `:225`/`:233`.
**Scenario:** On Encrypt, file A (`alpha.txt`) is selected and a passphrase is filled. The user picks file B (ciphertext `chosen-second.age`); before the async 22-byte read resolves, they press Encrypt. The job starts on A.
**Repro (Chrome, built app):** delay `Blob.prototype.text` for 22-byte blobs by 1500 ms, select `alpha.txt`, fill passphrase, select `chosen-second.age`, immediately click Encrypt. Result: download `alpha.txt.age` (age ciphertext, 215 B), success screen "Sealed and downloaded.", and B's selection is silently gone (tab stays Encrypt, file cleared after success). Control without Submit: delayed ciphertext worst-case still auto-switches. The window without artificial delay is the async `File.slice().text()` latency (normally ms), hence Low.
**Fix:** track a `detecting` state on selection start: clear the old `file` (or keep it but disable Submit), and guard `handleSubmit` until classification commits (or await the pending selection token). Do not leave the old file armed while the new selection is unresolved.

### N2 — Low (UX) · confidence high — L3 residual: multi-file drop whose first file is ciphertext loses the one-file notice
**Where:** `src/components/SealTool.tsx:224-230` (`setNotice(autoDecrypt)` after the await) vs `:243-256` (`notify(oneFile)` synchronously).
**Repro (Chrome, built app):** on Encrypt drop `cipher.age` + `second.txt` via `DataTransfer` on `.drop-shell` → tab switches to Decrypt, file `cipher.age`, notice "Sealed file detected — switched to Decrypt."; "One file at a time — using the first one." is never shown. Normal multi-file plain drop works (E2E + probe).
**Fix:** when `handleDrop` has >1 files and the first auto-switches, either combine the two messages or append the one-file sentence to the auto-switch notice (e.g. pass a `multiFile` flag into `chooseFile`).

### N3 — Informational · confidence high — stale test count in crypto docs
**Where:** `docs/crypto.md:581` says "The suite runs in ≈2 s (36 tests)"; `src/lib/crypto.test.ts` now has **39** tests (58 total with `format.test.ts` + parity). Update the count (and optionally mention the new format tests).

Advisory only (not findings, per brief): `pnpm lint` reports 4 React-Compiler warnings — 3× `set-state-in-effect` (`KeyStudioDialog.tsx:76`, `:93`; `SealTool.tsx:184`) and 1× `static-components` (`SealTool.tsx:700`) — 0 errors.

## Checks actually run (2026-12-16, from `postern`, supplied Node 24.22.3 / pnpm 11.28.5)

| Check | Command | Result |
| --- | --- | --- |
| Type check | `"$NODE" "$PNPM" run typecheck` | exit 0 |
| Unit tests | `"$NODE" "$PNPM" test` | **3 files, 58/58 passed** (1.72 s); crypto 39, format 10, parity 9 |
| Lint | `"$NODE" "$PNPM" lint` | **0 errors, 4 warnings** (34 files, 116 rules) |
| Build | `"$NODE" "$PNPM" run build` | exit 0; client + SSR + prerender `/` and `/zh/`; worker asset `crypto.worker-CV1i5W5k.js` (263.30 kB) |
| E2E | `E2E_PORT=4191 PLAYWRIGHT_CHANNEL=chrome "$NODE" "$PNPM" exec playwright test` | **16/16 passed** (25.7 s), Chrome headless, preview on 4191 (dev server on 5173 untouched) |
| M1 / boundary probes | temp Vitest config in `/tmp` loading the real worker/format modules; `/usr/bin/time -l` | results above: hostile 0 ms / +1.7 MB RSS; logN 18 and 17 valid files open correctly; malformed variants `invalid-file` |
| Browser probes | standalone Playwright Chrome script against a preview on 4193 | logN-18 fixture UI decrypt OK; L8 three error-copy cases; L2 manual tabs; L3 edge; P4b race; zh work-factor copy; clipboard fallback cleanup; no page errors |

No prior-claim relied on: `docs/qa-report.md` numbers for tests/build/E2E were reproduced, and its logN-18 manual claim was independently re-run (Node worker + Chrome UI) against the Go fixture `/private/tmp/waxwing-e2e/go-encrypted-pass.age` (verified header `-> scrypt … 18`; `age --version` = v1.4.0).

## What I inspected

All changed files in full: `src/workers/crypto.worker.ts`, `src/lib/format.ts`, `src/lib/format.test.ts`, `src/lib/crypto-worker-protocol.ts`, `src/lib/crypto.ts` (validation/strength), `src/lib/download.ts`, `src/components/SealTool.tsx`, `src/components/KeyStudioDialog.tsx`, `src/App.tsx`, `src/components/Footer.tsx`, `src/components/Header.tsx`, `src/i18n/en.ts`/`zh.ts` (+ parity test), `e2e/waxwing.spec.ts`, relevant parts of `src/lib/crypto.test.ts`, `docs/crypto.md`, `README.md`, `docs/qa-report.md`, plus `age-encryption` 0.3.1 `ScryptIdentity`/`parseHeader`/`Decrypter` source to compare the guard regex against the real parser. Re-ran the full check matrix above.

## Residual risks & test gaps

- **Accepted logN 18 cost:** a hostile or foreign file at the cap still costs 256 MiB and ~0.6 s worker time (~1.8 s in the UI); documented in `docs/crypto.md`/README and a deliberate interop trade-off. logN 19–20 files from other tools are now intentionally rejected.
- **No automated test for N1** (needs a delayed `Blob.text`) or for the N2 ciphertext-first multi-file drop; an E2E for a valid logN-18 file would also move the current manual/probe boundary check into CI. `maxScryptWorkFactor` unit tests don't cover leading zeros/CRLF/multi-stanza (probed here only).
- Focus-after-key relies on a 140 ms `setTimeout` (`App.tsx:48`), not cancelled on re-open; async clipboard copy can resolve after dialog close/reopen and set `copied`. Both are cosmetic/timing nits, not reproduced as failures.
- Unchanged known limits: main-thread Blob memory scales with file size; Firefox/Safari/mobile untested; Cloudflare `_headers` and real preview-edge behaviour unexercised; no third-party audit.

---

## Follow-up verification (task-8, 2026-12-16 ~14:20)

Delta re-check after the lead's fixes for the round-2 residuals. Only this report file was edited; source/tests inspected read-only. Fresh build assets were dated 14:12 (after `SealTool.tsx` 14:11 and the E2E spec 14:12), so the probes below ran against the fixed code.

**Status update:** **N1 Fixed-verified · N2 Fixed-verified · N3 Fixed-verified.** L3 is now fully fixed, so all round-1 findings M1 + L1–L9 are **Fixed-verified**; no open findings remain. Verdict unchanged: **Ship**.

| Item | Status | Evidence |
| --- | --- | --- |
| **N1** stale-file submit race | **Fixed — verified** | `SealTool.tsx:130,143,155-158` add `isClassifyingFile` + `pendingSelectionRef`; `chooseFile` sets both before `await hasAgeV1Magic` (`:234-238`), clears them on commit (`:247-248`) and every other state owner clears them: `switchTab` `:204-205`, `removeFile` `:218-219`, recipient-signal effect `:189-190`, `startJob` `:344-345`, `resetAfterSuccess` `:532-533`. Submit is disabled at `:1112` and `handleSubmit` returns early on a pending ref (`:466`). Independent Chrome probe (preview on 4195, real Go logN-18 ciphertext): with `Blob.prototype.text` delayed 1.5 s for 22-byte blobs and `alpha.txt` + passphrase armed, Submit was enabled before the new pick, **disabled immediately after choosing `chosen-second.age`**, and a programmatic `el.click()` produced **0 downloads / no success view** (previously `alpha.txt.age`). After resolution: Decrypt tab selected, `chosen-second.age` shown, passphrase cleared, Submit enabled, notice auto-switch; decrypting gave the expected 77 bytes. No stuck state: tab switch and Remove during pending both leave file null + Submit disabled and a later plain selection re-enables Submit; rapid A→B(ciphertext)→C(plain) ends on Encrypt with C.txt. 0 console/page errors. The new E2E (`e2e/waxwing.spec.ts:181-240`) covers the same path and passed. |
| **N2** multi-file ciphertext-first notice | **Fixed — verified** | `handleDrop` builds `extraNotice` (`:283-284`); `chooseFile` combines `${autoNotice} ${extraNotice}` when auto-switching (`:256-261`) and sets `extraNotice` alone otherwise (`:262-263`). Chrome probe with **real** Go ciphertext + `second.txt`: notice = "Sealed file detected — switched to Decrypt. One file at a time — using the first one."; plain two-file drop: "One file at a time — using the first one." only. E2E `:242-280` asserts both notices (its ciphertext is a magic-only stub; my probe used real ciphertext). |
| **N3** stale test counts | **Fixed — verified** | `docs/crypto.md:581` now "≈2 s (39 tests; 58 across crypto, format and i18n parity)" (crypto 39 + format 10 + parity 9 = 58, matches Vitest); `README.md:203` now 58 unit / 17 E2E; `docs/qa-report.md:13-14` consistent (17 tests, 26.4 s). No remaining "16 tests"/"36 tests" occurrences. |

**Checks re-run for this delta:** `pnpm run typecheck` → exit 0; `pnpm test` → **58/58** (3 files, 1.95 s); `E2E_PORT=4194 PLAYWRIGHT_CHANNEL=chrome … playwright test` → **17/17 passed** (31.9 s; includes the new classification test; a little slower than the lead's 26.4 s because my parallel Chrome probes were running); `pnpm lint` → 0 errors, 4 advisory warnings (unchanged). Independent Chrome delta probes: D1 N1, D2a/D2b N2, D3 tab-switch-during-pending, D4 remove-during-pending, D5 rapid A→B→C — all as expected, 0 page errors. Temp probes live in `/tmp/waxwing-probe2/` only.

**Residual / nits after fixes (non-findings):** while a replacement file is being classified the old file card stays visible with Submit disabled (acceptable transient; a "checking…" hint is optional polish); the combined Chinese notice joins the two sentences with a space (cosmetic). Test note: the N1 E2E necessarily delays `Blob.prototype.text`; the N2 E2E's ciphertext is a stub, so keep the real-ciphertext probe as a manual check. Everything else in the previous "Residual risks & test gaps" section still stands.
