import clsx from 'clsx'
import {
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileArchive,
  FileAudio,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
  KeyRound,
  LockKeyhole,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  Upload,
  X,
} from 'lucide-react'
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type KeyboardEvent,
} from 'react'
import { useTranslation } from 'react-i18next'
import {
  validateHybridRecipient,
  validatePassphrase,
  extractIdentities,
  generatePassphrase,
} from '../lib/crypto'
import type { CryptoErrorCode, CryptoJob, MainToWorkerMessage, WorkerToMainMessage } from '../lib/crypto-worker-protocol'
import type { HybridKeyPair } from '../lib/crypto'
import { copyText, downloadFromUrl } from '../lib/download'
import {
  decryptedFileName,
  encryptedFileName,
  formatBytes,
  hasAgeV1Magic,
  progressPercent,
} from '../lib/format'
import { normalizeLocale } from '../i18n'

type Direction = 'encrypt' | 'decrypt'
type EncryptMethod = 'passphrase' | 'hybrid'
type DecryptMethod = 'passphrase' | 'identity'
type Phase = 'idle' | 'processing' | 'success'

interface SuccessState {
  url: string
  fileName: string
  size: number
  direction: Direction
  method: EncryptMethod | DecryptMethod
}

interface Notice {
  text: string
  id: number
}

interface RecipientSignal {
  recipient: string
  nonce: number
}

interface SealToolProps {
  sessionKeys: HybridKeyPair | null
  onOpenKeyStudio: () => void
  recipientSignal: RecipientSignal | null
}

function fileTypeIcon(file: File) {
  const mime = file.type
  if (mime.startsWith('image/')) return FileImage
  if (mime.startsWith('audio/')) return FileAudio
  if (mime.startsWith('video/')) return FileVideo
  if (mime.includes('zip') || mime.includes('compressed') || mime.includes('tar')) return FileArchive
  if (mime.includes('spreadsheet') || mime.includes('excel')) return FileSpreadsheet
  if (mime.includes('javascript') || mime.includes('json') || mime.includes('xml')) return FileCode2
  const name = file.name.toLowerCase()
  if (/\.(png|jpe?g|gif|webp|avif|svg|heic)$/.test(name)) return FileImage
  if (/\.(mp3|wav|flac|m4a|aac|ogg)$/.test(name)) return FileAudio
  if (/\.(mp4|mov|mkv|webm|avi)$/.test(name)) return FileVideo
  if (/\.(zip|gz|tgz|rar|7z|tar)$/.test(name)) return FileArchive
  if (/\.(csv|xlsx?|numbers)$/.test(name)) return FileSpreadsheet
  if (/\.(js|ts|tsx|jsx|json|html|css|py|go|rs|sh)$/.test(name)) return FileCode2
  return FileText
}

function errorKeyForCode(code: CryptoErrorCode): string {
  switch (code) {
    case 'invalid-recipient':
      return 'tool.errors.recipientInvalid'
    case 'invalid-identity':
      return 'tool.errors.identityInvalid'
    case 'decrypt-failed':
      return 'tool.errors.decryptFailed'
    case 'invalid-file':
      return 'tool.errors.invalidFile'
    case 'work-factor-too-high':
      return 'tool.errors.workFactorTooHigh'
    case 'empty-passphrase':
      return 'tool.errors.passphraseRequired'
    default:
      return 'tool.errors.unknown'
  }
}

export function SealTool({ sessionKeys, onOpenKeyStudio, recipientSignal }: SealToolProps) {
  const { t, i18n } = useTranslation()
  const language = normalizeLocale(i18n.resolvedLanguage ?? i18n.language)

  const [tab, setTab] = useState<Direction>('encrypt')
  const [encryptMethod, setEncryptMethod] = useState<EncryptMethod>('passphrase')
  const [decryptMethod, setDecryptMethod] = useState<DecryptMethod>('passphrase')
  const [file, setFile] = useState<File | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [phase, setPhase] = useState<Phase>('idle')
  const [progress, setProgress] = useState(0)
  const [success, setSuccess] = useState<SuccessState | null>(null)
  const [errorKey, setErrorKey] = useState<string | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [isClassifyingFile, setIsClassifyingFile] = useState(false)

  const [passphrase, setPassphrase] = useState('')
  const [showPassphrase, setShowPassphrase] = useState(false)
  const [passphraseGenerated, setPassphraseGenerated] = useState(false)
  const [recipient, setRecipient] = useState('')
  const [identity, setIdentity] = useState('')
  const [showIdentity, setShowIdentity] = useState(false)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const identityInputRef = useRef<HTMLInputElement>(null)
  const jobRef = useRef<{ worker: Worker; jobId: string } | null>(null)
  const selectionSeqRef = useRef(0)
  const pendingSelectionRef = useRef<number | null>(null)

  const notify = (text: string) => {
    setNotice({ text, id: Date.now() })
  }

  function clearPassphraseInput() {
    setPassphrase('')
    setShowPassphrase(false)
    setPassphraseGenerated(false)
  }

  function clearPendingSelection() {
    pendingSelectionRef.current = null
    setIsClassifyingFile(false)
  }

  const stopWorker = () => {
    const current = jobRef.current
    if (current) {
      current.worker.terminate()
      jobRef.current = null
    }
  }

  useEffect(() => {
    return () => {
      stopWorker()
    }
  }, [])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 5000)
    return () => window.clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    const url = success?.url
    if (!url) return
    return () => URL.revokeObjectURL(url)
  }, [success?.url])

  // A key generated in the global Key Studio can be pushed into this form.
  useEffect(() => {
    if (!recipientSignal) return
    selectionSeqRef.current += 1
    clearPendingSelection()
    stopWorker()
    setTab('encrypt')
    setEncryptMethod('hybrid')
    setRecipient(recipientSignal.recipient)
    setPhase('idle')
    setSuccess(null)
    setProgress(0)
    setErrorKey(null)
    clearPassphraseInput()
  }, [recipientSignal])

  function switchTab(next: Direction) {
    if (next === tab || phase === 'processing') return
    selectionSeqRef.current += 1
    clearPendingSelection()
    stopWorker()
    setTab(next)
    setFile(null)
    clearPassphraseInput()
    setPhase('idle')
    setSuccess(null)
    setProgress(0)
    setErrorKey(null)
    setNotice(null)
  }

  function removeFile() {
    selectionSeqRef.current += 1
    clearPendingSelection()
    setFile(null)
  }

  // Sealed content — not the filename — decides whether to auto-switch to
  // Decrypt. A plain file that happens to end in .age stays on Encrypt and can
  // be sealed, while an actual .age file with any name can be opened.
  async function chooseFile(
    next: File | null | undefined,
    fromDrop = false,
    extraNotice?: string,
  ) {
    if (!next) return
    if (fromDrop && next.type === '' && next.size === 0 && !next.name) return

    const selectionId = ++selectionSeqRef.current
    pendingSelectionRef.current = selectionId
    setIsClassifyingFile(true)
    setErrorKey(null)
    setNotice(null)

    let autoDecrypt = false
    if (tab === 'encrypt') {
      autoDecrypt = await hasAgeV1Magic(next)
      // A newer selection, tab switch, removal or key signal now owns the UI.
      if (selectionSeqRef.current !== selectionId) return
    }

    pendingSelectionRef.current = null
    setIsClassifyingFile(false)

    if (autoDecrypt) {
      setTab('decrypt')
      clearPassphraseInput()
    }
    setFile(next)

    if (autoDecrypt) {
      const autoNotice = t('tool.toasts.autoDecrypt')
      setNotice({
        text: extraNotice ? `${autoNotice} ${extraNotice}` : autoNotice,
        id: Date.now(),
      })
    } else if (extraNotice) {
      setNotice({ text: extraNotice, id: Date.now() })
    }
  }

  function handleFileInput(event: ChangeEvent<HTMLInputElement>) {
    const next = event.currentTarget.files?.[0]
    if (next) void chooseFile(next)
    event.currentTarget.value = ''
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setIsDragging(false)
    const files = Array.from(event.dataTransfer.files)
    if (files.length === 0) {
      setErrorKey('tool.errors.fileRequired')
      return
    }
    // Pass the batch notice into the selection so it survives the async magic
    // check and is combined with the auto-switch notice when both apply.
    const extraNotice = files.length > 1 ? t('tool.toasts.oneFile') : undefined
    void chooseFile(files[0], true, extraNotice)
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return
    setIsDragging(false)
  }

  function generateAndSetPassphrase() {
    setPassphrase(generatePassphrase(6))
    setShowPassphrase(true)
    setPassphraseGenerated(true)
    setErrorKey(null)
  }

  async function handleCopyPassphrase() {
    const ok = await copyText(passphrase)
    notify(t(ok ? 'tool.toasts.copied' : 'tool.toasts.copyFailed'))
  }

  async function handleIdentityImport(event: ChangeEvent<HTMLInputElement>) {
    const source = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!source) return
    try {
      const text = await source.text()
      const identities = extractIdentities(text)
      if (identities.length === 0) {
        notify(t('tool.toasts.identityFileEmpty'))
        return
      }
      setIdentity(identities.join('\n'))
      setShowIdentity(false)
      setErrorKey(null)
      notify(t('tool.toasts.identityFileLoaded'))
    } catch {
      notify(t('tool.toasts.identityFileEmpty'))
    }
  }

  function useSessionIdentity() {
    if (!sessionKeys) return
    setIdentity(sessionKeys.identity)
    setShowIdentity(false)
    setErrorKey(null)
  }

  function startJob(
    job: CryptoJob,
    outputName: string,
    direction: Direction,
    usedMethod: EncryptMethod | DecryptMethod,
  ) {
    // A file selection whose async magic check is still pending must not switch
    // tabs or replace the file after this job has started.
    selectionSeqRef.current += 1
    clearPendingSelection()
    stopWorker()
    setPhase('processing')
    setProgress(0)
    setErrorKey(null)
    setSuccess(null)
    setNotice(null)

    let worker: Worker
    try {
      worker = new Worker(new URL('../workers/crypto.worker.ts', import.meta.url), {
        type: 'module',
      })
    } catch {
      setPhase('idle')
      setErrorKey('tool.errors.workerUnavailable')
      return
    }

    const jobId =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `job-${Date.now()}-${Math.random().toString(36).slice(2)}`

    jobRef.current = { worker, jobId }
    const chunks: BlobPart[] = []
    let totalBytes = 0
    let receivedBytes = 0
    let lastPercent = -1

    const isCurrent = () => jobRef.current?.worker === worker

    const finishWithError = (code: CryptoErrorCode) => {
      if (!isCurrent()) return
      worker.terminate()
      jobRef.current = null
      setPhase('idle')
      setProgress(0)
      setErrorKey(errorKeyForCode(code))
    }

    worker.onmessage = (event: MessageEvent<WorkerToMainMessage>) => {
      const message = event.data
      if (!isCurrent() || message.jobId !== jobId) return

      if (message.type === 'started') {
        totalBytes = message.totalBytes
        setProgress(totalBytes === 0 ? 0 : progressPercent(receivedBytes, totalBytes))
        return
      }

      if (message.type === 'chunk') {
        chunks.push(new Uint8Array(message.buffer))
        receivedBytes += message.buffer.byteLength
        const percent = totalBytes > 0 ? progressPercent(receivedBytes, totalBytes) : 0
        if (percent !== lastPercent) {
          lastPercent = percent
          setProgress(Math.min(percent, 99))
        }
        const ack: MainToWorkerMessage = {
          type: 'ack',
          jobId,
          sequence: message.sequence,
        }
        worker.postMessage(ack)
        return
      }

      if (message.type === 'done') {
        if (!isCurrent()) return
        worker.terminate()
        jobRef.current = null

        const blob = new Blob(chunks, { type: 'application/octet-stream' })
        const url = URL.createObjectURL(blob)
        const result: SuccessState = {
          url,
          fileName: outputName,
          size: blob.size,
          direction,
          method: usedMethod,
        }
        setSuccess(result)
        setProgress(100)
        setPhase('success')
        setPassphrase('')
        setShowPassphrase(false)
        setPassphraseGenerated(false)
        downloadFromUrl(url, outputName)
        return
      }

      if (message.type === 'error') {
        finishWithError(message.code)
      }
    }

    worker.onerror = () => {
      if (!isCurrent()) return
      worker.terminate()
      jobRef.current = null
      setPhase('idle')
      setProgress(0)
      setErrorKey('tool.errors.workerUnavailable')
    }

    worker.onmessageerror = () => {
      finishWithError('unknown')
    }

    const start: MainToWorkerMessage = { type: 'start', jobId, job }
    try {
      worker.postMessage(start)
    } catch {
      finishWithError('unknown')
    }
  }

  function handleSubmit() {
    // Never submit the previous file while the newly picked file's magic check
    // is still in flight (the Submit button is disabled for the same interval).
    if (pendingSelectionRef.current !== null) return
    if (!file) {
      setErrorKey('tool.errors.fileRequired')
      return
    }

    if (tab === 'encrypt') {
      if (encryptMethod === 'passphrase') {
        const validation = validatePassphrase(passphrase)
        if (!validation.ok) {
          setErrorKey(
            validation.reason === 'empty'
              ? 'tool.errors.passphraseRequired'
              : 'tool.errors.passphraseTooShort',
          )
          return
        }
        const job: CryptoJob = { type: 'encrypt/passphrase', file, passphrase }
        setPassphraseGenerated(false)
        startJob(job, encryptedFileName(file.name), 'encrypt', 'passphrase')
        return
      }

      const validation = validateHybridRecipient(recipient)
      if (!validation.ok) {
        setErrorKey(
          validation.reason === 'empty'
            ? 'tool.errors.recipientRequired'
            : validation.reason === 'legacy-recipient'
              ? 'tool.errors.recipientLegacy'
              : 'tool.errors.recipientInvalid',
        )
        return
      }
      const job: CryptoJob = { type: 'encrypt/hybrid', file, recipient: validation.recipient }
      startJob(job, encryptedFileName(file.name), 'encrypt', 'hybrid')
      return
    }

    if (decryptMethod === 'passphrase') {
      if (passphrase.trim().length === 0) {
        setErrorKey('tool.errors.passphraseRequired')
        return
      }
      const job: CryptoJob = { type: 'decrypt/passphrase', file, passphrase }
      startJob(job, decryptedFileName(file.name), 'decrypt', 'passphrase')
      return
    }

    const identities = extractIdentities(identity)
    if (identities.length === 0) {
      setErrorKey(identity.trim().length === 0 ? 'tool.errors.identityRequired' : 'tool.errors.identityInvalid')
      return
    }
    const job: CryptoJob = { type: 'decrypt/identity', file, identities }
    startJob(job, decryptedFileName(file.name), 'decrypt', 'identity')
  }

  function cancelJob() {
    stopWorker()
    setPhase('idle')
    setProgress(0)
    setNotice(null)
  }

  function resetAfterSuccess() {
    selectionSeqRef.current += 1
    clearPendingSelection()
    stopWorker()
    setPhase('idle')
    setSuccess(null)
    setFile(null)
    setProgress(0)
    setErrorKey(null)
    setNotice(null)
    setPassphrase('')
    setShowPassphrase(false)
    setPassphraseGenerated(false)
  }

  function handleTabsKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (phase === 'processing') return
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const next: Direction = tab === 'encrypt' ? 'decrypt' : 'encrypt'
    switchTab(next)
    window.requestAnimationFrame(() => {
      document.getElementById(`seal-tab-${next}`)?.focus()
    })
  }

  function handleMethodKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']
    if (!keys.includes(event.key)) return
    event.preventDefault()
    const options = Array.from(
      event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('button[role="radio"]') ?? [],
    )
    const next = options[(options.indexOf(event.currentTarget) + 1) % options.length]
    if (tab === 'encrypt') {
      setEncryptMethod((current) => (current === 'passphrase' ? 'hybrid' : 'passphrase'))
    } else {
      setDecryptMethod((current) => (current === 'passphrase' ? 'identity' : 'passphrase'))
    }
    setErrorKey(null)
    window.requestAnimationFrame(() => next?.focus())
  }

  const FileIcon = file ? fileTypeIcon(file) : FileText
  const selectedMethodLabel =
    tab === 'encrypt'
      ? encryptMethod === 'hybrid'
        ? t('tool.methodHybrid')
        : t('tool.methodPassphrase')
      : decryptMethod === 'identity'
        ? t('tool.identityLabel')
        : t('tool.methodPassphrase')

  return (
    <div className="seal-tool" data-testid="seal-tool" aria-busy={phase === 'processing'}>
      <div className="seal-tool__top">
        <p className="seal-tool__eyebrow">
          <span className="seal-tool__eyebrow-mark" aria-hidden="true" />
          {t('tool.eyebrow')}
        </p>
        <span className="seal-tool__badge">
          <ShieldCheck size={14} strokeWidth={2.1} aria-hidden="true" />
          {t('tool.localBadge')}
        </span>
      </div>

      <div className="seal-tool__tabs" role="tablist" aria-label={t('tool.tabsLabel')}>
        <button
          id="seal-tab-encrypt"
          type="button"
          role="tab"
          aria-selected={tab === 'encrypt'}
          aria-controls="seal-panel"
          tabIndex={tab === 'encrypt' ? 0 : -1}
          className={clsx('seal-tab', tab === 'encrypt' && 'is-active')}
          onClick={() => switchTab('encrypt')}
          onKeyDown={handleTabsKeyDown}
          disabled={phase === 'processing'}
        >
          <LockKeyhole size={17} strokeWidth={2} aria-hidden="true" />
          {t('tool.encryptTab')}
        </button>
        <button
          id="seal-tab-decrypt"
          type="button"
          role="tab"
          aria-selected={tab === 'decrypt'}
          aria-controls="seal-panel"
          tabIndex={tab === 'decrypt' ? 0 : -1}
          className={clsx('seal-tab', tab === 'decrypt' && 'is-active')}
          onClick={() => switchTab('decrypt')}
          onKeyDown={handleTabsKeyDown}
          disabled={phase === 'processing'}
        >
          <KeyRound size={17} strokeWidth={2} aria-hidden="true" />
          {t('tool.decryptTab')}
        </button>
      </div>

      <div
        id="seal-panel"
        role="tabpanel"
        aria-labelledby={tab === 'encrypt' ? 'seal-tab-encrypt' : 'seal-tab-decrypt'}
        className="seal-tool__panel"
      >
        {phase === 'processing' && file ? (
          <div className="seal-stage seal-stage--progress" role="group" aria-label={t('accessibility.progressLabel')}>
            <div className="seal-spinner" aria-hidden="true">
              <span className="seal-spinner__ring" />
              <Upload size={28} strokeWidth={1.7} />
            </div>
            <p className="seal-stage__eyebrow">{selectedMethodLabel}</p>
            <h3 className="seal-stage__title">
              {tab === 'encrypt' ? t('tool.encrypting') : t('tool.decrypting')}
            </h3>
            <p className="seal-stage__filename">{file.name}</p>

            <div
              className="progress-track"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
              aria-label={t('accessibility.progressLabel')}
            >
              <span className="progress-track__fill" style={{ width: `${progress}%` }} />
            </div>
            <div className="seal-stage__meta">
              <span>{t('tool.percent', { value: progress })}</span>
              <span>{formatBytes(file.size, language)}</span>
            </div>

            <p className="seal-stage__note">{t('tool.processingNote')}</p>
            <button type="button" className="button button--ghost button--compact" onClick={cancelJob}>
              {t('tool.cancel')}
            </button>
          </div>
        ) : phase === 'success' && success ? (
          <div className="seal-stage seal-stage--success" role="status" aria-live="polite">
            <div className="seal-stage__check" aria-hidden="true">
              <Check size={30} strokeWidth={2.4} />
            </div>
            <h3 className="seal-stage__title">
              {success.direction === 'encrypt'
                ? t('tool.successEncryptTitle')
                : t('tool.successDecryptTitle')}
            </h3>
            <p className="seal-stage__body">
              {success.direction === 'encrypt'
                ? success.method === 'hybrid'
                  ? t('tool.successEncryptHybridBody')
                  : t('tool.successEncryptBody')
                : t('tool.successDecryptBody')}
            </p>

            <div className="seal-result-file">
              <FileText size={18} strokeWidth={1.8} aria-hidden="true" />
              <span className="seal-result-file__name">{success.fileName}</span>
              <span className="seal-result-file__size">{formatBytes(success.size, language)}</span>
            </div>

            <div className="seal-stage__actions">
              <button
                type="button"
                className="button button--lime"
                onClick={() => downloadFromUrl(success.url, success.fileName)}
              >
                <Download size={17} strokeWidth={2.1} aria-hidden="true" />
                {t('tool.downloadAgain')}
              </button>
              <button type="button" className="button button--ghost" onClick={resetAfterSuccess}>
                {success.direction === 'encrypt' ? t('tool.startOverEncrypt') : t('tool.startOverDecrypt')}
              </button>
            </div>

            {success.direction === 'encrypt' ? (
              <p className="seal-stage__reminder">
                {success.method === 'hybrid'
                  ? t('tool.successKeyReminder')
                  : t('tool.successPassphraseReminder')}
              </p>
            ) : null}
            <p className="seal-stage__download-note">{t('tool.successDownloadNote')}</p>
          </div>
        ) : (
          <div className="seal-form">
            <div
              className={clsx(
                'drop-shell',
                isDragging && 'is-dragging',
                file && 'has-file',
              )}
              onDragEnter={(event) => {
                event.preventDefault()
                setIsDragging(true)
              }}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              {file ? (
                <div className="file-card">
                  <span className="file-card__icon" aria-hidden="true">
                    <FileIcon size={27} strokeWidth={1.6} />
                  </span>
                  <span className="file-card__copy">
                    <span className="file-card__name" title={file.name}>
                      {file.name}
                    </span>
                    <span className="file-card__meta">
                      {formatBytes(file.size, language)}
                      <span className="file-card__dot" aria-hidden="true">·</span>
                      {tab === 'encrypt' ? t('tool.fileReadyEncrypt') : t('tool.fileReadyDecrypt')}
                    </span>
                  </span>
                  <span className="file-card__actions">
                    <button
                      type="button"
                      className="icon-button"
                      onClick={() => fileInputRef.current?.click()}
                      aria-label={t('tool.changeFile')}
                      title={t('tool.changeFile')}
                    >
                      <Upload size={16} strokeWidth={1.9} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      onClick={removeFile}
                      aria-label={t('tool.removeFile')}
                      title={t('tool.removeFile')}
                    >
                      <X size={17} strokeWidth={1.9} aria-hidden="true" />
                    </button>
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  className="dropzone"
                  onClick={() => fileInputRef.current?.click()}
                  aria-describedby="dropzone-hint"
                  data-testid="dropzone"
                >
                  <span className="dropzone__seal" aria-hidden="true">
                    <span className="dropzone__seal-ring" />
                    <Upload size={25} strokeWidth={1.7} />
                  </span>
                  <span className="dropzone__title">
                    {isDragging
                      ? t('tool.dropActive')
                      : tab === 'encrypt'
                        ? t('tool.dropEncryptTitle')
                        : t('tool.dropDecryptTitle')}
                  </span>
                  <span className="dropzone__browse">
                    {!isDragging ? t('tool.dropBrowse') : '\u00a0'}
                  </span>
                  <span className="dropzone__hint" id="dropzone-hint">
                    {tab === 'encrypt' ? t('tool.dropEncryptHint') : t('tool.dropDecryptHint')}
                  </span>
                </button>
              )}
              <input
                ref={fileInputRef}
                id="seal-file-input"
                className="visually-hidden"
                type="file"
                tabIndex={-1}
                aria-hidden="true"
                onChange={handleFileInput}
                data-testid="file-input"
              />
            </div>

            {file && file.size > 100 * 1024 * 1024 ? (
              <p className="seal-form__note">{t('tool.largeFileNote')}</p>
            ) : null}

            <div className="seal-form__methods">
              <span className="field-label" id="seal-method-label">
                {tab === 'encrypt' ? t('tool.methodLabel') : t('tool.unlockMethodLabel')}
              </span>
              <div
                className="method-toggle"
                role="radiogroup"
                aria-labelledby="seal-method-label"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={
                    tab === 'encrypt' ? encryptMethod === 'passphrase' : decryptMethod === 'passphrase'
                  }
                  tabIndex={
                    (tab === 'encrypt' ? encryptMethod : decryptMethod) === 'passphrase' ? 0 : -1
                  }
                  className={clsx(
                    'method-toggle__option',
                    (tab === 'encrypt' ? encryptMethod : decryptMethod) === 'passphrase' && 'is-active',
                  )}
                  onKeyDown={handleMethodKeyDown}
                  onClick={() => {
                    if (tab === 'encrypt') setEncryptMethod('passphrase')
                    else setDecryptMethod('passphrase')
                    setErrorKey(null)
                  }}
                >
                  {t('tool.methodPassphrase')}
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={
                    tab === 'encrypt' ? encryptMethod === 'hybrid' : decryptMethod === 'identity'
                  }
                  tabIndex={
                    (tab === 'encrypt' ? encryptMethod : decryptMethod) ===
                    (tab === 'encrypt' ? 'hybrid' : 'identity')
                      ? 0
                      : -1
                  }
                  className={clsx(
                    'method-toggle__option',
                    (tab === 'encrypt' ? encryptMethod : decryptMethod) ===
                      (tab === 'encrypt' ? 'hybrid' : 'identity') && 'is-active',
                  )}
                  onKeyDown={handleMethodKeyDown}
                  onClick={() => {
                    if (tab === 'encrypt') setEncryptMethod('hybrid')
                    else setDecryptMethod('identity')
                    setErrorKey(null)
                  }}
                >
                  {tab === 'encrypt' ? t('tool.methodHybrid') : t('tool.identityLabel')}
                </button>
              </div>
              {tab === 'decrypt' ? (
                <p className="seal-form__hint">{t('tool.decryptModeHint')}</p>
              ) : null}
            </div>

            {tab === 'encrypt' && encryptMethod === 'passphrase' ? (
              <div className="field">
                <div className="field__head">
                  <label htmlFor="seal-passphrase" className="field__label">
                    {t('tool.passphraseLabel')}
                  </label>
                  <button
                    type="button"
                    className="text-button"
                    onClick={generateAndSetPassphrase}
                  >
                    <Sparkles size={14} strokeWidth={2} aria-hidden="true" />
                    {passphraseGenerated ? t('tool.regeneratePassphrase') : t('tool.generatePassphrase')}
                  </button>
                </div>
                <div className="field__control">
                  <input
                    id="seal-passphrase"
                    className="text-input"
                    type={showPassphrase ? 'text' : 'password'}
                    value={passphrase}
                    onChange={(event) => {
                      setPassphrase(event.target.value)
                      setPassphraseGenerated(false)
                      setErrorKey(null)
                    }}
                    placeholder={t('tool.passphrasePlaceholder')}
                    autoComplete="new-password"
                    autoCapitalize="off"
                    spellCheck={false}
                    aria-describedby="passphrase-hint"
                    data-testid="passphrase-input"
                  />
                  <button
                    type="button"
                    className="field__icon-button"
                    onClick={() => setShowPassphrase((value) => !value)}
                    aria-label={showPassphrase ? t('tool.hidePassphrase') : t('tool.showPassphrase')}
                    title={showPassphrase ? t('tool.hidePassphrase') : t('tool.showPassphrase')}
                  >
                    {showPassphrase ? (
                      <EyeOff size={18} strokeWidth={1.9} aria-hidden="true" />
                    ) : (
                      <Eye size={18} strokeWidth={1.9} aria-hidden="true" />
                    )}
                  </button>
                </div>
                <div className="field__hint-row">
                  <p className="field__hint" id="passphrase-hint">
                    {passphraseGenerated ? t('tool.passphraseGenerated') : t('tool.passphraseHint')}
                  </p>
                  {passphraseGenerated ? (
                    <button type="button" className="field__copy" onClick={handleCopyPassphrase}>
                      <Copy size={13} strokeWidth={2} aria-hidden="true" />
                      {t('common.copy')}
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}

            {tab === 'encrypt' && encryptMethod === 'hybrid' ? (
              <div className="field">
                <div className="field__head">
                  <label htmlFor="seal-recipient" className="field__label">
                    {t('tool.recipientLabel')}
                  </label>
                  <button type="button" className="text-button" onClick={onOpenKeyStudio}>
                    <KeyRound size={14} strokeWidth={2} aria-hidden="true" />
                    {t('tool.generateKeyPair')}
                  </button>
                </div>
                <textarea
                  id="seal-recipient"
                  className="text-input text-input--area"
                  rows={2}
                  value={recipient}
                  onChange={(event) => {
                    setRecipient(event.target.value)
                    setErrorKey(null)
                  }}
                  placeholder={t('tool.recipientPlaceholder')}
                  spellCheck={false}
                  autoCapitalize="off"
                  autoCorrect="off"
                  aria-describedby="recipient-hint"
                  data-testid="recipient-input"
                />
                <p className="field__hint" id="recipient-hint">
                  {t('tool.recipientHint')}
                </p>
              </div>
            ) : null}

            {tab === 'decrypt' && decryptMethod === 'passphrase' ? (
              <div className="field">
                <div className="field__head">
                  <label htmlFor="seal-passphrase" className="field__label">
                    {t('tool.passphraseLabel')}
                  </label>
                </div>
                <div className="field__control">
                  <input
                    id="seal-passphrase"
                    className="text-input"
                    type={showPassphrase ? 'text' : 'password'}
                    value={passphrase}
                    onChange={(event) => {
                      setPassphrase(event.target.value)
                      setErrorKey(null)
                    }}
                    placeholder={t('tool.passphrasePlaceholder')}
                    autoComplete="current-password"
                    autoCapitalize="off"
                    spellCheck={false}
                    aria-describedby="passphrase-hint"
                    data-testid="passphrase-input"
                  />
                  <button
                    type="button"
                    className="field__icon-button"
                    onClick={() => setShowPassphrase((value) => !value)}
                    aria-label={showPassphrase ? t('tool.hidePassphrase') : t('tool.showPassphrase')}
                    title={showPassphrase ? t('tool.hidePassphrase') : t('tool.showPassphrase')}
                  >
                    {showPassphrase ? (
                      <EyeOff size={18} strokeWidth={1.9} aria-hidden="true" />
                    ) : (
                      <Eye size={18} strokeWidth={1.9} aria-hidden="true" />
                    )}
                  </button>
                </div>
                <p className="field__hint" id="passphrase-hint">
                  {t('tool.passphraseHint')}
                </p>
              </div>
            ) : null}

            {tab === 'decrypt' && decryptMethod === 'identity' ? (
              <div className="field">
                <div className="field__head">
                  <label htmlFor="seal-identity" className="field__label">
                    {t('tool.identityLabel')}
                  </label>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => identityInputRef.current?.click()}
                  >
                    <Upload size={14} strokeWidth={2} aria-hidden="true" />
                    {t('tool.importIdentity')}
                  </button>
                </div>
                <div className="field__control field__control--area">
                  <textarea
                    id="seal-identity"
                    className={clsx(
                      'text-input',
                      'text-input--area',
                      'text-input--secret',
                      !showIdentity && 'is-masked',
                    )}
                    rows={3}
                    value={identity}
                    onChange={(event) => {
                      setIdentity(event.target.value)
                      setErrorKey(null)
                    }}
                    placeholder={t('tool.identityPlaceholder')}
                    spellCheck={false}
                    autoCapitalize="off"
                    autoCorrect="off"
                    aria-describedby="identity-hint"
                    data-testid="identity-input"
                  />
                  <button
                    type="button"
                    className="field__icon-button field__icon-button--area"
                    onClick={() => setShowIdentity((value) => !value)}
                    aria-label={showIdentity ? t('keys.hide') : t('keys.reveal')}
                    title={showIdentity ? t('keys.hide') : t('keys.reveal')}
                  >
                    {showIdentity ? (
                      <EyeOff size={18} strokeWidth={1.9} aria-hidden="true" />
                    ) : (
                      <Eye size={18} strokeWidth={1.9} aria-hidden="true" />
                    )}
                  </button>
                </div>
                <input
                  ref={identityInputRef}
                  type="file"
                  className="visually-hidden"
                  tabIndex={-1}
                  aria-hidden="true"
                  accept=".txt,.key,.age,text/plain"
                  onChange={handleIdentityImport}
                  data-testid="identity-file-input"
                />
                <div className="field__hint-row">
                  <p className="field__hint" id="identity-hint">
                    {t('tool.identityHint')}
                  </p>
                  {sessionKeys ? (
                    <button type="button" className="field__copy" onClick={useSessionIdentity}>
                      <KeyRound size={13} strokeWidth={2} aria-hidden="true" />
                      {t('tool.useSessionIdentity')}
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}

            {errorKey ? (
              <div className="seal-error" role="alert" data-testid="seal-error">
                <TriangleAlert size={17} strokeWidth={2} aria-hidden="true" />
                <p>{t(errorKey)}</p>
                <button
                  type="button"
                  className="seal-error__close"
                  onClick={() => setErrorKey(null)}
                  aria-label={t('common.dismiss')}
                >
                  <X size={15} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
            ) : null}

            {notice ? (
              <p className="seal-notice" role="status" data-testid="seal-notice">
                <Check size={14} strokeWidth={2.2} aria-hidden="true" />
                {notice.text}
              </p>
            ) : null}

            <button
              type="button"
              className="button button--lime button--wide seal-submit"
              onClick={handleSubmit}
              disabled={phase === 'processing' || !file || isClassifyingFile}
              data-testid="submit-button"
            >
              {tab === 'encrypt' ? t('tool.encryptAction') : t('tool.decryptAction')}
              <Download size={18} strokeWidth={2.2} aria-hidden="true" />
            </button>

            <p className="seal-form__safety">
              <LockKeyhole size={13} strokeWidth={2} aria-hidden="true" />
              {t('tool.safeNote')}
            </p>
          </div>
        )}
      </div>

      <div className="seal-tool__footer">
        <span>
          <span className="status-dot" aria-hidden="true" />
          {t('tool.eyebrow')}
        </span>
        <span className="seal-tool__footer-tech">age v1 · ML-KEM-768 + X25519</span>
      </div>
    </div>
  )
}
