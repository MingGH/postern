/**
 * Message protocol between the main thread and the Waxwing crypto worker.
 *
 * One Worker is created per job. The main thread posts a single `start`
 * message and then acknowledges every chunk the worker sends. The worker
 * never has more than one un-acknowledged chunk in flight: it waits for the
 * matching `ack` before pulling the next chunk out of the output stream
 * (backpressure).
 *
 * Every message is a plain structured-cloneable object. Chunk buffers are
 * `ArrayBuffer`s that are *transferred* (zero-copy) from the worker to the
 * main thread, so a received buffer must be consumed before the next chunk
 * arrives.
 *
 * Happy path:            start → started → chunk* → done
 * Failure before start:  start → error
 * Failure after start:   start → started → chunk* → error
 * (A failure never produces `done`; `error` is terminal.)
 */

/** Discriminator for the four supported crypto jobs. */
export type CryptoJobType =
  | 'encrypt/passphrase'
  | 'encrypt/hybrid'
  | 'decrypt/passphrase'
  | 'decrypt/identity'

export interface EncryptPassphraseJob {
  type: 'encrypt/passphrase'
  /** File selected by the user. Structured-cloned to the worker. */
  file: File
  /** Passphrase. Never logged, persisted or sent anywhere except the worker. */
  passphrase: string
}

export interface EncryptHybridJob {
  type: 'encrypt/hybrid'
  /** File selected by the user. Structured-cloned to the worker. */
  file: File
  /** Post-quantum hybrid recipient, beginning with `age1pq1...`. */
  recipient: string
}

export interface DecryptPassphraseJob {
  type: 'decrypt/passphrase'
  /** `.age` file selected by the user. Structured-cloned to the worker. */
  file: File
  /** Passphrase. Never logged, persisted or sent anywhere except the worker. */
  passphrase: string
}

export interface DecryptIdentityJob {
  type: 'decrypt/identity'
  /** `.age` file selected by the user. Structured-cloned to the worker. */
  file: File
  /**
   * One or more identities (`AGE-SECRET-KEY-PQ-1...` and/or legacy
   * `AGE-SECRET-KEY-1...`). Never logged or persisted.
   */
  identities: string[]
}

/** The `job` payload of a `start` message. Discriminated by `type`. */
export type CryptoJob =
  | EncryptPassphraseJob
  | EncryptHybridJob
  | DecryptPassphraseJob
  | DecryptIdentityJob

/**
 * Typed failure codes carried by `error` messages. UI copy should be chosen
 * from the code; `message` is an English diagnostic only.
 *
 * - `invalid-recipient`  recipient is empty, malformed, or not `age1pq1...`
 *                        (legacy `age1...` / tag recipients are rejected)
 * - `invalid-identity`   no usable `AGE-SECRET-KEY-...` identity was supplied
 * - `decrypt-failed`     wrong passphrase/identity, or the header/payload
 *                        failed authentication (tampered, corrupted, truncated)
 * - `invalid-file`       missing/unreadable file, empty ciphertext, or bytes
 *                        that are not an age v1 file
 * - `work-factor-too-high` a passphrase file declares scrypt logN > 18
 *                        (above Waxwing's bounded decrypt limit)
 * - `empty-passphrase`   passphrase is empty or whitespace only
 * - `unknown`            anything unexpected
 */
export const CRYPTO_ERROR_CODES = [
  'invalid-recipient',
  'invalid-identity',
  'decrypt-failed',
  'invalid-file',
  'work-factor-too-high',
  'empty-passphrase',
  'unknown',
] as const

export type CryptoErrorCode = (typeof CRYPTO_ERROR_CODES)[number]

/* -------------------------------------------------------------------------- */
/* Main thread → worker                                                        */
/* -------------------------------------------------------------------------- */

export interface StartMessage {
  type: 'start'
  /** Opaque id chosen by the main thread, echoed on every reply. */
  jobId: string
  job: CryptoJob
}

export interface AckMessage {
  type: 'ack'
  jobId: string
  /** Zero-based sequence number of the `chunk` being acknowledged. */
  sequence: number
}

export type MainToWorkerMessage = StartMessage | AckMessage

/* -------------------------------------------------------------------------- */
/* Worker → main thread                                                        */
/* -------------------------------------------------------------------------- */

export interface StartedMessage {
  type: 'started'
  jobId: string
  /**
   * Expected size of the *output*: ciphertext bytes for encrypt jobs,
   * plaintext bytes for decrypt jobs. Computed with
   * `ReadableStreamWithSize.size(file.size)` before any output is read.
   */
  totalBytes: number
}

export interface ChunkMessage {
  type: 'chunk'
  jobId: string
  /** Zero-based, contiguous index of this output chunk. */
  sequence: number
  /** Output bytes, transferred to the main thread. */
  buffer: ArrayBuffer
}

export interface DoneMessage {
  type: 'done'
  jobId: string
}

export interface ErrorMessage {
  type: 'error'
  jobId: string
  code: CryptoErrorCode
  /** English diagnostic. Do not display verbatim in localized UI; use `code`. */
  message: string
}

export type WorkerToMainMessage = StartedMessage | ChunkMessage | DoneMessage | ErrorMessage

/* -------------------------------------------------------------------------- */
/* Convenience aliases                                                         */
/* -------------------------------------------------------------------------- */

export type CryptoWorkerInboundMessage = MainToWorkerMessage
export type CryptoWorkerOutboundMessage = WorkerToMainMessage
export type CryptoWorkerRequest = MainToWorkerMessage
export type CryptoWorkerResponse = WorkerToMainMessage
export type CryptoWorkerStartedMessage = StartedMessage
export type CryptoWorkerChunkMessage = ChunkMessage
export type CryptoWorkerDoneMessage = DoneMessage
export type CryptoWorkerErrorMessage = ErrorMessage
