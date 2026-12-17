/**
 * Crypto engine tests (Vitest, node environment).
 *
 * Run with:  ./node_modules/.bin/vitest run src/lib/crypto.test.ts
 *
 * These tests exercise:
 *  - post-quantum hybrid key generation, identity extraction and recipient validation;
 *  - the EFF diceware passphrase generator, its entropy shape and the strength helpers;
 *  - the full worker protocol state machine (started → chunk → ack → … → done)
 *    in Node with a fake main-thread transport, including backpressure,
 *    multi-chunk streaming, passphrase scrypt factor 17, legacy identities and
 *    graceful failure on wrong keys / tampered / corrupt files.
 */

import { describe, expect, it } from 'vitest'
import * as age from 'age-encryption'
import {
  DEFAULT_PASSPHRASE_WORDS,
  EFF_LARGE_WORDLIST_SIZE,
  MIN_PASSPHRASE_LENGTH,
  PASSPHRASE_BITS_PER_WORD,
  estimatePassphraseStrength,
  extractIdentities,
  generateHybridKeyPair,
  generatePassphrase,
  validateHybridRecipient,
  validatePassphrase,
} from './crypto'
import type { CryptoWorkerRuntime } from '../workers/crypto.worker'
import { createCryptoWorkerRuntime } from '../workers/crypto.worker'
import { MAX_DECRYPT_SCRYPT_LOG_N, maxScryptWorkFactor } from './format'
import type {
  ChunkMessage,
  CryptoErrorCode,
  CryptoJob,
  WorkerToMainMessage,
} from './crypto-worker-protocol'
import effWordlistRaw from '../data/eff_large_wordlist.txt?raw'

/* ========================================================================== */
/* Helpers                                                                    */
/* ========================================================================== */

const textEncoder = new TextEncoder()
const textDecoder = new TextDecoder()

function concatChunks(chunks: readonly Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.byteLength
  }
  return out
}

function deterministicBytes(length: number): Uint8Array {
  const out = new Uint8Array(length)
  for (let i = 0; i < length; i += 1) out[i] = (i * 31 + 7) & 0xff
  return out
}

function bytesToFile(bytes: Uint8Array, name: string, type = 'application/octet-stream'): File {
  // Copy into a plain ArrayBuffer so the File owns an independent allocation.
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return new File([copy.buffer], name, { type })
}

function indexOfBytes(haystack: Uint8Array, needle: string): number {
  const target = textEncoder.encode(needle)
  outer: for (let i = 0; i <= haystack.length - target.length; i += 1) {
    for (let j = 0; j < target.length; j += 1) {
      if (haystack[i + j] !== target[j]) continue outer
    }
    return i
  }
  return -1
}

function flipByte(bytes: Uint8Array, index: number): Uint8Array {
  const copy = bytes.slice()
  copy[index] = copy[index] ^ 0x01
  return copy
}

/**
 * Minimal well-formed age v1 passphrase header with the requested scrypt logN
 * and a dummy wrapped key. It never needs a valid payload: once (if) scrypt
 * runs, age unwraps the dummy key to null and reports "no identity matched".
 */
function scryptHeaderWithWorkFactor(logN: string | number): Uint8Array {
  const salt = Buffer.alloc(16).toString('base64').replace(/=+$/, '')
  const body = Buffer.alloc(32).toString('base64').replace(/=+$/, '')
  const mac = Buffer.alloc(32).toString('base64').replace(/=+$/, '')
  return textEncoder.encode(
    `age-encryption.org/v1\n-> scrypt ${salt} ${logN}\n${body}\n--- ${mac}\n`,
  )
}

/* ========================================================================== */
/* Fake main-thread transport around the real worker runtime                   */
/* ========================================================================== */

interface ErrorInfo {
  code: CryptoErrorCode
  message: string
}

interface JobRun {
  jobId: string
  messages: WorkerToMainMessage[]
  chunks: Uint8Array[]
  totalBytes: number
  started: boolean
  done: boolean
  error: ErrorInfo | null
  /**
   * Number of chunks received by the time the delayed first ack fired.
   * With correct backpressure this is 1: the worker must not send chunk 1
   * before the main thread has acknowledged chunk 0.
   */
  receivedBeforeFirstAck: number | null
}

interface RunOptions {
  jobId?: string
  /** Delay the ack for chunk 0 by this many milliseconds (backpressure test). */
  delayFirstAckMs?: number
}

async function runJob(job: CryptoJob, options: RunOptions = {}): Promise<JobRun> {
  const jobId = options.jobId ?? 'test-job'
  const messages: WorkerToMainMessage[] = []
  const chunks: Uint8Array[] = []
  let totalBytes = 0
  let started = false
  let done = false
  let error: ErrorInfo | null = null
  let receivedBeforeFirstAck: number | null = null
  let settle!: () => void
  const settled = new Promise<void>((resolve) => {
    settle = resolve
  })

  let runtime!: CryptoWorkerRuntime

  runtime = createCryptoWorkerRuntime((message, transfer) => {
    messages.push(message)

    if (message.type === 'chunk') {
      // The buffer was transferred to "main": it is ours now.
      chunks.push(new Uint8Array(message.buffer))
      expect(transfer).toEqual([message.buffer])

      if (options.delayFirstAckMs !== undefined && message.sequence === 0) {
        setTimeout(() => {
          receivedBeforeFirstAck = chunks.length
          runtime.handleMessage({ type: 'ack', jobId: message.jobId, sequence: message.sequence })
        }, options.delayFirstAckMs)
      } else {
        // Ack directly from the postMessage callback: this also proves the
        // runtime tolerates an ack that arrives before waitForAck registers.
        runtime.handleMessage({ type: 'ack', jobId: message.jobId, sequence: message.sequence })
      }
      return
    }

    if (message.type === 'started') {
      started = true
      totalBytes = message.totalBytes
      return
    }

    if (message.type === 'done') {
      done = true
      settle()
      return
    }

    error = { code: message.code, message: message.message }
    settle()
  })

  runtime.handleMessage({ type: 'start', jobId, job })
  await settled
  await runtime.whenIdle()

  return {
    jobId,
    messages,
    chunks,
    totalBytes,
    started,
    done,
    error,
    receivedBeforeFirstAck,
  }
}

function chunkMessages(run: JobRun): ChunkMessage[] {
  return run.messages.filter((message): message is ChunkMessage => message.type === 'chunk')
}

function expectCleanSuccess(run: JobRun): Uint8Array {
  expect(run.error).toBeNull()
  expect(run.done).toBe(true)
  expect(run.started).toBe(true)
  expect(run.messages[0]?.type).toBe('started')
  expect(run.messages.at(-1)?.type).toBe('done')

  const chunks = chunkMessages(run)
  expect(chunks.map((message) => message.sequence)).toEqual(chunks.map((_, index) => index))
  for (const message of chunks) {
    expect(message.jobId).toBe(run.jobId)
    expect(message.buffer).toBeInstanceOf(ArrayBuffer)
    expect(message.buffer.byteLength).toBeGreaterThanOrEqual(0)
  }

  const bytes = concatChunks(run.chunks)
  // `started.totalBytes` must equal the bytes actually delivered before `done`.
  expect(run.totalBytes).toBe(bytes.byteLength)
  return bytes
}

function expectFailure(run: JobRun, code: CryptoErrorCode): void {
  expect(run.error).not.toBeNull()
  expect(run.error?.code).toBe(code)
  expect(run.done).toBe(false)
  expect(run.messages.at(-1)?.type).toBe('error')
  expect(run.messages.at(-1)).toMatchObject({ type: 'error', jobId: run.jobId, code })
  expect(run.messages.some((message) => message.type === 'done')).toBe(false)
}

/* ========================================================================== */
/* Wordlist fixture                                                           */
/* ========================================================================== */

const wordlistLines = effWordlistRaw.split(/\r?\n/).filter((line) => line.length > 0)
const diceCodes = wordlistLines.map((line) => line.split('\t')[0])
const wordlistWords = wordlistLines.map((line) => line.split('\t')[1])
const wordlistWordSet = new Set(wordlistWords)

/* ========================================================================== */
/* Key pairs, identity extraction, recipient validation                       */
/* ========================================================================== */

describe('generateHybridKeyPair', () => {
  it('creates a post-quantum hybrid identity and its matching age1pq1 recipient', async () => {
    const pair = await generateHybridKeyPair()

    expect(pair.identity.startsWith('AGE-SECRET-KEY-PQ-1')).toBe(true)
    expect(pair.recipient.startsWith('age1pq1')).toBe(true)
    expect(pair.identity).toHaveLength(77)
    expect(pair.recipient).toHaveLength(1959)
    // Derived with identityToRecipient — not a legacy X25519 recipient.
    expect(await age.identityToRecipient(pair.identity)).toBe(pair.recipient)
    expect(validateHybridRecipient(pair.recipient)).toEqual({ ok: true, recipient: pair.recipient })

    const second = await generateHybridKeyPair()
    expect(second.identity).not.toBe(pair.identity)
    expect(second.recipient).not.toBe(pair.recipient)
  })

  it('returns a pair that can actually seal and open a stream with age', async () => {
    const { identity, recipient } = await generateHybridKeyPair()
    const encrypter = new age.Encrypter()
    encrypter.addRecipient(recipient)
    const ciphertext = await encrypter.encrypt('roundtrip via age directly')

    const decrypter = new age.Decrypter()
    decrypter.addIdentity(identity)
    expect(await decrypter.decrypt(ciphertext, 'text')).toBe('roundtrip via age directly')
  })
})

describe('validateHybridRecipient', () => {
  it('accepts a valid age1pq1 recipient, trimming whitespace and line wrapping', async () => {
    const { recipient } = await generateHybridKeyPair()
    expect(validateHybridRecipient(recipient)).toEqual({ ok: true, recipient })
    expect(validateHybridRecipient(`  \n${recipient}\n\t`)).toEqual({ ok: true, recipient })

    const wrapped = recipient.replace(/(.{100})/g, '$1\n')
    expect(validateHybridRecipient(wrapped)).toEqual({ ok: true, recipient })
  })

  it('normalises the all-uppercase bech32 spelling to canonical lowercase', async () => {
    const { recipient } = await generateHybridKeyPair()
    expect(validateHybridRecipient(recipient.toUpperCase())).toEqual({ ok: true, recipient })
  })

  it('rejects legacy X25519 recipients with a clear reason code', async () => {
    const legacyIdentity = await age.generateX25519Identity()
    const legacyRecipient = await age.identityToRecipient(legacyIdentity)

    expect(legacyRecipient.startsWith('age1')).toBe(true)
    expect(legacyRecipient.startsWith('age1pq1')).toBe(false)
    expect(validateHybridRecipient(legacyRecipient)).toEqual({
      ok: false,
      reason: 'legacy-recipient',
    })
  })

  it('reports empty input as reason empty', () => {
    expect(validateHybridRecipient('')).toEqual({ ok: false, reason: 'empty' })
    expect(validateHybridRecipient('   \n\t ')).toEqual({ ok: false, reason: 'empty' })
  })

  it('rejects malformed, corrupt and non-hybrid inputs as invalid-recipient', async () => {
    const { identity, recipient } = await generateHybridKeyPair()

    expect(validateHybridRecipient('not a recipient')).toEqual({
      ok: false,
      reason: 'invalid-recipient',
    })
    expect(validateHybridRecipient(identity)).toEqual({
      ok: false,
      reason: 'invalid-recipient',
    })

    // Flip one character of the bech32 checksum: must fail validation, not be "fixed".
    const tampered = recipient.slice(0, -1) + (recipient.endsWith('q') ? 'p' : 'q')
    expect(validateHybridRecipient(tampered)).toEqual({
      ok: false,
      reason: 'invalid-recipient',
    })

    // Truncated hybrid key.
    expect(validateHybridRecipient(recipient.slice(0, 200))).toEqual({
      ok: false,
      reason: 'invalid-recipient',
    })

    // Mixed case is not valid bech32.
    const mixedCase = recipient.slice(0, 10).toUpperCase() + recipient.slice(10)
    expect(validateHybridRecipient(mixedCase)).toEqual({
      ok: false,
      reason: 'invalid-recipient',
    })

    // A legacy-looking string that is not a real recipient still gets the
    // legacy hint only if it has the age1 prefix; arbitrary garbage does not.
    expect(validateHybridRecipient('age1not-a-real-key')).toEqual({
      ok: false,
      reason: 'legacy-recipient',
    })
  })
})

describe('extractIdentities', () => {
  it('extracts identities from a commented identity file, hybrid first, deduped', async () => {
    const hybrid = await generateHybridKeyPair()
    const legacyIdentity = await age.generateX25519Identity()
    const legacyRecipient = await age.identityToRecipient(legacyIdentity)

    const identityFile = [
      '# created: 2026-12-16T10:00:00Z',
      `# public key: ${hybrid.recipient}`,
      legacyIdentity,
      '',
      '# another key, pasted by hand',
      hybrid.identity,
      '# duplicate of the hybrid key:',
      hybrid.identity,
      `# legacy public key: ${legacyRecipient}`,
    ].join('\n')

    expect(extractIdentities(identityFile)).toEqual([hybrid.identity, legacyIdentity])
  })

  it('accepts plain pasted text with punctuation around the key and lower-case input', async () => {
    const { identity } = await generateHybridKeyPair()
    expect(extractIdentities(`my key is ${identity}, keep it safe`)).toEqual([identity])

    // bech32 secret keys are canonical uppercase; lowercase input is normalised.
    expect(extractIdentities(identity.toLowerCase())).toEqual([identity])
  })

  it('returns an empty list when no valid secret identity is present', async () => {
    const { identity, recipient } = await generateHybridKeyPair()

    expect(extractIdentities('')).toEqual([])
    expect(extractIdentities('# just a comment\n')).toEqual([])
    // A public recipient is not an identity.
    expect(extractIdentities(recipient)).toEqual([])
    // The placeholder text is not a real key.
    expect(extractIdentities('AGE-SECRET-KEY-PQ-1…')).toEqual([])

    // One-character typo → bech32 checksum fails → ignored.
    const tampered = identity.slice(0, -1) + (identity.endsWith('q') ? 'p' : 'q')
    expect(tampered).not.toBe(identity)
    expect(extractIdentities(tampered)).toEqual([])
  })

  it('ignores an invalid candidate but still returns the valid identities in the same text', async () => {
    const hybrid = await generateHybridKeyPair()
    const legacyIdentity = await age.generateX25519Identity()
    const tampered = hybrid.identity.slice(0, -1) + (hybrid.identity.endsWith('q') ? 'p' : 'q')

    const mixed = `${tampered}\n${legacyIdentity}\n${hybrid.identity}\n`
    expect(extractIdentities(mixed)).toEqual([hybrid.identity, legacyIdentity])
  })
})

/* ========================================================================== */
/* Passphrase generation and strength helpers                                 */
/* ========================================================================== */

describe('EFF large wordlist', () => {
  it('contains 7,776 unique lowercase words with valid dice codes', () => {
    expect(wordlistLines).toHaveLength(EFF_LARGE_WORDLIST_SIZE)
    expect(wordlistWordSet.size).toBe(EFF_LARGE_WORDLIST_SIZE)
    expect(diceCodes[0]).toBe('11111')
    expect(diceCodes.at(-1)).toBe('66666')
    expect(diceCodes.every((code) => /^[1-6]{5}$/.test(code))).toBe(true)
    expect(wordlistWords.every((word) => /^[a-z]+(?:-[a-z]+)*$/.test(word))).toBe(true)
  })
})

describe('generatePassphrase', () => {
  it('generates 6 EFF words by default (≈77.5 bits, at least 77)', () => {
    expect(DEFAULT_PASSPHRASE_WORDS).toBe(6)
    expect(EFF_LARGE_WORDLIST_SIZE).toBe(7776)
    expect(PASSPHRASE_BITS_PER_WORD).toBeCloseTo(12.925, 3)
    expect(DEFAULT_PASSPHRASE_WORDS * PASSPHRASE_BITS_PER_WORD).toBeGreaterThanOrEqual(77)

    for (let i = 0; i < 20; i += 1) {
      const passphrase = generatePassphrase()
      const words = passphrase.split(' ')
      expect(words).toHaveLength(6)
      expect(passphrase).toBe(passphrase.trim())
      expect(passphrase).not.toMatch(/ {2}/)
      for (const word of words) expect(wordlistWordSet.has(word)).toBe(true)
    }
  })

  it('honours a custom word count', () => {
    expect(generatePassphrase(4).split(' ')).toHaveLength(4)
    expect(generatePassphrase(1).split(' ')).toHaveLength(1)
    expect(generatePassphrase(12).split(' ')).toHaveLength(12)
  })

  it('is random: successive passphrases differ and cover the wordlist broadly', () => {
    const samples = new Set<string>()
    for (let i = 0; i < 10; i += 1) samples.add(generatePassphrase())
    expect(samples.size).toBe(10)

    // 12,000 independent draws from 7,776 words should hit ~6,100 distinct
    // words; > 5,500 is a very loose sanity band that still catches a broken
    // sampler (e.g. stuck or tiny index range). Every word must be in the EFF list.
    const words = generatePassphrase(12_000).split(' ')
    expect(words).toHaveLength(12_000)
    const unique = new Set(words)
    expect(unique.size).toBeGreaterThan(5_500)
    for (const word of words) expect(wordlistWordSet.has(word)).toBe(true)

    // All six dice-digit buckets should show up in a sample this size.
    const firstChars = new Set(words.map((word) => word[0]))
    expect(firstChars.size).toBeGreaterThan(15)
  })

  it('rejects non-positive or fractional word counts', () => {
    expect(() => generatePassphrase(0)).toThrow(RangeError)
    expect(() => generatePassphrase(-3)).toThrow(RangeError)
    expect(() => generatePassphrase(2.5)).toThrow(RangeError)
    expect(() => generatePassphrase(Number.NaN)).toThrow(RangeError)
  })
})

describe('passphrase strength helpers', () => {
  it('recognises diceware phrases and scores them by word count', () => {
    const six = generatePassphrase(6)
    const strength = estimatePassphraseStrength(six)
    expect(strength).toMatchObject({ level: 'strong', score: 4, wordCount: 6, recommended: true })
    expect(strength.bits).toBeCloseTo(6 * Math.log2(7776), 6)
    expect(strength.bits).toBeGreaterThanOrEqual(77)

    expect(estimatePassphraseStrength(generatePassphrase(5))).toMatchObject({
      level: 'good',
      score: 3,
      wordCount: 5,
    })
    expect(estimatePassphraseStrength(generatePassphrase(4))).toMatchObject({
      level: 'fair',
      score: 2,
      wordCount: 4,
    })
    expect(estimatePassphraseStrength(generatePassphrase(3))).toMatchObject({
      level: 'weak',
      score: 1,
      wordCount: 3,
      recommended: false,
    })
  })

  it('reports empty and weak non-diceware inputs sensibly', () => {
    expect(estimatePassphraseStrength('')).toMatchObject({
      level: 'empty',
      score: 0,
      bits: 0,
      recommended: false,
    })
    expect(estimatePassphraseStrength('   ')).toMatchObject({ level: 'empty', score: 0 })

    expect(estimatePassphraseStrength('abc')).toMatchObject({
      level: 'weak',
      score: 1,
      recommended: false,
    })
    expect(estimatePassphraseStrength('password')).toMatchObject({
      level: 'weak',
      score: 1,
      recommended: false,
    })

    const longRandom = estimatePassphraseStrength('Tr0ub4dor&3xK9!mQ')
    expect(longRandom.wordCount).toBe(0)
    expect(longRandom.bits).toBeGreaterThan(60)
    expect(longRandom.recommended).toBe(true)
  })

  it('validatePassphrase mirrors the UI copy: empty, shorter than 10 chars, else ok', () => {
    expect(validatePassphrase('')).toMatchObject({ ok: false, reason: 'empty' })
    expect(validatePassphrase('   \n')).toMatchObject({ ok: false, reason: 'empty' })
    expect(validatePassphrase('short')).toMatchObject({ ok: false, reason: 'too-short' })
    expect(validatePassphrase('a'.repeat(MIN_PASSPHRASE_LENGTH - 1))).toMatchObject({
      ok: false,
      reason: 'too-short',
    })
    expect(validatePassphrase('a'.repeat(MIN_PASSPHRASE_LENGTH))).toMatchObject({ ok: true })
    expect(validatePassphrase(generatePassphrase())).toMatchObject({ ok: true })
  })
})

/* ========================================================================== */
/* Worker protocol: hybrid roundtrips                                         */
/* ========================================================================== */

describe('crypto worker — hybrid encryption', () => {
  it('round-trips a small file through start → started → chunk* → done', async () => {
    const { identity, recipient } = await generateHybridKeyPair()
    const plaintext = textEncoder.encode('Seal it before it leaves. — Waxwing, 2026')

    const encryptRun = await runJob(
      { type: 'encrypt/hybrid', file: bytesToFile(plaintext, 'note.txt'), recipient },
      { jobId: 'encrypt-small' },
    )
    const ciphertext = expectCleanSuccess(encryptRun)

    // A real age v1 header sealed to the hybrid recipient.
    const headerPreview = textDecoder.decode(ciphertext.subarray(0, 80))
    expect(headerPreview.startsWith('age-encryption.org/v1\n-> mlkem768x25519 ')).toBe(true)
    expect(headerPreview).not.toContain('-> X25519')

    const decryptRun = await runJob(
      {
        type: 'decrypt/identity',
        file: bytesToFile(ciphertext, 'note.age'),
        identities: [identity],
      },
      { jobId: 'decrypt-small' },
    )
    const decrypted = expectCleanSuccess(decryptRun)

    expect(decryptRun.totalBytes).toBe(plaintext.byteLength)
    expect(decrypted).toEqual(plaintext)
    expect(textDecoder.decode(decrypted)).toBe('Seal it before it leaves. — Waxwing, 2026')

    // Secrets never travel back to the main thread in messages.
    expect(JSON.stringify(encryptRun.messages)).not.toContain(recipient)
    expect(JSON.stringify(decryptRun.messages)).not.toContain(identity)
  })

  it('round-trips an empty file (started totalBytes 0, one zero-length chunk)', async () => {
    const { identity, recipient } = await generateHybridKeyPair()
    const empty = new Uint8Array(0)

    const encryptRun = await runJob({
      type: 'encrypt/hybrid',
      file: bytesToFile(empty, 'empty.txt'),
      recipient,
    })
    const ciphertext = expectCleanSuccess(encryptRun)
    expect(encryptRun.totalBytes).toBe(ciphertext.byteLength)
    expect(ciphertext.byteLength).toBeGreaterThan(0)

    const decryptRun = await runJob({
      type: 'decrypt/identity',
      file: bytesToFile(ciphertext, 'empty.age'),
      identities: [identity],
    })
    const decrypted = expectCleanSuccess(decryptRun)

    expect(decryptRun.totalBytes).toBe(0)
    expect(decrypted.byteLength).toBe(0)
    // age's decrypt stream emits a single zero-length final chunk; it is sent and acked.
    expect(chunkMessages(decryptRun).length).toBe(1)
    expect(decryptRun.chunks[0].byteLength).toBe(0)
  })

  it('streams a multi-chunk file in order and waits for each ack (backpressure)', async () => {
    const { identity, recipient } = await generateHybridKeyPair()
    const plaintext = deterministicBytes(180_000) // spans three 64 KiB age chunks
    const delayFirstAckMs = 30

    const encryptRun = await runJob(
      {
        type: 'encrypt/hybrid',
        file: bytesToFile(plaintext, 'large.bin'),
        recipient,
      },
      { jobId: 'encrypt-large', delayFirstAckMs },
    )
    const ciphertext = expectCleanSuccess(encryptRun)

    // header + nonce + 3 payload chunks
    expect(chunkMessages(encryptRun).length).toBeGreaterThanOrEqual(5)
    // While chunk 0 was deliberately un-acked, no second chunk arrived.
    expect(encryptRun.receivedBeforeFirstAck).toBe(1)
    expect(encryptRun.totalBytes).toBe(ciphertext.byteLength)

    const decryptRun = await runJob(
      {
        type: 'decrypt/identity',
        file: bytesToFile(ciphertext, 'large.age'),
        identities: [identity],
      },
      { jobId: 'decrypt-large', delayFirstAckMs },
    )
    const decrypted = expectCleanSuccess(decryptRun)

    expect(decryptRun.receivedBeforeFirstAck).toBe(1)
    expect(chunkMessages(decryptRun).length).toBeGreaterThanOrEqual(3)
    expect(decryptRun.totalBytes).toBe(plaintext.byteLength)
    expect(decrypted).toEqual(plaintext)
  })

  it('tries every supplied identity and accepts legacy AGE-SECRET-KEY-1 identities', async () => {
    const { identity, recipient } = await generateHybridKeyPair()
    const wrong = await generateHybridKeyPair()

    const plaintext = textEncoder.encode('two identities, one of them fits')
    const encRun = await runJob({
      type: 'encrypt/hybrid',
      file: bytesToFile(plaintext, 'multi.txt'),
      recipient,
    })
    const ciphertext = expectCleanSuccess(encRun)

    // Wrong hybrid key first, correct key second: the decrypter must try both.
    const decRun = await runJob({
      type: 'decrypt/identity',
      file: bytesToFile(ciphertext, 'multi.age'),
      identities: [wrong.identity, identity],
    })
    expect(expectCleanSuccess(decRun)).toEqual(plaintext)

    // Legacy X25519 identity: extracted / validated, then accepted by the worker.
    const legacyIdentity = await age.generateX25519Identity()
    const legacyRecipient = await age.identityToRecipient(legacyIdentity)
    const legacyEncrypter = new age.Encrypter()
    legacyEncrypter.addRecipient(legacyRecipient)
    const legacyCiphertext = await legacyEncrypter.encrypt('legacy age1 file')

    const legacyRun = await runJob({
      type: 'decrypt/identity',
      file: bytesToFile(legacyCiphertext, 'legacy.age'),
      identities: [legacyIdentity],
    })
    const legacyPlaintext = expectCleanSuccess(legacyRun)
    expect(textDecoder.decode(legacyPlaintext)).toBe('legacy age1 file')
  })
})

/* ========================================================================== */
/* Worker protocol: passphrase mode (scrypt work factor 17)                   */
/* ========================================================================== */

describe('crypto worker — passphrase encryption', () => {
  it('uses scrypt work factor 17 and round-trips with the same passphrase', async () => {
    const passphrase = generatePassphrase()
    const plaintext = textEncoder.encode(
      'A passphrase-sealed file. The quick brown fox jumps over the lazy dog. 0123456789',
    )

    const encryptRun = await runJob({
      type: 'encrypt/passphrase',
      file: bytesToFile(plaintext, 'secret.txt'),
      passphrase,
    })
    const ciphertext = expectCleanSuccess(encryptRun)

    const headerPreview = textDecoder.decode(ciphertext.subarray(0, 160))
    expect(headerPreview.startsWith('age-encryption.org/v1\n')).toBe(true)
    // age's passphrase stanza records the scrypt logN we set in the worker.
    expect(headerPreview).toMatch(/\n-> scrypt [A-Za-z0-9+/]+ 17\n/)
    expect(headerPreview).not.toContain('-> X25519')
    expect(headerPreview).not.toContain('mlkem768x25519')

    const decryptRun = await runJob({
      type: 'decrypt/passphrase',
      file: bytesToFile(ciphertext, 'secret.age'),
      passphrase,
    })
    const decrypted = expectCleanSuccess(decryptRun)
    expect(decryptRun.totalBytes).toBe(plaintext.byteLength)
    expect(decrypted).toEqual(plaintext)

    // Neither the passphrase nor the plaintext leaks into protocol messages.
    expect(JSON.stringify(encryptRun.messages)).not.toContain(passphrase)
    expect(JSON.stringify(decryptRun.messages)).not.toContain(passphrase)
  }, 20_000)

  it('fails with decrypt-failed (before started) for a wrong passphrase', async () => {
    const passphrase = generatePassphrase()
    const plaintext = textEncoder.encode('only the right passphrase opens this')
    const encRun = await runJob({
      type: 'encrypt/passphrase',
      file: bytesToFile(plaintext, 'secret.txt'),
      passphrase,
    })
    const ciphertext = expectCleanSuccess(encRun)

    const wrongRun = await runJob({
      type: 'decrypt/passphrase',
      file: bytesToFile(ciphertext, 'secret.age'),
      passphrase: `${passphrase} extra`,
    })
    expectFailure(wrongRun, 'decrypt-failed')
    // Wrong passphrase is detected while unwrapping the header, before `started`.
    expect(wrongRun.started).toBe(false)
    expect(wrongRun.chunks).toHaveLength(0)
    expect(wrongRun.messages.map((message) => message.type)).toEqual(['error'])
    expect(wrongRun.messages[0]).toMatchObject({ type: 'error', code: 'decrypt-failed' })
    // The error never echoes the attempted passphrase.
    expect(JSON.stringify(wrongRun.messages)).not.toContain(passphrase)
    expect(JSON.stringify(wrongRun.messages)).not.toContain('extra')
  }, 20_000)

  it('rejects an empty or whitespace-only passphrase with empty-passphrase', async () => {
    const file = bytesToFile(textEncoder.encode('hello'), 'x.txt')

    for (const passphrase of ['', '   ', '\n\t ']) {
      const encRun = await runJob({ type: 'encrypt/passphrase', file, passphrase })
      expectFailure(encRun, 'empty-passphrase')
      expect(encRun.started).toBe(false)
    }

    const decRun = await runJob({
      type: 'decrypt/passphrase',
      file: bytesToFile(new Uint8Array([1, 2, 3]), 'x.age'),
      passphrase: '  ',
    })
    expectFailure(decRun, 'empty-passphrase')
    expect(decRun.started).toBe(false)
  })

  it('rejects hostile scrypt work factors above 18 before running the KDF', async () => {
    for (const logN of [19, 20, 999999]) {
      const run = await runJob({
        type: 'decrypt/passphrase',
        file: bytesToFile(scryptHeaderWithWorkFactor(logN), `hostile-${logN}.age`),
        passphrase: 'any passphrase long enough',
      })
      expectFailure(run, 'work-factor-too-high')
      expect(run.started).toBe(false)
      expect(run.chunks).toHaveLength(0)
      expect(run.messages.map((message) => message.type)).toEqual(['error'])
    }
  })

  it('keeps the default CLI work factor 18 allowed by the pre-check', async () => {
    // Pure pre-check at the boundary to avoid a 256 MiB KDF allocation in this
    // fast unit suite; real logN 18 files are exercised by the manual interop check.
    expect(MAX_DECRYPT_SCRYPT_LOG_N).toBe(18)
    const header = textDecoder.decode(scryptHeaderWithWorkFactor(18))
    expect(maxScryptWorkFactor(header)).toBe(18)
    expect(maxScryptWorkFactor(textDecoder.decode(scryptHeaderWithWorkFactor(19)))).toBe(19)
  })
})

/* ========================================================================== */
/* Worker protocol: invalid inputs and tampered files fail gracefully          */
/* ========================================================================== */

describe('crypto worker — errors', () => {
  it('rejects legacy, malformed and missing recipients before starting', async () => {
    const legacyIdentity = await age.generateX25519Identity()
    const legacyRecipient = await age.identityToRecipient(legacyIdentity)
    const file = bytesToFile(textEncoder.encode('hello'), 'a.txt')

    for (const recipient of [legacyRecipient, 'not-a-recipient', '']) {
      const run = await runJob({ type: 'encrypt/hybrid', file, recipient })
      expectFailure(run, 'invalid-recipient')
      expect(run.started).toBe(false)
      expect(run.messages.map((message) => message.type)).toEqual(['error'])
    }
  })

  it('rejects missing, empty and malformed identities with invalid-identity', async () => {
    const { recipient } = await generateHybridKeyPair()
    const file = bytesToFile(textEncoder.encode('hello'), 'a.txt')
    const encRun = await runJob({ type: 'encrypt/hybrid', file, recipient })
    const ciphertext = expectCleanSuccess(encRun)

    const cases: string[][] = [[], ['not an identity'], ['AGE-SECRET-KEY-PQ-1…']]
    for (const identities of cases) {
      const run = await runJob({
        type: 'decrypt/identity',
        file: bytesToFile(ciphertext, 'a.age'),
        identities,
      })
      expectFailure(run, 'invalid-identity')
      expect(run.started).toBe(false)
    }
  })

  it('reports a wrong identity as decrypt-failed, before started', async () => {
    const pair = await generateHybridKeyPair()
    const other = await generateHybridKeyPair()
    const plaintext = textEncoder.encode('sealed to pair only')
    const encRun = await runJob({
      type: 'encrypt/hybrid',
      file: bytesToFile(plaintext, 'a.txt'),
      recipient: pair.recipient,
    })
    const ciphertext = expectCleanSuccess(encRun)

    const run = await runJob({
      type: 'decrypt/identity',
      file: bytesToFile(ciphertext, 'a.age'),
      identities: [other.identity],
    })
    expectFailure(run, 'decrypt-failed')
    expect(run.started).toBe(false)
    expect(run.chunks).toHaveLength(0)
  }, 20_000)

  it('rejects empty and non-age files as invalid-file', async () => {
    const { identity } = await generateHybridKeyPair()

    const emptyRun = await runJob({
      type: 'decrypt/identity',
      file: bytesToFile(new Uint8Array(0), 'empty.age'),
      identities: [identity],
    })
    expectFailure(emptyRun, 'invalid-file')
    expect(emptyRun.started).toBe(false)

    const junkRun = await runJob({
      type: 'decrypt/identity',
      file: bytesToFile(textEncoder.encode('this is definitely not an age file'), 'junk.age'),
      identities: [identity],
    })
    expectFailure(junkRun, 'invalid-file')
    expect(junkRun.started).toBe(false)
  })

  it('rejects a missing/unreadable file object as invalid-file', async () => {
    const { recipient } = await generateHybridKeyPair()
    const run = await runJob({
      type: 'encrypt/hybrid',
      // Deliberately malformed at runtime: the job came from another realm or a bug.
      file: null as unknown as File,
      recipient,
    })
    expectFailure(run, 'invalid-file')
    expect(run.started).toBe(false)
  })

  it('fails gracefully on a corrupt header version (invalid-file)', async () => {
    const pair = await generateHybridKeyPair()
    const encRun = await runJob({
      type: 'encrypt/hybrid',
      file: bytesToFile(textEncoder.encode('integrity matters'), 'a.txt'),
      recipient: pair.recipient,
    })
    const ciphertext = expectCleanSuccess(encRun)

    const corruptVersion = ciphertext.slice()
    corruptVersion[0] ^= 0x20 // 'a' → 'A'
    const run = await runJob({
      type: 'decrypt/identity',
      file: bytesToFile(corruptVersion, 'corrupt.age'),
      identities: [pair.identity],
    })
    expectFailure(run, 'invalid-file')
    expect(run.started).toBe(false)
  })

  it('reports malformed scrypt stanza syntax as invalid-file, not decrypt-failed', async () => {
    const run = await runJob({
      type: 'decrypt/passphrase',
      file: bytesToFile(scryptHeaderWithWorkFactor('not-a-number'), 'malformed-scrypt.age'),
      passphrase: 'any passphrase long enough',
    })
    expectFailure(run, 'invalid-file')
    expect(run.started).toBe(false)
    expect(run.chunks).toHaveLength(0)
  })

  it('fails gracefully when the header MAC is tampered (decrypt-failed)', async () => {
    const pair = await generateHybridKeyPair()
    const encRun = await runJob({
      type: 'encrypt/hybrid',
      file: bytesToFile(textEncoder.encode('integrity matters'), 'a.txt'),
      recipient: pair.recipient,
    })
    const ciphertext = expectCleanSuccess(encRun)

    const macLine = indexOfBytes(ciphertext, '--- ')
    expect(macLine).toBeGreaterThan(0)
    const mutated = ciphertext.slice()
    mutated[macLine + 4] = mutated[macLine + 4] === 0x41 ? 0x42 : 0x41 // A ↔ B in the MAC base64

    const run = await runJob({
      type: 'decrypt/identity',
      file: bytesToFile(mutated, 'bad-mac.age'),
      identities: [pair.identity],
    })
    expectFailure(run, 'decrypt-failed')
    expect(run.started).toBe(false)
    expect(run.chunks).toHaveLength(0)
  })

  it('fails gracefully when the payload is tampered (decrypt-failed, after started)', async () => {
    const pair = await generateHybridKeyPair()
    const encRun = await runJob({
      type: 'encrypt/hybrid',
      file: bytesToFile(textEncoder.encode('the last byte is protected'), 'a.txt'),
      recipient: pair.recipient,
    })
    const ciphertext = expectCleanSuccess(encRun)

    const tampered = flipByte(ciphertext, ciphertext.byteLength - 1)
    const run = await runJob({
      type: 'decrypt/identity',
      file: bytesToFile(tampered, 'tampered.age'),
      identities: [pair.identity],
    })
    expectFailure(run, 'decrypt-failed')
    // The header was valid, so `started` came first; the failure arrives while
    // reading the authenticated payload. No `done` and no partial success.
    expect(run.started).toBe(true)
    expect(run.messages.map((message) => message.type)).toEqual(['started', 'error'])
    expect(run.chunks).toHaveLength(0)
  }, 20_000)

  it('fails gracefully on a truncated payload (decrypt-failed)', async () => {
    const pair = await generateHybridKeyPair()
    const encRun = await runJob({
      type: 'encrypt/hybrid',
      file: bytesToFile(textEncoder.encode('truncation must be detected'), 'a.txt'),
      recipient: pair.recipient,
    })
    const ciphertext = expectCleanSuccess(encRun)
    const truncated = ciphertext.slice(0, ciphertext.byteLength - 1)

    const run = await runJob({
      type: 'decrypt/identity',
      file: bytesToFile(truncated, 'truncated.age'),
      identities: [pair.identity],
    })
    expectFailure(run, 'decrypt-failed')
    expect(run.done).toBe(false)
  })

  it('still reports a typed error for a malformed job object', async () => {
    const run = await runJob(null as unknown as CryptoJob)
    expectFailure(run, 'unknown')
    expect(run.started).toBe(false)
  })
})
