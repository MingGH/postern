import * as Dialog from '@radix-ui/react-dialog'
import {
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
  RefreshCw,
  ShieldAlert,
  TriangleAlert,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { generateHybridKeyPair, type HybridKeyPair } from '../lib/crypto'
import { buildIdentityFile, copyText, downloadBlob, identityFileName } from '../lib/download'

interface KeyStudioDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  keys: HybridKeyPair | null
  onKeysChange: (keys: HybridKeyPair | null) => void
  onUseRecipient: (recipient: string) => void
}

type CopiedPart = 'public' | 'secret' | null

export function KeyStudioDialog({
  open,
  onOpenChange,
  keys,
  onKeysChange,
  onUseRecipient,
}: KeyStudioDialogProps) {
  const { t } = useTranslation()
  const [generating, setGenerating] = useState(false)
  const [generationError, setGenerationError] = useState(false)
  const [saved, setSaved] = useState(false)
  const [downloaded, setDownloaded] = useState(false)
  const [revealed, setRevealed] = useState(false)
  const [copied, setCopied] = useState<CopiedPart>(null)
  const [copyFailed, setCopyFailed] = useState(false)
  const generatingRef = useRef(false)
  const copyTimerRef = useRef<number | null>(null)
  const returnFocusRef = useRef<HTMLElement | null>(null)

  const generate = useCallback(async () => {
    if (generatingRef.current) return
    generatingRef.current = true
    setGenerating(true)
    setGenerationError(false)
    setDownloaded(false)
    setRevealed(false)
    try {
      const pair = await generateHybridKeyPair()
      onKeysChange(pair)
    } catch {
      setGenerationError(true)
    } finally {
      generatingRef.current = false
      setGenerating(false)
    }
  }, [onKeysChange])

  // Generate the first pair automatically when the studio is opened empty.
  useEffect(() => {
    if (open && !keys && !generatingRef.current && !generationError) {
      void generate()
    }
  }, [open, keys, generationError, generate])

  // A different key pair means the previous save confirmation no longer applies.
  useEffect(() => {
    setSaved(false)
    setDownloaded(false)
    setRevealed(false)
    setCopied(null)
    setCopyFailed(false)
  }, [keys?.identity])

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
    }
  }, [])

  // Treat each dialog opening as a fresh confirmation: leaving a previously
  // revealed secret or a pre-ticked "I've saved it" box would skip a deliberate
  // safety step on the next visit.
  useEffect(() => {
    setGenerationError(false)
    setRevealed(false)
    setCopied(null)
    setCopyFailed(false)
    setSaved(false)
    setDownloaded(false)
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current)
      copyTimerRef.current = null
    }
  }, [open])

  async function handleCopy(part: Exclude<CopiedPart, null>) {
    if (!keys) return
    const ok = await copyText(part === 'public' ? keys.recipient : keys.identity)
    setCopyFailed(!ok)
    if (!ok) {
      setCopied(null)
      return
    }
    setCopied(part)
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
    copyTimerRef.current = window.setTimeout(() => setCopied(null), 2200)
  }

  function handleDownload() {
    if (!keys) return
    const contents = buildIdentityFile({ identity: keys.identity, recipient: keys.recipient })
    downloadBlob(
      new Blob([contents], { type: 'text/plain;charset=utf-8' }),
      identityFileName(),
    )
    setDownloaded(true)
  }

  function handleRegenerate() {
    setSaved(false)
    void generate()
  }

  const saveSteps = t('keys.saveSteps', { returnObjects: true }) as unknown as string[]

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content
          className="key-dialog"
          aria-describedby="key-dialog-description"
          onOpenAutoFocus={() => {
            if (document.activeElement instanceof HTMLElement) {
              returnFocusRef.current = document.activeElement
            }
          }}
          onCloseAutoFocus={(event) => {
            // There is no single Dialog.Trigger in our layout (several buttons
            // open the studio), so return focus to the control that was used.
            event.preventDefault()
            const target = returnFocusRef.current
            if (target?.isConnected) {
              target.focus()
            } else {
              document.getElementById('seal-tab-encrypt')?.focus()
            }
          }}
        >
          <Dialog.Close asChild>
            <button type="button" className="key-dialog__close" aria-label={t('keys.close')}>
              <X size={19} strokeWidth={2} aria-hidden="true" />
            </button>
          </Dialog.Close>

          <div className="key-dialog__head">
            <span className="key-dialog__mark" aria-hidden="true">
              <KeyRound size={24} strokeWidth={1.8} />
            </span>
            <p className="eyebrow eyebrow--ink">{t('keys.eyebrow')}</p>
            <Dialog.Title className="key-dialog__title">{t('keys.title')}</Dialog.Title>
            <Dialog.Description id="key-dialog-description" className="key-dialog__intro">
              {t('keys.intro')}
            </Dialog.Description>
          </div>

          {generating ? (
            <div className="key-dialog__loading" role="status" aria-live="polite">
              <LoaderCircle className="spin" size={25} strokeWidth={1.9} aria-hidden="true" />
              <p>{keys ? t('keys.generatingAnother') : t('keys.loading')}</p>
            </div>
          ) : generationError ? (
            <div className="key-dialog__error" role="alert">
              <TriangleAlert size={20} strokeWidth={2} aria-hidden="true" />
              <p>{t('keys.error')}</p>
              <button type="button" className="button button--ink button--compact" onClick={() => void generate()}>
                {t('keys.generateAnother')}
              </button>
            </div>
          ) : keys ? (
            <>
              <div className="key-fields">
                <div className="key-field">
                  <div className="key-field__head">
                    <span className="key-field__label">{t('keys.publicLabel')}</span>
                    <button
                      type="button"
                      className="key-copy"
                      onClick={() => void handleCopy('public')}
                    >
                      {copied === 'public' ? (
                        <Check size={14} strokeWidth={2.2} aria-hidden="true" />
                      ) : (
                        <Copy size={14} strokeWidth={2} aria-hidden="true" />
                      )}
                      {copied === 'public' ? t('keys.copied') : t('keys.copyPublic')}
                    </button>
                  </div>
                  <textarea
                    className="key-value key-value--public"
                    value={keys.recipient}
                    rows={3}
                    readOnly
                    spellCheck={false}
                    aria-label={t('keys.publicLabel')}
                    onFocus={(event) => event.currentTarget.select()}
                    data-testid="public-key-value"
                  />
                  <p className="key-field__hint">{t('keys.publicHint')}</p>
                </div>

                <div className="key-field key-field--secret">
                  <div className="key-field__head">
                    <span className="key-field__label">{t('keys.secretLabel')}</span>
                    <button
                      type="button"
                      className="key-copy"
                      onClick={() => void handleCopy('secret')}
                    >
                      {copied === 'secret' ? (
                        <Check size={14} strokeWidth={2.2} aria-hidden="true" />
                      ) : (
                        <Copy size={14} strokeWidth={2} aria-hidden="true" />
                      )}
                      {copied === 'secret' ? t('keys.copied') : t('keys.copySecret')}
                    </button>
                  </div>
                  <div className="key-value-wrap">
                    <input
                      className="key-value key-value--secret"
                      type={revealed ? 'text' : 'password'}
                      value={keys.identity}
                      readOnly
                      spellCheck={false}
                      autoComplete="off"
                      aria-label={t('keys.secretLabel')}
                      onFocus={(event) => event.currentTarget.select()}
                      data-testid="secret-key-value"
                    />
                    <button
                      type="button"
                      className="key-value__toggle"
                      onClick={() => setRevealed((value) => !value)}
                      aria-label={revealed ? t('keys.hide') : t('keys.reveal')}
                      title={revealed ? t('keys.hide') : t('keys.reveal')}
                    >
                      {revealed ? (
                        <EyeOff size={17} strokeWidth={1.9} aria-hidden="true" />
                      ) : (
                        <Eye size={17} strokeWidth={1.9} aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  <p className="key-field__hint">{t('keys.secretHint')}</p>
                </div>
              </div>

              {copyFailed ? (
                <p className="key-dialog__copy-error" role="alert">
                  {t('tool.toasts.copyFailed')}
                </p>
              ) : null}

              <ol className="key-steps">
                {saveSteps.map((step, index) => (
                  <li key={step}>
                    <span className="key-steps__number">{String(index + 1).padStart(2, '0')}</span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>

              <div className="key-dialog__save-row">
                <button type="button" className="button button--ink" onClick={handleDownload}>
                  <Download size={17} strokeWidth={2.1} aria-hidden="true" />
                  {downloaded ? t('keys.downloadAgain') : t('keys.download')}
                </button>
                {downloaded ? (
                  <span className="key-dialog__saved" role="status">
                    <Check size={15} strokeWidth={2.3} aria-hidden="true" />
                    {t('keys.savedNote')}
                  </span>
                ) : null}
              </div>

              <div className="key-dialog__warning" role="note">
                <ShieldAlert size={20} strokeWidth={1.9} aria-hidden="true" />
                <p>{t('keys.noRecovery')}</p>
              </div>

              <label className="key-confirm">
                <input
                  type="checkbox"
                  checked={saved}
                  onChange={(event) => setSaved(event.target.checked)}
                  data-testid="key-saved-checkbox"
                />
                <span>{t('keys.confirm')}</span>
              </label>

              <div className="key-dialog__actions">
                <button
                  type="button"
                  className="button button--lime button--wide"
                  disabled={!saved}
                  onClick={() => onUseRecipient(keys.recipient)}
                  data-testid="use-public-key"
                >
                  {t('keys.useKey')}
                </button>
                <button
                  type="button"
                  className="key-dialog__regenerate"
                  onClick={handleRegenerate}
                >
                  <RefreshCw size={14} strokeWidth={2} aria-hidden="true" />
                  {t('keys.generateAnother')}
                </button>
              </div>

              <p className="key-dialog__session">{t('keys.sessionOnly')}</p>
            </>
          ) : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
