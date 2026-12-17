# Waxwing crypto engine

Waxwing seals and opens files entirely in the browser. This document describes the
crypto engine behind the UI: the algorithms, the threat model, key handling, the
Web Worker message protocol, exact sizes, and what the format does *not* protect.

The engine is deliberately thin: it wraps [`age-encryption`](https://www.npmjs.com/package/age-encryption)
**0.3.1** (the official TypeScript implementation of the age format) and uses the
browser's `crypto.getRandomValues` for passphrase sampling. There is no custom
cryptography in this repository.

| File | Role |
| --- | --- |
| `src/lib/crypto.ts` | Pure helpers: hybrid key generation, identity extraction, recipient validation, EFF diceware passphrases, strength/validation helpers. |
| `src/lib/crypto-worker-protocol.ts` | Typed message shapes shared by the main thread and the worker (`CryptoJob`, `MainToWorkerMessage`, `WorkerToMainMessage`, `CryptoErrorCode`, …). |
| `src/workers/crypto.worker.ts` | Module Web Worker: builds an `age.Encrypter` / `age.Decrypter`, streams `file.stream()` through age, and pumps output chunks with ack-based backpressure. Exports `createCryptoWorkerRuntime` / `runCryptoJob` for tests. |
| `src/lib/crypto.test.ts` | Vitest suite (Node environment) covering all of the above, including the real worker state machine. |
| `src/data/eff_large_wordlist.txt` | EFF large wordlist (7,776 words) used by `generatePassphrase`. |
| `docs/crypto.md` | This document. |

---

## 1. Threat model

### What Waxwing tries to protect

- **File contents at rest and in transit.** A `.age` file can be stored on a USB
  stick, in cloud storage, in an email attachment, or in a git repository without
  exposing its contents to someone who only has the ciphertext.
- **Confidentiality against a future quantum adversary (hybrid mode).** Public-key
  mode uses the X-Wing hybrid KEM: ML-KEM-768 **and** X25519 protect the same file
  key. Breaking the file requires breaking both. A classical attacker who records
  ciphertext today ("harvest now, decrypt later") still faces ML-KEM-768; a
  quantum attacker still faces X25519.
- **Integrity of the ciphertext.** age v1 authenticates the header (HMAC-SHA-256)
  and every payload chunk (ChaCha20-Poly1305). Modified, truncated, or corrupted
  files fail with an error instead of producing unauthenticated plaintext.
- **Offline passphrase guessing in passphrase mode.** scrypt with work factor
  2^17 (128 MiB) makes each guess expensive in memory and time. Security then
  rests on the passphrase's entropy — the default 6-word EFF passphrase has
  ≈77.5 bits.

### What Waxwing does not protect

- **Metadata.** age encrypts file *contents* only. Filenames, file sizes (the
  ciphertext size reveals the approximate plaintext size), timestamps, the `.age`
  extension, the fact that a file was encrypted, browser history, and network
  metadata are not encrypted. Waxwing names the download `<original>.age`, which
  itself carries the original filename; rename it if that matters.
- **Sender authenticity.** age is not a signature scheme. Anyone who has your
  public recipient key can produce a file that decrypts with your identity key.
  A successful decrypt proves the file was encrypted to your key, not *who*
  encrypted it. Verify the source of files out of band if that matters.
- **A compromised endpoint.** A malicious browser extension, XSS, a compromised
  operating system, a keylogger, a screen recorder, or malware can read
  plaintext, passphrases, and identity keys while they are in the tab. The Worker
  boundary is for responsiveness and clean separation, not a security boundary
  against code running in the same origin. Use a trustworthy device and browser.
- **Key loss.** No accounts, no server, no escrow, no recovery. If the
  passphrase or identity key is lost, the file cannot be recovered by anyone,
  including the Waxwing authors. There is no "reset password" flow.
- **Weak secrets.** A short, reused, or dictionary passphrase can be guessed
  offline. scrypt raises the cost per guess; it does not create entropy. Likewise,
  if the identity key is stored next to the ciphertext, encryption buys little.
- **Recipient key substitution.** If an attacker can replace the recipient key
  you paste with their own, they can read files you encrypt. Obtain public keys
  through an authentic channel and compare fingerprints out of band.
- **Other implementation, platform and side-channel risks.** Compromise of the
  `age-encryption` package or its dependencies (`@noble/*`, `@scure/base`), a
  browser bug, memory forensics, swap/hibernation files, clipboard sniffing,
  timing/power side channels, or denial of service are out of scope. The
  implementation has not been independently audited; do not describe it as
  "unbreakable", "military grade", or "certified".
- **The plaintext on your own device.** The original file, the decrypted
  download, and browser-managed copies remain on your filesystem. Waxwing does
  not wipe, shred, or sandbox them.
- **Very large files and browser memory.** The worker streams with bounded
  memory, but the main thread (UI) collects output chunks into a `Blob` before
  triggering the download, so main-thread memory grows with the file size.
  Passphrase mode also needs ~128 MiB of transient memory for Waxwing-created
  scrypt 17 files. On memory-constrained devices, very large files may fail.
- **Memory-exhaustion files in passphrase mode.** A passphrase `.age` file
  declares its own scrypt work factor. Waxwing rejects headers above `logN` 18
  before running the KDF (see §2.3), but an accepted hostile file can still
  request 18, forcing up to 256 MiB of transient memory and significant CPU
  before the wrapped key is authenticated. That is an availability cost, not a
  confidentiality break; treat unknown `.age` files cautiously on
  memory-constrained devices. A header above 18 is rejected without running
  scrypt.

### Trust assumptions

The crypto runs in the page served from the site's origin. You must trust:

1. the served JavaScript (static hosting, TLS, and the supply chain of the
   build), and
2. the `age-encryption` 0.3.1 package and its audited-by-reputation dependencies
   (`@noble/ciphers`, `@noble/curves`, `@noble/hashes`, `@noble/post-quantum`,
   `@scure/base`), and
3. the browser's Web Crypto and Streams implementations.

There is no backend, no upload endpoint, and no analytics in the app; the worker
makes no network requests. That reduces exposure, but it does not make the
browser a trusted environment if the page itself is compromised.

---

## 2. Algorithms

### 2.1 age v1 file format

Waxwing emits standard binary age v1 files (no ASCII armor). The layout is:

```
age-encryption.org/v1
-> <recipient stanza type> <arguments…>
<base64 body, 48 chars per line>
--- <base64 header MAC>
<16-byte payload nonce>
<encrypted payload chunks: ciphertext ‖ 16-byte Poly1305 tag>…
```

- **File key:** 16 random bytes (`randomBytes(16)`), fresh for every file.
- **Header MAC:** HMAC-SHA-256 over the header up to `---`, keyed with
  `HKDF-SHA-256(fileKey, info="header")` (32-byte key). Verified before decrypting
  the payload. Tampering with the header is detected here.
- **Payload key:** `HKDF-SHA-256(ikm=fileKey, salt=16-byte nonce, info="payload")`
  → 32-byte key.
- **Payload encryption:** the age STREAM construction over ChaCha20-Poly1305
  (RFC 8439), 64 KiB plaintext chunks (`65,536` bytes). The 12-byte nonce is an
  11-byte big-endian chunk counter followed by a one-byte final-chunk flag (0
  for regular chunks, 1 for the last chunk). Every chunk carries a 16-byte
  Poly1305 authentication tag. A chunk that fails authentication aborts the
  stream — no unauthenticated plaintext is emitted.
- **Empty plaintext:** still produces one final chunk consisting of only the
  16-byte tag.

age v1 is the format produced by the reference [`age`](https://age-encryption.org)
CLI and other implementations, which is what makes Waxwing files portable (see
§7).

### 2.2 Hybrid public-key mode — X-Wing (`mlkem768x25519`)

Waxwing's default "Hybrid key" mode uses age's post-quantum hybrid recipient type,
introduced in age 1.3.0 and specified in the [C2SP age
specification](https://c2sp.org/age#the-mlkem768-x25519-ie-x-wing-hybrid-post-quantum-recipient-type):

- **KEM:** X-Wing — ML-KEM-768 (FIPS 203) combined with X25519.
- **Key generation** (`generateHybridKeyPair`, `src/lib/crypto.ts`): calls
  `age.generateHybridIdentity()` (which generates 32 random bytes as the seed) and
  derives the recipient with `age.identityToRecipient(identity)`. It deliberately
  uses only the hybrid generator; `age-encryption` 0.3.1's legacy X25519 key
  generator is never called for new key pairs.
  - Identity: `AGE-SECRET-KEY-PQ-1…`, 32-byte seed, bech32, 77 characters.
  - Recipient: `age1pq1…`, 1,216-byte X-Wing public key (ML-KEM-768 encapsulation
    key ‖ X25519 public key), bech32, 1,959 characters.
- **Encryption:** for each file, the hybrid recipient stanza is
  `-> mlkem768x25519 <base64(1,120-byte encapsulated key)>` with a 32-byte wrapped
  file key as body. The KEM shared secret is run through an HPKE-style key
  schedule (HKDF-SHA-256 with label `age-encryption.org/mlkem768x25519`, KEM ID
  `0x647a`, AEAD ChaCha20-Poly1305) to derive a 32-byte key and 12-byte nonce that
  wrap the 16-byte file key.
  - Encapsulated key size: 1,120 bytes (ML-KEM-768 ciphertext 1,088 + X25519
    ephemeral share 32).
  - Wrapped file key: 32 bytes (16-byte key + 16-byte tag).
- **Decryption:** `age.Decrypter.addIdentity()` accepts
  `AGE-SECRET-KEY-PQ-1…` identities; the matching recipient's stanza is found in
  the header and the file key is unwrapped. All supplied identities are tried in
  order; hybrid identities are ordered first.

**Why hybrid?** The file key is protected by both KEMs; both would have to fail
to recover it. Symmetric payload encryption (ChaCha20-Poly1305 with 256-bit keys)
is not known to be broken by quantum computers (Grover gives at best a quadratic
speed-up; a 256-bit key still has ~128-bit quantum security).

### 2.3 Passphrase mode — scrypt + STREAM

- **KDF:** scrypt, `N = 2^17` (131,072), `r = 8`, `p = 1`, `dkLen = 32`; 16-byte
  random salt; the KDF input is the label `age-encryption.org/v1/scrypt` followed
  by the salt. Memory cost: `128 · N · r = 128 MiB`.
- The stanza is `-> scrypt <base64(16-byte salt)> 17`; the 32-byte wrapped file
  key is the stanza body.
- **Why work factor 17?** `age-encryption`'s default is 18 (256 MiB), which is
  unfriendly to phones and low-memory browsers. `setScryptWorkFactor(17)` (called
  by the worker for every `encrypt/passphrase` job) halves memory to 128 MiB
  while still imposing a substantial per-guess cost on an offline attacker.
  Decryption accepts `logN` up to **18** (256 MiB), so default passphrase files
  from current age tools still decrypt; Waxwing's own passphrase files always
  record 17. Before calling age, the worker reads only the first 64 KiB of a
  `decrypt/passphrase` file, finds any `-> scrypt <salt> <logN>` stanza, and
  rejects a value above 18 with `work-factor-too-high`. This happens before the
  KDF, so a hostile header cannot force the library's 19–20 allocations
  (512 MiB–1 GiB). A valid passphrase file's scrypt stanza is its only stanza
  and therefore lies within that prefix; malformed or longer headers are left
  for age to reject before it runs scrypt. Work factor 17 does not compensate
  for a weak passphrase: use the generator.
- **Passphrase generation:** `generatePassphrase(words = 6)` samples `words`
  words independently from the EFF *large* wordlist (7,776 words) with
  `crypto.getRandomValues` and rejection sampling (no modulo bias). Default 6
  words → `6 × log2(7776) ≈ 77.55 bits`. The UI's "Suggest one" uses 6 words.
  Words are joined with single spaces and may repeat (independent dice rolls).
- **Strength heuristic** (`estimatePassphraseStrength`): recognises EFF diceware
  phrases (all words in the list) and scores by word count: 3 words ≈38.8 bits
  (weak), 4 ≈51.7 (fair), 5 ≈64.6 (good), 6 ≈77.5 (strong). Everything else gets
  a character-pool estimate. It is an exported helper with tests; the UI does
  not currently display a strength meter.
- **Validation** (`validatePassphrase`): the single UI policy, used before an
  encrypt job starts. Empty/whitespace-only → `empty`; fewer than 10 characters
  after trimming leading/trailing whitespace (`passphrase.trim().length < 10`)
  → `too-short`; otherwise `ok`. A value such as `"abc       "` is therefore
  rejected even though its raw length is 10. The worker still rejects only
  empty/whitespace passphrases (`empty-passphrase`) and does not enforce a
  length policy, so decryption keeps working for previously created files with
  shorter passphrases. The passphrase is never trimmed before encryption or
  decryption.

### 2.4 Legacy X25519

`age-encryption` 0.3.1 also supports legacy X25519 recipients (`age1…`,
`AGE-SECRET-KEY-1…`). Waxwing's policy:

- **Encryption to legacy recipients is rejected** by `validateHybridRecipient`
  with reason `legacy-recipient` (worker error code `invalid-recipient`). New
  files are always post-quantum hybrid when using public-key mode.
- **Decryption with legacy identities is accepted** (`extractIdentities` finds
  both `AGE-SECRET-KEY-PQ-1…` and `AGE-SECRET-KEY-1…`; the worker adds every
  identity), so existing `age` files can be opened. Tag recipients
  (`age1tag…`/`age1tagpq…`) are rejected by the validator because they do not
  start with `age1pq1`.
- Hybrid identities are ordered before legacy ones, and all identities are tried.

### 2.5 Randomness

- All randomness comes from the platform CSPRNG via `crypto.getRandomValues`
  (Web Crypto): `age-encryption`'s `randomBytes` for file keys, nonces, salts and
  key seeds, and directly in `generatePassphrase` for unbiased word sampling.
- Word sampling rejects values above the largest multiple of 7,776 below 2^32
  (4,294,964,736), then reduces modulo 7,776. Every word has probability exactly
  1/7,776; no modulo bias.
- No custom PRNG, no `Math.random` for secrets.

---

## 3. Key and secret handling

- **Where secrets live:** the hybrid identity and passphrase exist in React state
  on the main thread while the tab is open and are sent to the crypto worker only
  as part of the `start` job message. The worker holds them in local variables for
  the duration of the job and then drops them.
- **No persistence, no logging, no network.** The engine never writes passphrases
  or identities to `localStorage`, `sessionStorage`, IndexedDB, cookies, URLs, or
  `console`. Worker → main messages contain only `started`/`chunk`/`done`/`error`
  metadata and ciphertext/plaintext bytes; a test asserts the identity/passphrase
  never appears in outbound messages.
- **Identity files:** the UI offers a download of `waxwing-identity.txt` (identity
  file text with the public recipient and creation comments) and lets the user import
  it later. Saving it is the user's responsibility. Waxwing keeps no copy; reload
  or closing the tab discards the session key pair unless the user saved it.
- **Clipboard:** "Copy" actions put the identity key/passphrase on the system
  clipboard, where other apps can read it. The UI asks the user to store the
  identity in a password manager and warns before closing the dialog; prefer the
  downloaded identity file for long-term storage.
- **Passwords in the UI:** passphrases are sent exactly as typed (not trimmed).
  Empty or whitespace-only passphrases are rejected with `empty-passphrase`.
- **No recovery:** there is no server, no master key, no escrow. Lost identity
  key or passphrase = lost data.

---

## 4. Worker protocol

Defined and typed in `src/lib/crypto-worker-protocol.ts`. One Worker is created
per job and terminated afterwards. All messages are plain structured-cloneable
objects; chunk buffers are `ArrayBuffer`s **transferred** (zero-copy) from the
worker to the main thread.

### 4.1 Jobs (`CryptoJob`)

Discriminated by `job.type`:

| `job.type` | Payload fields | Behaviour |
| --- | --- | --- |
| `encrypt/passphrase` | `file: File`, `passphrase: string` | `Encrypter.setPassphrase(passphrase)`; `setScryptWorkFactor(17)`; `encrypt(file.stream())` |
| `encrypt/hybrid` | `file: File`, `recipient: string` | `validateHybridRecipient` → `Encrypter.addRecipient(recipient)`; `encrypt(file.stream())` |
| `decrypt/passphrase` | `file: File`, `passphrase: string` | `Decrypter.addPassphrase(passphrase)`; `decrypt(file.stream())` |
| `decrypt/identity` | `file: File`, `identities: string[]` | `extractIdentities` each entry, `Decrypter.addIdentity` each (hybrid first); `decrypt(file.stream())` |

The main thread creates the worker with:

```ts
new Worker(new URL('../workers/crypto.worker.ts', import.meta.url), { type: 'module' })
```

### 4.2 Messages

Main → worker (`MainToWorkerMessage`):

```ts
{ type: 'start', jobId: string, job: CryptoJob }
{ type: 'ack', jobId: string, sequence: number }   // sequence is zero-based
```

Worker → main (`WorkerToMainMessage`):

```ts
{ type: 'started', jobId: string, totalBytes: number }
{ type: 'chunk', jobId: string, sequence: number, buffer: ArrayBuffer } // buffer transferred
{ type: 'done', jobId: string }
{ type: 'error', jobId: string, code: CryptoErrorCode, message: string }
```

`jobId` is chosen by the main thread and echoed on every reply. `totalBytes` is
the expected **output** size — ciphertext bytes for encrypt jobs, plaintext bytes
for decrypt jobs — computed with `output.size(file.size)` *before* reading any
output. `sequence` is a contiguous zero-based chunk index. A chunk's `buffer` is
transferred, so it is detached in the worker and owned by the main thread.

### 4.3 Flow and backpressure

```
main                                   worker
 |  {type:'start', jobId, job}  ----->  validate inputs
 |                                       create Encrypter/Decrypter
 |                                       stream = await encrypt/decrypt(file.stream())
 |                                       totalBytes = stream.size(file.size)
 |  <-----  {type:'started', totalBytes}
 |                                         read chunk 0 from output stream
 |  <-----  {type:'chunk', sequence:0, buffer}   (buffer transferred)
 |  ...consume chunk 0 (append to Blob / writer)
 |  ------------------------ ack 0 ----->
 |                                         read chunk 1 …
 |  <-----  {type:'chunk', sequence:1, buffer}
 |  ------------------------ ack 1 ----->
 |                                        ...
 |  <-----  {type:'done', jobId}         after reader reports done
 |  worker.terminate()
```

The worker **waits for the `ack` of chunk N before pulling chunk N+1** from the
output stream (at most one chunk in flight). That bounds worker memory for large
files. The main thread must ack promptly after taking ownership of the chunk;
delaying an ack pauses the job (and is exactly how the backpressure test proves
the handshake: with chunk 0 un-acked for 30 ms, no second chunk arrives). Chunk
N+1 is never sent until chunk N has been acknowledged.

`totalBytes` is the authoritative expected output size. A correct run satisfies
`sum(chunk.byteLength) === totalBytes`; the tests assert this. For empty
plaintext, `totalBytes` is 0 and the worker sends one zero-length chunk (age's
decrypt stream emits a final empty chunk) which must still be acked.

### 4.4 Failure ordering and error codes

- **Before `started`:** validation errors (`invalid-recipient`, `invalid-identity`,
  `empty-passphrase`, `invalid-file`, `work-factor-too-high`), wrong passphrase /
  wrong identity, and header parsing failures. All of these are detected while
  the age header is parsed/unwrapped. The worker sends only `{type:'error'}` —
  no `started`, no `done`. Only `no identity matched` and `invalid header HMAC`
  map to `decrypt-failed` at this stage; any other error from the open phase
  (bad version, malformed stanza/CBOR, invalid or excessive scrypt stanza, etc.)
  is `invalid-file`.
- **After `started`:** failures while reading/authenticating the payload (e.g.
  tampered or truncated ciphertext) arrive as `{type:'error'}` after the chunks
  already delivered. No `done` is sent, and no unauthenticated plaintext is
  emitted (age's STREAM decryptor buffers each chunk until its tag verifies).
- `error` is terminal. On success the last message is `done`. A job never emits
  both `error` and `done`.
- No `cancel` message exists: the main thread cancels by calling
  `worker.terminate()` (the UI does this), which stops the job immediately.

`CryptoErrorCode` (`CRYPTO_ERROR_CODES` is exported as a const array):

| Code | Meaning |
| --- | --- |
| `invalid-recipient` | Recipient empty, malformed, or not an `age1pq1…` hybrid recipient. Legacy `age1…` / tag recipients are rejected with this code (the validator's reason distinguishes `empty`, `legacy-recipient`, `invalid-recipient`). |
| `invalid-identity` | No usable `AGE-SECRET-KEY-…` identity was supplied (empty array, placeholder, malformed checksum, etc.). |
| `decrypt-failed` | Wrong passphrase or identity (`no identity matched`), header MAC failure (`invalid header HMAC`), or payload authentication failure (`invalid tag`) — i.e. wrong key or tampered/corrupted/truncated ciphertext. |
| `invalid-file` | Missing/unreadable file object, empty ciphertext, non-age bytes (bad version line), malformed header/CBOR/stanza syntax, an invalid scrypt stanza, or an impossible ciphertext size. Any open-phase error other than credential mismatch/header-MAC failure is treated this way. |
| `work-factor-too-high` | A passphrase file declares scrypt `logN` > 18; rejected from the 64 KiB header pre-check before scrypt runs. |
| `empty-passphrase` | Passphrase is not a string, empty, or whitespace-only. |
| `unknown` | Anything unexpected (malformed job object, internal error). |

`message` is an English diagnostic for logs/debugging; localized UI copy should
be selected from `code` (the SealTool maps codes to `tool.errors.*` keys). Error
messages never contain the passphrase or identity, and outbound messages never
echo them.

Exported helper types: `CryptoJobType`, `EncryptPassphraseJob`,
`EncryptHybridJob`, `DecryptPassphraseJob`, `DecryptIdentityJob`, `CryptoJob`,
`StartMessage`, `AckMessage`, `MainToWorkerMessage`, `StartedMessage`,
`ChunkMessage`, `DoneMessage`, `ErrorMessage`, `WorkerToMainMessage`,
`CryptoErrorCode`, plus `CryptoWorkerInboundMessage` / `CryptoWorkerOutboundMessage`
/ `CryptoWorkerRequest` / `CryptoWorkerResponse` aliases.

### 4.5 Testable runtime

`src/workers/crypto.worker.ts` exports:

- `runCryptoJob(job, context)` — runs one job against a transport
  (`{jobId, post, waitForAck}`); never rejects, reports failures as `error`.
- `createCryptoWorkerRuntime(postMessage)` — the `start`/`ack` state machine,
  including early-ack tolerance; returns `{handleMessage, whenIdle}`.
- The module-worker bootstrap runs only when `postMessage` is a function and
  `document` is undefined. Importing the module in Node tests or on the main
  thread is inert.

`crypto.test.ts` drives the real runtime with a fake main-thread transport, so
the same code that runs in the browser is exercised in Node.

---

## 5. Sizes and overhead

Measured with `age-encryption` 0.3.1 (single recipient; sizes include header
line endings and MAC):

| Component | Size |
| --- | --- |
| Hybrid (`mlkem768x25519`) header | **1,627 bytes** |
| Passphrase (`scrypt … 17`) header | **150 bytes** |
| Payload nonce | 16 bytes |
| Payload overhead per chunk | 16 bytes (Poly1305 tag) |
| Plaintext chunk size | 65,536 bytes (64 KiB); final chunk ≤ 64 KiB |
| File key | 16 bytes |
| Header MAC | 32 bytes |
| Hybrid recipient stanza arguments | `mlkem768x25519` + 1,494-char base64 encapsulated key (1,120 bytes) |
| Hybrid identity / recipient | 77 chars / 1,959 chars (32-byte seed / 1,216-byte public key) |
| Legacy identity / recipient | 74 chars / 62 chars (32-byte keys) |

Total ciphertext size:

```
ciphertext = header + 16 + plaintext + 16 × max(1, ceil(plaintext / 65,536))
```

`ReadableStreamWithSize.size(file.size)` implements this (and the inverse for
decrypt), and the worker calls it before reading. Sample values (hybrid header):

| Plaintext | Hybrid `.age` | Passphrase `.age` |
| --- | --- | --- |
| 0 bytes | 1,659 | 182 |
| 1 byte | 1,660 | 183 |
| 11 bytes | 1,670 | 193 |
| 1,000 bytes | 2,659 | 1,182 |
| 65,536 bytes | 67,195 | 65,718 |
| 65,537 bytes | 67,212 | 65,735 |
| 180,000 bytes | 181,691 | 180,214 |

Header sizes are fixed for one hybrid / one passphrase recipient with this
library version; do not hard-code them — use `size()` (or the `totalBytes` from
`started`). Multiple recipients or future stanza types would change the header.

Payload chunking and the `totalBytes` checks are covered by tests for 0 bytes,
small files and a 180,000-byte multi-chunk file (5 chunks: header, nonce, 3
payload chunks; decrypt: 3 payload chunks).

Performance notes (Apple-silicon Node 24 measurements; browsers are in the same
ballpark): hybrid encrypt/decrypt of a small file ≈ 10 ms; passphrase scrypt 17
encrypt or decrypt ≈ 0.3–0.7 s (plus 128 MiB transient memory); generating a
hybrid key pair ≈ 10 ms. Streaming 180 KB is dominated by scrypt in passphrase
mode. Tests complete in ≈2 s.

---

## 6. Passphrase wordlist & attribution

`src/data/eff_large_wordlist.txt` is the **EFF Large Wordlist for Passphrases**
(7,776 words, six five-sided dice), by the Electronic Frontier Foundation,
licensed [CC BY 3.0 US](https://creativecommons.org/licenses/by/3.0/us/). Source:
<https://www.eff.org/dice> (file: `https://www.eff.org/files/2016/07/18/eff_large_wordlist.txt`,
retrieved 2026-12-16; SHA-256
`addd35536511597a02fa0a9ff1e5284677b8883b83e986e43f15a3db996b903e`). The file is
kept in its original `<five dice digits>\t<word>` format; the generator uses the
word column. 7,776 = 6^5, so each word contributes log2(7776) ≈ 12.925 bits.

Dependencies: `age-encryption` 0.3.1 is BSD-3-Clause (Filippo Valsorda / the age
project); `@noble/*` and `@scure/base` are MIT. No new dependencies were added
for the crypto engine.

---

## 7. Compatibility with the age CLI

Waxwing emits standard binary age v1 files. Post-quantum hybrid recipients
(`age1pq1…`, stanza `mlkem768x25519`) were added to the reference `age` CLI in
**v1.3.0** (December 2025; `age-keygen -pq`); **v1.4.0** made post-quantum keys
the default and warns on legacy X25519 keys. An older CLI will not be able to
decrypt Waxwing hybrid files. See the release notes:
<https://github.com/FiloSottile/age/releases/tag/v1.3.0>,
<https://github.com/FiloSottile/age/releases/tag/v1.4.0>.

**Status: verified on 2026-12-16 against the reference implementation.**
`age` and `age-keygen` v1.4.0 were built from `filippo.io/age@v1.4.0`.
Waxwing hybrid output decrypted with `age -d -i waxwing-identity.txt` and
`cmp` matched the original; a CLI hybrid file (recipient derived from the
Waxwing identity with `age-keygen -y`) decrypted in Waxwing byte-identically.
Passphrase mode round-tripped both ways against the official Go
`filippo.io/age` library (the CLI's interactive passphrase prompt cannot be
driven in the headless test sandbox, so its library was used). The commands
below remain the checklist for re-verification after any upstream upgrade.

```bash
age --version
```

1. **Waxwing → CLI (hybrid).** Generate a key pair in Waxwing and save the
   identity file; copy the `age1pq1…` recipient. Encrypt a file in Waxwing,
   download `sample.age`. Then:
   ```bash
   age -d -i waxwing-identity.txt -o recovered.bin sample.age
   cmp recovered.bin original.bin && echo "hybrid Waxwing → age OK"
   ```
2. **CLI → Waxwing (hybrid).** Encrypt with the CLI (use a current `age` that
   supports hybrid recipients; `age-keygen -pq` on 1.3, default on ≥1.4):
   ```bash
   age -r "$WAXWING_RECIPIENT" -o cli.age original.bin
   ```
   Drop `cli.age` into Waxwing → Decrypt → paste the matching
   `AGE-SECRET-KEY-PQ-1…` identity → download → `cmp recovered.bin original.bin`.
3. **Waxwing passphrase → CLI.** Encrypt in Waxwing with a passphrase; then:
   ```bash
   age -d -o recovered.bin sealed.age     # type the passphrase when prompted
   ```
   (Waxwing's scrypt `logN` 17 is recorded in the header and accepted by age.)
4. **CLI passphrase → Waxwing.** `age -p -o cli-pass.age original.bin`, then
   decrypt in Waxwing with the passphrase. The CLI's default scrypt work factor
   is 18 (256 MiB) and is accepted; Waxwing rejects files declaring `logN` > 18
   with `work-factor-too-high` before running the KDF (the `age-encryption`
   library itself would accept up to 20).
5. **Legacy compatibility (decrypt only).** An existing X25519 file
   (`age -r age1…` / `age-keygen` legacy key) should open in Waxwing via the
   `AGE-SECRET-KEY-1…` identity. Waxwing will refuse to *encrypt* to a legacy
   `age1…` recipient (by design).
6. **Do not use ASCII armor for cross-tool tests** (`age -a`): Waxwing expects
   binary `.age` files. Armored files are not supported.
7. Known non-goals: tag recipients (`age1tag…`, `age1tagpq…`), plugins, SSH keys,
   and X25519-only encryption are not supported by the Waxwing UI/validator.

If a current CLI cannot decrypt a Waxwing hybrid file, capture `age --version`,
the header (first lines of the `.age` file; it contains no secrets), and open an
issue. Note that the npm package `age-encryption` 0.3.1 is what implements the
format here; its own test vectors are the reference for this implementation.

---

## 8. Limitations and non-goals (summary)

- No metadata encryption (names, sizes, timestamps, traffic) and no padding.
- No sender authentication/signatures; no deniability.
- No key recovery, escrow, rotation, revocation, or multi-device sync.
- No password-protected identity files (the identity file is plaintext age
  identity format; store it in a password manager or encrypted drive).
- Public-key mode encrypts to a single recipient per job (the protocol is
  extensible, but the UI accepts one recipient). Decryption can try multiple
  identities.
- No legacy-recipient encryption; legacy identity decryption is accepted.
- Binary age v1 only; no ASCII armor, plugins, SSH/X25519-only encryption, tag
  recipients, or passphrase-protected key files.
- No formal audit; claims should stay measured ("hybrid ML-KEM-768 + X25519",
  "files are encrypted locally in your browser") rather than absolute.
- Large files: worker memory is bounded (one chunk), but the main thread buffers
  the whole result for download; scrypt needs 128 MiB transient for
  Waxwing-created files. Very large files on low-memory devices may fail.
- Decrypt-side scrypt cap: headers above `logN` 18 (256 MiB) are rejected before
  the KDF runs. Accepted hostile files can still request 18, so passphrase
  decryption is not immune to resource-exhaustion attempts; see §2.3 and the
  threat model.
- Passphrase mode security depends entirely on passphrase entropy; 6 EFF words
  ≈77.5 bits is the default suggestion; a user-chosen short passphrase remains
  guessable offline despite scrypt.

---

## 9. Tests

```bash
./node_modules/.bin/vitest run src/lib/crypto.test.ts
```

Node 24 (or a recent Node 22) with global `File`, `crypto`, `ReadableStream`,
`TransformStream` is required; Vitest's default Node environment is used. The
suite runs in ≈2 s (39 tests; 58 across crypto, format and i18n parity) and covers:

- `generateHybridKeyPair`: PQ identity/recipient shapes, lengths, derivation via
  `identityToRecipient`, distinctness, and a direct age encrypt/decrypt roundtrip.
- `validateHybridRecipient`: valid `age1pq1…` (whitespace/line-wrap tolerant,
  uppercase normalised), legacy rejection (`legacy-recipient`), `empty`,
  malformed/tampered/truncated/mixed-case rejection and identity-as-recipient.
- `extractIdentities`: identity-file comments, hybrid-first ordering, dedupe,
  lowercase input normalisation, invalid candidate filtering, ignoring public
  recipients/placeholders.
- Wordlist integrity: 7,776 unique lowercase words, dice codes, sample coverage.
- `generatePassphrase`: default 6 words, custom counts, all words from EFF list,
  randomness/coverage shape, invalid counts throw.
- Strength/validation helpers: levels by word count, weak/empty/common inputs,
  `validatePassphrase` rules.
- Worker runtime end-to-end: hybrid small-file roundtrip (started/chunk/done
  ordering, totalBytes), empty file (zero-length chunk), 180 KB multi-chunk
  roundtrip with delayed ack proving backpressure (only 1 chunk before ack),
  multiple identities and legacy identity decryption.
- Passphrase mode: header records `scrypt … 17`, roundtrip, wrong passphrase →
  `decrypt-failed` before `started`, empty/whitespace → `empty-passphrase`.
- Decrypt work-factor guard: headers declaring scrypt logN 19, 20 or 999999 are
  rejected as `work-factor-too-high` before scrypt runs (`started` false, no
  chunks); the pure pre-check accepts 18 and `maxScryptWorkFactor` ignores
  non-age/non-scrypt prefixes. A manual browser check confirmed a real logN 18
  age file still decrypts after the cap.
- Error handling: invalid recipients/identities, wrong identity, empty/non-age
  files, malformed file object, corrupt version (`invalid-file`), malformed
  scrypt stanza (`invalid-file`), tampered header MAC and payload, truncated
  payload (`decrypt-failed`), malformed job (`unknown`), no `done` after errors,
  no secret/passphrase leakage in outbound messages.

### Browser smoke test (2026-12-16, Chromium)

The production build (`vite build`, module worker emitted as a separate asset)
was driven in headless Chrome via Playwright, at 1440×1000, through the real
SealTool UI:

- passphrase encrypt → download `.age` (scrypt header records `17`) → decrypt →
  byte-identical download; wrong passphrase shows the localized decrypt error and
  no success state;
- "Generate key pair" → 77-char hybrid identity + 1,959-char recipient → encrypt a
  200,000-byte binary → 201,707-byte `.age` (header `mlkem768x25519`, 4 payload
  chunks) → decrypt with the identity → byte-identical download;
- a legacy X25519 (`AGE-SECRET-KEY-1…`) file produced directly by
  `age-encryption` opens via the identity field;
- no console errors or page errors.

Firefox and Safari were not available in this environment, so they have not been
run; the message types are plain structured-cloneable objects, and the worker
bootstrap uses only `onmessage`/`postMessage` and standard module-worker APIs.
Run the same two roundtrips in Firefox and Safari before release.

---

## 10. Review checklist

- [x] Run `./node_modules/.bin/vitest run src/lib/crypto.test.ts` — 36 passing
      (~2 s); `vitest run` for the whole repo also passes.
- [x] `tsc -b` / `tsc --noEmit -p tsconfig.app.json` passes; `oxlint` clean on the
      crypto files.
- [ ] Verify age CLI compatibility (§7) with age ≥ 1.4 in both directions, for
      hybrid, passphrase, and legacy-identity decrypt; record results. (No `age`
      binary in this environment — pending.)
- [x] Confirm only `age.generateHybridIdentity()` is used for key generation
      (never the legacy X25519 generator).
- [x] Browser smoke test in Chromium: module Worker loads; hybrid + passphrase +
      legacy-identity paths work (see above).
- [ ] Browser smoke test in Firefox and Safari (not available here).
- [ ] Re-check wording against the threat model: no "unbreakable", "100%
      secure", "NIST certified" claims; say "hybrid ML-KEM-768 + X25519" and
      "no uploads".
