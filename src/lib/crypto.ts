/**
 * Waxwing browser crypto helpers.
 *
 * This module is pure (no DOM, no Worker, no storage): it wraps the subset of
 * `age-encryption` that the UI needs for key generation, recipient/identity
 * parsing and passphrase generation, plus small UI helpers.
 *
 * The actual file encryption/decryption runs in `src/workers/crypto.worker.ts`
 * so that hashing/scrypt/ML-KEM work never blocks the main thread. Passphrases
 * and identities are passed only to that worker; nothing here logs, stores or
 * transmits them.
 *
 * Uses `age-encryption` 0.3.1 and the Web Crypto API (`crypto.getRandomValues`)
 * only. Works in current browsers and in Node 24 (global Web Crypto + `File`).
 */

import * as age from 'age-encryption'
import effLargeWordlist from '../data/eff_large_wordlist.txt?raw'

/* ========================================================================== */
/* Hybrid (post-quantum) key pairs                                            */
/* ========================================================================== */

/** Prefix of a post-quantum hybrid age identity (`AGE-SECRET-KEY-PQ-1…`). */
export const HYBRID_IDENTITY_PREFIX = 'AGE-SECRET-KEY-PQ-1'

/** Prefix of a legacy X25519 age identity (`AGE-SECRET-KEY-1…`). */
export const LEGACY_IDENTITY_PREFIX = 'AGE-SECRET-KEY-1'

/** Prefix of a post-quantum hybrid age recipient (`age1pq1…`). */
export const HYBRID_RECIPIENT_PREFIX = 'age1pq1'

export interface HybridKeyPair {
  /**
   * `AGE-SECRET-KEY-PQ-1…` — the private identity key. Keep it secret; it is
   * the only way to open files sealed to the matching recipient.
   */
  identity: string
  /** `age1pq1…` — the public recipient key. Safe to share. */
  recipient: string
}

/**
 * Generate a fresh post-quantum hybrid key pair (ML-KEM-768 + X25519, X-Wing).
 *
 * Deliberately uses `age.generateHybridIdentity()` only; the package's legacy
 * X25519 key generator is never used for new key pairs.
 */
export async function generateHybridKeyPair(): Promise<HybridKeyPair> {
  const identity = await age.generateHybridIdentity()
  const recipient = await age.identityToRecipient(identity)

  // Defensive check: never hand the UI a key pair that is not post-quantum.
  if (
    !identity.startsWith(HYBRID_IDENTITY_PREFIX) ||
    !recipient.startsWith(HYBRID_RECIPIENT_PREFIX)
  ) {
    throw new Error('age-encryption did not return a post-quantum hybrid key pair.')
  }

  return { identity, recipient }
}

/* ========================================================================== */
/* Identities                                                                 */
/* ========================================================================== */

/**
 * Bech32-encoded age identities carry 32 bytes of key material: 52 data
 * characters (260 bits, 4 padding bits) + 6 checksum characters = 58 chars.
 * `AGE-SECRET-KEY-PQ-1` is 19 chars, so a hybrid identity is 77 chars and a
 * legacy `AGE-SECRET-KEY-1` identity is 74 chars.
 */
const IDENTITY_TOKEN_RE = /AGE-SECRET-KEY-(?:PQ-)?1[0-9A-Za-z]{58}(?![0-9A-Za-z])/gi

/**
 * Validate an identity string with age's own parser (bech32 checksum, prefix
 * and 32-byte key length). `Decrypter.addIdentity` validates synchronously for
 * both hybrid and legacy identities.
 */
function isValidIdentity(identity: string): boolean {
  try {
    new age.Decrypter().addIdentity(identity)
    return true
  } catch {
    return false
  }
}

/**
 * Extract every valid age identity from pasted text or an identity-file's
 * contents.
 *
 * - Scans the whole text, so `#` comment lines and other prose are allowed.
 * - Finds `AGE-SECRET-KEY-PQ-1…` (hybrid) and `AGE-SECRET-KEY-1…` (legacy)
 *   identities; each candidate's bech32 checksum and length are verified.
 * - Returns canonical uppercase strings, deduplicated.
 * - Hybrid identities are listed first ("hybrid preferred"), then legacy ones;
 *   otherwise document order is kept.
 *
 * Never log or persist the returned strings — they are secret keys.
 */
export function extractIdentities(input: string): string[] {
  if (typeof input !== 'string' || input.length === 0) return []

  const hybrid: string[] = []
  const legacy: string[] = []
  const seen = new Set<string>()

  for (const match of input.matchAll(IDENTITY_TOKEN_RE)) {
    const candidate = match[0].toUpperCase()
    if (seen.has(candidate) || !isValidIdentity(candidate)) continue

    seen.add(candidate)
    if (candidate.startsWith(HYBRID_IDENTITY_PREFIX)) hybrid.push(candidate)
    else legacy.push(candidate)
  }

  return [...hybrid, ...legacy]
}

/* ========================================================================== */
/* Hybrid recipient validation                                                */
/* ========================================================================== */

/** Machine-readable reason why a recipient was rejected. */
export type HybridRecipientReason = 'empty' | 'legacy-recipient' | 'invalid-recipient'

export type HybridRecipientValidation =
  | { ok: true; recipient: string }
  | { ok: false; reason: HybridRecipientReason }

/**
 * Validate a public recipient key for hybrid (public-key) encryption.
 *
 * Only post-quantum hybrid recipients (`age1pq1…`) are accepted. Legacy
 * X25519 recipients (`age1…`, including `age1tag…`/`age1tagpq…`) are rejected
 * with the dedicated `legacy-recipient` reason so the UI can explain how to
 * generate a fresh key pair. The full bech32 checksum and the 1,216-byte
 * X-Wing public key length are verified with age's own recipient parser.
 *
 * Whitespace (including line wrapping pasted along with the key) is ignored.
 * An all-uppercase bech32 spelling is normalised to the canonical lowercase
 * form, which is what the returned `recipient` contains.
 */
export function validateHybridRecipient(input: string): HybridRecipientValidation {
  if (typeof input !== 'string') return { ok: false, reason: 'invalid-recipient' }

  const compact = input.replace(/\s+/g, '')
  if (compact.length === 0) return { ok: false, reason: 'empty' }

  const lower = compact.toLowerCase()
  if (!lower.startsWith(HYBRID_RECIPIENT_PREFIX)) {
    // Anything that still looks like an age1… recipient is a non-hybrid
    // (legacy X25519 or tag) recipient and gets the dedicated reason code.
    return lower.startsWith('age1')
      ? { ok: false, reason: 'legacy-recipient' }
      : { ok: false, reason: 'invalid-recipient' }
  }

  // bech32 forbids mixed case. Accept the canonical lowercase form and the
  // equivalent all-uppercase spelling; both normalise to lowercase.
  if (compact !== lower && compact !== compact.toUpperCase()) {
    return { ok: false, reason: 'invalid-recipient' }
  }

  try {
    // Parses the bech32 checksum and requires exactly 1,216 bytes of X-Wing
    // public key. Throws for anything malformed.
    new age.Encrypter().addRecipient(lower)
    return { ok: true, recipient: lower }
  } catch {
    return { ok: false, reason: 'invalid-recipient' }
  }
}

/* ========================================================================== */
/* Passphrase generation (EFF large wordlist)                                 */
/* ========================================================================== */

/**
 * EFF "large" wordlist (7,776 words, 6^5 dice rolls), used with permission
 * under CC BY 3.0 US. Source: https://www.eff.org/dice (file
 * `eff_large_wordlist.txt`, 2016-07-18). See `docs/crypto.md` for attribution.
 *
 * Each line is `<5 dice digits>\t<word>`; the word is what we sample.
 */
const EFF_WORDLIST: readonly string[] = effLargeWordlist
  .split(/\r?\n/)
  .filter((line) => line.length > 0)
  .map((line) => {
    const tab = line.indexOf('\t')
    return (tab === -1 ? line : line.slice(tab + 1)).trim()
  })

/** 6^5 = 7,776 words in the EFF large wordlist. */
export const EFF_LARGE_WORDLIST_SIZE = 7776

/** log2(7,776) ≈ 12.925 bits of entropy per independently sampled word. */
export const PASSPHRASE_BITS_PER_WORD = Math.log2(EFF_LARGE_WORDLIST_SIZE)

/** Default suggested passphrase length: 6 words ≈ 77.55 bits. */
export const DEFAULT_PASSPHRASE_WORDS = 6

/** Minimum passphrase length accepted by the UI helper `validatePassphrase`. */
export const MIN_PASSPHRASE_LENGTH = 10

if (EFF_WORDLIST.length !== EFF_LARGE_WORDLIST_SIZE) {
  throw new Error(
    `Embedded EFF large wordlist is corrupt: expected ${EFF_LARGE_WORDLIST_SIZE} words, found ${EFF_WORDLIST.length}.`,
  )
}

const EFF_WORD_SET: ReadonlySet<string> = new Set(EFF_WORDLIST)

/**
 * Unbiased random integer in [0, 7776) from `crypto.getRandomValues`.
 *
 * 2^32 is not a multiple of 7,776, so naive `value % 7776` would favour the
 * first 4,096 indices. We reject the short tail above the largest multiple of
 * 7,776 (4,294,964,736) and only reduce accepted values; every word therefore
 * has probability exactly 1/7,776.
 */
const UINT32_SPACE = 0x1_0000_0000
const UNBIASED_LIMIT = Math.floor(UINT32_SPACE / EFF_LARGE_WORDLIST_SIZE) * EFF_LARGE_WORDLIST_SIZE

function randomWordIndex(): number {
  const buffer = new Uint32Array(1)
  for (;;) {
    globalThis.crypto.getRandomValues(buffer)
    const value = buffer[0]
    if (value < UNBIASED_LIMIT) return value % EFF_LARGE_WORDLIST_SIZE
  }
}

/**
 * Generate a human-friendly diceware passphrase from the EFF large wordlist.
 *
 * Words are sampled independently and uniformly with `crypto.getRandomValues`
 * (rejection sampling, no modulo bias). The default 6 words carry
 * 6 × log2(7,776) ≈ 77.55 bits of entropy; every extra word adds ≈ 12.9 bits.
 * Words are joined by a single space and may repeat (that is what independent
 * dice rolls do).
 *
 * @param words Number of words to draw (default 6). Must be a positive integer.
 */
export function generatePassphrase(words: number = DEFAULT_PASSPHRASE_WORDS): string {
  if (!Number.isInteger(words) || words < 1) {
    throw new RangeError('generatePassphrase: words must be a positive integer')
  }

  const chosen: string[] = []
  for (let i = 0; i < words; i += 1) {
    chosen.push(EFF_WORDLIST[randomWordIndex()])
  }
  return chosen.join(' ')
}

/* ========================================================================== */
/* Passphrase strength / validation helpers (optional, shared by the UI)      */
/* ========================================================================== */

export type PassphraseStrengthLevel = 'empty' | 'weak' | 'fair' | 'good' | 'strong'

export interface PassphraseStrength {
  /** 0 = empty, 1 = weak, 2 = fair, 3 = good, 4 = strong. */
  score: 0 | 1 | 2 | 3 | 4
  level: PassphraseStrengthLevel
  /**
   * Estimated entropy in bits. For recognised EFF diceware phrases this is
   * `wordCount * log2(7776)`; otherwise a character-pool estimate
   * (`length * log2(alphabet size)`). A heuristic, not a guarantee.
   */
  bits: number
  /** Number of EFF diceware words detected; 0 when the phrase is not diceware. */
  wordCount: number
  /** True when the estimate reaches at least 40 bits ("fair" or better). */
  recommended: boolean
}

const COMMON_WEAK_PASSPHRASES: ReadonlySet<string> = new Set([
  'password',
  'password1',
  'passw0rd',
  '123456',
  '12345678',
  '123456789',
  'qwerty',
  'letmein',
  'welcome',
  'admin',
  'iloveyou',
  'abc123',
  'monkey',
  'dragon',
  'football',
  'sunshine',
  'princess',
  'trustno1',
])

function levelForBits(bits: number): { level: PassphraseStrengthLevel; score: 1 | 2 | 3 | 4 } {
  if (bits < 40) return { level: 'weak', score: 1 }
  if (bits < 60) return { level: 'fair', score: 2 }
  if (bits < 77) return { level: 'good', score: 3 }
  return { level: 'strong', score: 4 }
}

/**
 * Heuristic passphrase strength estimate for the UI meter.
 *
 * Recognises EFF diceware phrases (every whitespace-separated word is in the
 * EFF large wordlist) and scores them by word count: 3 words ≈ 38.8 bits
 * (weak), 4 ≈ 51.7 (fair), 5 ≈ 64.6 (good), 6 ≈ 77.5 (strong). Everything else
 * falls back to a character-pool estimate. This is a rough guide only — it
 * cannot know whether a passphrase has been reused or published.
 */
export function estimatePassphraseStrength(passphrase: string): PassphraseStrength {
  const trimmed = typeof passphrase === 'string' ? passphrase.trim() : ''
  if (trimmed.length === 0) {
    return { score: 0, level: 'empty', bits: 0, wordCount: 0, recommended: false }
  }

  const parts = trimmed.split(/\s+/)
  let bits: number
  let wordCount = 0

  if (parts.every((word) => EFF_WORD_SET.has(word))) {
    wordCount = parts.length
    bits = wordCount * PASSPHRASE_BITS_PER_WORD
  } else {
    let pool = 0
    if (/[a-z]/.test(trimmed)) pool += 26
    if (/[A-Z]/.test(trimmed)) pool += 26
    if (/[0-9]/.test(trimmed)) pool += 10
    if (/[^A-Za-z0-9\s]/.test(trimmed)) pool += 33
    // At least one character class is present because trimmed is non-empty.
    bits = trimmed.length * Math.log2(Math.max(pool, 2))
    if (COMMON_WEAK_PASSPHRASES.has(trimmed.toLowerCase())) bits = Math.min(bits, 8)
  }

  const { level, score } = levelForBits(bits)
  return {
    score,
    level,
    bits,
    wordCount,
    recommended: bits >= 40,
  }
}

export type PassphraseValidationReason = 'empty' | 'too-short'

export type PassphraseValidation =
  | { ok: true; strength: PassphraseStrength }
  | { ok: false; reason: PassphraseValidationReason; strength: PassphraseStrength }

/**
 * Minimal UI-side passphrase validation (the worker only rejects passphrases
 * that are empty/whitespace: error code `empty-passphrase`).
 *
 * Rules mirror the UI copy: empty → `empty`; fewer than
 * `MIN_PASSPHRASE_LENGTH` (10) non-whitespace-padded characters → `too-short`.
 * The passphrase itself is never trimmed for encryption/decryption.
 */
export function validatePassphrase(passphrase: string): PassphraseValidation {
  const strength = estimatePassphraseStrength(passphrase)
  if (strength.level === 'empty') return { ok: false, reason: 'empty', strength }
  if (passphrase.trim().length < MIN_PASSPHRASE_LENGTH) {
    return { ok: false, reason: 'too-short', strength }
  }
  return { ok: true, strength }
}
