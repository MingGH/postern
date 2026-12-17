/**
 * Waxwing crypto worker (module Web Worker).
 *
 * The main thread creates one Worker per job and posts
 * `{ type: 'start', jobId, job }`. This worker:
 *
 *   1. validates the job and builds an `age.Encrypter` / `age.Decrypter`
 *      (passphrase encryption uses scrypt work factor 17 → 2^17 = 128 MiB;
 *      passphrase decryption rejects headers above work factor 18 before
 *      running the KDF);
 *   2. feeds `file.stream()` through age's streaming API;
 *   3. reads `output.size(file.size)` for the expected output size;
 *   4. posts `started`, then for every output chunk posts `chunk` with the
 *      `ArrayBuffer` transferred and WAITS for the main thread's `ack` before
 *      pulling the next chunk (backpressure, at most one chunk in flight);
 *   5. posts `done`, or `error` with a typed code if anything fails.
 *
 * The worker never logs, stores or forwards passphrases or identities. They
 * only live in the job message and in local variables for the duration of the
 * job. No network or storage APIs are touched here.
 *
 * `createCryptoWorkerRuntime` and `runCryptoJob` are exported so the exact
 * protocol can be exercised from Vitest (Node) without a real Worker global.
 */

import * as age from 'age-encryption'
import type { ReadableStreamWithSize } from 'age-encryption'
import { extractIdentities, validateHybridRecipient } from '../lib/crypto'
import type { HybridRecipientReason } from '../lib/crypto'
import {
  AGE_HEADER_PREFIX_BYTES,
  MAX_DECRYPT_SCRYPT_LOG_N,
  maxScryptWorkFactor,
} from '../lib/format'
import type {
  AckMessage,
  ChunkMessage,
  CryptoErrorCode,
  CryptoJob,
  CryptoJobType,
  MainToWorkerMessage,
  StartMessage,
  WorkerToMainMessage,
} from '../lib/crypto-worker-protocol'

/* ========================================================================== */
/* Errors                                                                     */
/* ========================================================================== */

/** Internal error carrying one of the protocol's typed error codes. */
class CryptoJobError extends Error {
  readonly code: CryptoErrorCode

  constructor(code: CryptoErrorCode, message: string) {
    super(message)
    this.name = 'CryptoJobError'
    this.code = code
  }
}

function rawErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.length > 0) return error.message
  if (typeof error === 'string' && error.length > 0) return error
  return 'Unknown error'
}

function toCryptoJobError(error: unknown): CryptoJobError {
  if (error instanceof CryptoJobError) return error
  return new CryptoJobError('unknown', rawErrorMessage(error))
}

const RECIPIENT_MESSAGES: Record<HybridRecipientReason, string> = {
  empty: 'Enter a recipient public key.',
  'legacy-recipient':
    'This is a legacy age1 recipient. Waxwing only encrypts to post-quantum hybrid recipients beginning with age1pq1…',
  'invalid-recipient': 'This is not a valid age1pq1… post-quantum hybrid recipient.',
}

const IDENTITY_MESSAGE =
  'No valid age identity was found. Paste an identity beginning with AGE-SECRET-KEY-PQ-1… (a legacy AGE-SECRET-KEY-1… identity is also accepted).'

/* ========================================================================== */
/* Input validation                                                           */
/* ========================================================================== */

/** Structural check (also works for a File structured-cloned into the worker). */
function isFileLike(value: unknown): value is File {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Partial<File>
  return (
    typeof candidate.stream === 'function' &&
    typeof candidate.size === 'number' &&
    Number.isFinite(candidate.size) &&
    candidate.size >= 0
  )
}

function requireFile(file: unknown, jobType: CryptoJobType): File {
  if (!isFileLike(file)) {
    throw new CryptoJobError('invalid-file', 'No readable file was provided.')
  }
  // An empty plaintext is a legitimate file to encrypt; an empty ciphertext
  // can never be an age file (it has no header).
  if (jobType.startsWith('decrypt/') && file.size === 0) {
    throw new CryptoJobError('invalid-file', 'The file is empty.')
  }
  return file
}

function requirePassphrase(passphrase: unknown): string {
  if (typeof passphrase !== 'string' || passphrase.trim().length === 0) {
    throw new CryptoJobError('empty-passphrase', 'Enter a passphrase.')
  }
  // Never trim the passphrase itself: whitespace is part of the secret.
  return passphrase
}

/**
 * Turn the job's `identities` into canonical, checksum-valid identities.
 * Accepts an array (as specified) and tolerates raw pasted text / comments.
 * Hybrid identities come first so they are tried before legacy ones.
 */
function normalizeIdentities(input: unknown): string[] {
  if (Array.isArray(input)) {
    return extractIdentities(input.filter((item): item is string => typeof item === 'string').join('\n'))
  }
  if (typeof input === 'string') return extractIdentities(input)
  return []
}

/* ========================================================================== */
/* Opening the streaming pipeline                                             */
/* ========================================================================== */

interface OpenedOutput {
  stream: ReadableStreamWithSize
  /** Expected output bytes: ciphertext for encrypt, plaintext for decrypt. */
  totalBytes: number
}

/**
 * Decrypt failures happen in two places:
 *  - while the age header is parsed / the file key is unwrapped (this function
 *    throws plain `Error`s from age-encryption), and
 *  - while the payload stream is read (authentication failures).
 * The first group is split into "this is not an age file" (`invalid-file`) and
 * "wrong key or damaged authenticated data" (`decrypt-failed`).
 */
function classifyDecryptOpenError(error: unknown): CryptoJobError {
  if (error instanceof CryptoJobError) return error

  const raw = rawErrorMessage(error)

  // Credential mismatch and authenticated-header failures are decryption
  // failures, not malformed files. Check these before the generic syntax
  // patterns below ("invalid header HMAC" starts with "invalid header").
  if (raw.includes('no identity matched')) {
    return new CryptoJobError(
      'decrypt-failed',
      'No passphrase or identity matched this file. Check the passphrase or identity key and try again.',
    )
  }

  if (raw.includes('invalid header HMAC')) {
    return new CryptoJobError(
      'decrypt-failed',
      'The file header failed authentication. It may be corrupted or modified.',
    )
  }

  // `decrypter.decrypt()` only parses the header and unwraps the file key
  // before resolving. Any other error at this stage — a bad version line,
  // malformed stanza/CBOR syntax, an invalid or unsupported scrypt stanza, an
  // impossible length — means this is not a usable age v1 file. Do not blame
  // the user's passphrase or identity for malformed container syntax.
  return new CryptoJobError(
    'invalid-file',
    'This does not look like a valid age v1 file. It may be damaged or truncated.',
  )
}

/**
 * A hostile passphrase file could declare a very high scrypt work factor. The
 * library caps that at logN 20 (1 GiB), but even 19–20 can OOM a phone before
 * the passphrase is authenticated. Read only the header prefix and reject
 * anything above our documented decrypt limit before calling into age.
 *
 * Passphrase files must contain scrypt as the only recipient stanza, so the
 * stanza is always near the start of the header. A longer/odd header is left
 * for age's parser to reject before it ever runs scrypt.
 */
async function assertBoundedScryptWorkFactor(file: File): Promise<void> {
  let prefix: string
  try {
    prefix = await file.slice(0, AGE_HEADER_PREFIX_BYTES).text()
  } catch {
    // Let the normal open path classify an unreadable file.
    return
  }

  const workFactor = maxScryptWorkFactor(prefix)
  if (workFactor !== null && workFactor > MAX_DECRYPT_SCRYPT_LOG_N) {
    throw new CryptoJobError(
      'work-factor-too-high',
      `This passphrase file requests scrypt work factor ${workFactor}; Waxwing opens at most ${MAX_DECRYPT_SCRYPT_LOG_N}.`,
    )
  }
}

async function openEncryption(job: Extract<CryptoJob, { type: `encrypt/${string}` }>): Promise<OpenedOutput> {
  const file = requireFile(job.file, job.type)
  const encrypter = new age.Encrypter()

  if (job.type === 'encrypt/passphrase') {
    encrypter.setPassphrase(requirePassphrase(job.passphrase))
    // 2^17 → scrypt N = 131,072, r = 8, p = 1 → 128 MiB of memory. age's
    // default is 2^18 (256 MiB); 17 is the balanced browser choice.
    encrypter.setScryptWorkFactor(17)
  } else {
    const validation = validateHybridRecipient(job.recipient)
    if (!validation.ok) {
      throw new CryptoJobError('invalid-recipient', RECIPIENT_MESSAGES[validation.reason])
    }
    // Only the normalised recipient ever reaches age; legacy age1… recipients
    // were rejected above by validateHybridRecipient.
    encrypter.addRecipient(validation.recipient)
  }

  let stream: ReadableStreamWithSize
  try {
    stream = await encrypter.encrypt(file.stream())
  } catch (error) {
    throw new CryptoJobError('unknown', `Could not start encryption: ${rawErrorMessage(error)}`)
  }

  let totalBytes: number
  try {
    totalBytes = stream.size(file.size)
  } catch (error) {
    throw new CryptoJobError('unknown', `Could not determine the encrypted size: ${rawErrorMessage(error)}`)
  }

  return { stream, totalBytes }
}

async function openDecryption(job: Extract<CryptoJob, { type: `decrypt/${string}` }>): Promise<OpenedOutput> {
  const file = requireFile(job.file, job.type)
  const decrypter = new age.Decrypter()

  if (job.type === 'decrypt/passphrase') {
    const passphrase = requirePassphrase(job.passphrase)
    // Check the declared KDF cost before age can run scrypt on a hostile header.
    await assertBoundedScryptWorkFactor(file)
    decrypter.addPassphrase(passphrase)
  } else {
    const identities = normalizeIdentities(job.identities)
    if (identities.length === 0) throw new CryptoJobError('invalid-identity', IDENTITY_MESSAGE)
    for (const identity of identities) {
      try {
        decrypter.addIdentity(identity)
      } catch {
        throw new CryptoJobError('invalid-identity', IDENTITY_MESSAGE)
      }
    }
  }

  let stream: ReadableStreamWithSize
  try {
    // Resolves once the header has been parsed and the file key unwrapped;
    // wrong passphrases / identities fail here, before `started` is posted.
    stream = await decrypter.decrypt(file.stream())
  } catch (error) {
    throw classifyDecryptOpenError(error)
  }

  let totalBytes: number
  try {
    totalBytes = stream.size(file.size)
  } catch {
    throw new CryptoJobError('invalid-file', 'The encrypted file is incomplete or malformed.')
  }
  if (!Number.isFinite(totalBytes) || totalBytes < 0) {
    throw new CryptoJobError('invalid-file', 'The encrypted file is incomplete or malformed.')
  }

  return { stream, totalBytes }
}

async function openCryptoStream(job: CryptoJob): Promise<OpenedOutput> {
  if (job.type === 'encrypt/passphrase' || job.type === 'encrypt/hybrid') {
    return openEncryption(job)
  }
  if (job.type === 'decrypt/passphrase' || job.type === 'decrypt/identity') {
    return openDecryption(job)
  }
  throw new CryptoJobError('unknown', 'Unknown crypto job type.')
}

/* ========================================================================== */
/* Chunk pump (backpressure)                                                  */
/* ========================================================================== */

/**
 * Return an ArrayBuffer that can be transferred without detaching anything
 * the stream implementation still needs. age emits exactly-sized buffers, so
 * the common path is zero-copy; a subarray view would be copied out.
 */
function toTransferableBuffer(chunk: Uint8Array): ArrayBuffer {
  const { buffer, byteOffset, byteLength } = chunk
  if (buffer instanceof ArrayBuffer && byteOffset === 0 && byteLength === buffer.byteLength) {
    return buffer
  }
  const copy = new Uint8Array(byteLength)
  copy.set(chunk)
  return copy.buffer
}

export interface CryptoJobContext {
  jobId: string
  /** Send a protocol message to the main thread. */
  post: (message: WorkerToMainMessage, transfer?: Transferable[]) => void
  /** Resolves when the main thread has acknowledged `sequence`. */
  waitForAck: (sequence: number) => Promise<void>
}

async function pumpOutput(
  stream: ReadableStreamWithSize,
  jobType: CryptoJobType,
  context: CryptoJobContext,
): Promise<void> {
  const { jobId, post, waitForAck } = context
  const reader = stream.getReader()
  let sequence = 0
  let failed = false

  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break

      if (!(value instanceof Uint8Array)) {
        throw new CryptoJobError(
          jobType.startsWith('decrypt/') ? 'decrypt-failed' : 'unknown',
          'The output stream produced an unexpected chunk.',
        )
      }

      // Transfer the chunk to the main thread, then WAIT for its ack before
      // pulling the next chunk. This bounds worker-side buffering; the main
      // thread still assembles chunks for the final download Blob.
      const buffer = toTransferableBuffer(value)
      const message: ChunkMessage = { type: 'chunk', jobId, sequence, buffer }
      post(message, [buffer])
      await waitForAck(sequence)
      sequence += 1
    }
  } catch (error) {
    failed = true
    if (error instanceof CryptoJobError) throw error
    if (jobType.startsWith('decrypt/')) {
      // Authentication failure on the payload ("invalid tag"), truncation, etc.
      throw new CryptoJobError(
        'decrypt-failed',
        'Decryption failed while reading the file. It may be corrupted, modified or truncated.',
      )
    }
    throw new CryptoJobError('unknown', `Could not read the encrypted output: ${rawErrorMessage(error)}`)
  } finally {
    if (failed) {
      // Release the upstream file reader; an errored stream may not cancel cleanly.
      await reader.cancel().catch(() => undefined)
    }
    reader.releaseLock()
  }
}

/**
 * Run one crypto job against the given transport. Never rejects: every
 * failure is reported as an `error` message (after `started` when the output
 * stream was already opened, otherwise before it).
 *
 * Exported for tests; the worker bootstrap below calls it via the runtime.
 */
export async function runCryptoJob(job: CryptoJob, context: CryptoJobContext): Promise<void> {
  const { jobId, post } = context
  try {
    if (typeof job !== 'object' || job === null || typeof job.type !== 'string') {
      throw new CryptoJobError('unknown', 'The crypto job was malformed.')
    }

    const opened = await openCryptoStream(job)
    post({ type: 'started', jobId, totalBytes: opened.totalBytes })

    await pumpOutput(opened.stream, job.type, context)
    post({ type: 'done', jobId })
  } catch (error) {
    const jobError = toCryptoJobError(error)
    post({ type: 'error', jobId, code: jobError.code, message: jobError.message })
  }
}

/* ========================================================================== */
/* Worker runtime + bootstrap                                                 */
/* ========================================================================== */

export interface CryptoWorkerRuntime {
  /** Feed one structured-cloned message from the main thread into the worker. */
  handleMessage: (message: MainToWorkerMessage) => void
  /** Resolves once every job started through this runtime has settled. */
  whenIdle: () => Promise<void>
}

/**
 * State machine that turns `start` / `ack` messages into `started` / `chunk` /
 * `done` / `error` replies. Separate from the Worker global so it can be
 * driven directly from Node in tests.
 *
 * `postMessage` must deliver synchronously or asynchronously, but the ack for
 * a chunk is allowed to arrive either before or after `waitForAck` registers
 * (early acks are remembered).
 */
export function createCryptoWorkerRuntime(
  postMessage: (message: WorkerToMainMessage, transfer?: Transferable[]) => void,
): CryptoWorkerRuntime {
  let queue: Promise<void> = Promise.resolve()
  let activeJobId: string | null = null
  const ackWaiters = new Map<number, () => void>()
  const earlyAcks = new Set<number>()

  const waitForAck = (sequence: number): Promise<void> => {
    if (earlyAcks.delete(sequence)) return Promise.resolve()
    return new Promise<void>((resolve) => {
      ackWaiters.set(sequence, resolve)
    })
  }

  const receiveAck = (message: AckMessage): void => {
    if (activeJobId !== message.jobId) return
    const resolve = ackWaiters.get(message.sequence)
    if (resolve) {
      ackWaiters.delete(message.sequence)
      resolve()
    } else {
      // The main thread answered before runCryptoJob reached waitForAck.
      earlyAcks.add(message.sequence)
    }
  }

  const start = (message: StartMessage): void => {
    const jobId = typeof message.jobId === 'string' ? message.jobId : ''
    const job = message.job

    // Serialise jobs in case a Worker is reused: one job at a time.
    queue = queue.then(async () => {
      activeJobId = jobId
      try {
        await runCryptoJob(job, { jobId, post: postMessage, waitForAck })
      } finally {
        activeJobId = null
        ackWaiters.clear()
        earlyAcks.clear()
      }
    })
  }

  const handleMessage = (message: MainToWorkerMessage): void => {
    if (typeof message !== 'object' || message === null) return
    if (message.type === 'start') start(message)
    else if (message.type === 'ack') receiveAck(message)
  }

  return { handleMessage, whenIdle: () => queue }
}

/* ========================================================================== */
/* Module-worker bootstrap                                                    */
/* ========================================================================== */

interface WorkerScopeLike {
  onmessage: ((event: MessageEvent<MainToWorkerMessage>) => void) | null
  postMessage: (message: WorkerToMainMessage, transfer?: Transferable[]) => void
}

/**
 * True only inside a dedicated/module Worker: `postMessage` exists and there is
 * no `document` (a window also has `postMessage`, so the document check keeps
 * the module inert if it is ever imported on the main thread or in Node).
 */
function isWorkerGlobalScope(): boolean {
  const candidate = globalThis as unknown as Partial<WorkerScopeLike> & { document?: unknown }
  return typeof candidate.postMessage === 'function' && typeof candidate.document === 'undefined'
}

if (isWorkerGlobalScope()) {
  const scope = globalThis as unknown as WorkerScopeLike
  const runtime = createCryptoWorkerRuntime((message, transfer) => {
    if (transfer !== undefined && transfer.length > 0) scope.postMessage(message, transfer)
    else scope.postMessage(message)
  })

  scope.onmessage = (event: MessageEvent<MainToWorkerMessage>) => {
    runtime.handleMessage(event.data)
  }
}
