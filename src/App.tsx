import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Locale } from './config'
import { FAQ } from './components/FAQ'
import { Footer } from './components/Footer'
import { Header } from './components/Header'
import { Hero } from './components/Hero'
import { HowItWorks } from './components/HowItWorks'
import { KeySafety } from './components/KeySafety'
import { KeyStudioDialog } from './components/KeyStudioDialog'
import { SealTool } from './components/SealTool'
import { SecuritySection } from './components/SecuritySection'
import { TrustSection } from './components/TrustSection'
import { TrustStrip } from './components/TrustStrip'
import type { HybridKeyPair } from './lib/crypto'

interface RecipientSignal {
  recipient: string
  nonce: number
}

export default function App({ locale }: { locale: Locale }) {
  const { t } = useTranslation()
  const [sessionKeys, setSessionKeys] = useState<HybridKeyPair | null>(null)
  const [keyDialogOpen, setKeyDialogOpen] = useState(false)
  const [recipientSignal, setRecipientSignal] = useState<RecipientSignal | null>(null)

  useEffect(() => {
    document.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'en'
  }, [locale])

  // Dropping a file outside the dropzone should never navigate the tab away.
  useEffect(() => {
    const preventFileDrop = (event: DragEvent) => {
      if (event.dataTransfer?.types?.includes('Files')) event.preventDefault()
    }
    window.addEventListener('dragover', preventFileDrop)
    window.addEventListener('drop', preventFileDrop)
    return () => {
      window.removeEventListener('dragover', preventFileDrop)
      window.removeEventListener('drop', preventFileDrop)
    }
  }, [])

  function handleUseRecipient(recipient: string) {
    setRecipientSignal({ recipient, nonce: Date.now() })
    setKeyDialogOpen(false)
    window.setTimeout(() => {
      document.getElementById('seal')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      // Move keyboard focus to the populated recipient field instead of
      // leaving it on a now off-screen opener (e.g. the safety-section CTA).
      document.getElementById('seal-recipient')?.focus({ preventScroll: true })
    }, 140)
  }

  return (
    <div className="site" id="top">
      <a className="skip-link" href="#main">
        {t('nav.skip')}
      </a>

      <Header locale={locale} />

      <main id="main">
        <Hero>
          <SealTool
            sessionKeys={sessionKeys}
            onOpenKeyStudio={() => setKeyDialogOpen(true)}
            recipientSignal={recipientSignal}
          />
        </Hero>

        <TrustStrip />
        <HowItWorks />
        <SecuritySection />
        <KeySafety onMakeKeys={() => setKeyDialogOpen(true)} />
        <TrustSection />
        <FAQ />
      </main>

      <Footer locale={locale} />

      <KeyStudioDialog
        open={keyDialogOpen}
        onOpenChange={setKeyDialogOpen}
        keys={sessionKeys}
        onKeysChange={setSessionKeys}
        onUseRecipient={handleUseRecipient}
      />
    </div>
  )
}
