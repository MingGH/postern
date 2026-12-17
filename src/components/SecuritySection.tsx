import { FileCode2, Info, KeyRound, LockKeyhole, ShieldCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'

const SECURITY_ICONS = [ShieldCheck, LockKeyhole, FileCode2, KeyRound]

export function SecuritySection() {
  const { t } = useTranslation()
  const items = t('security.items', { returnObjects: true }) as unknown as {
    label: string
    title: string
    body: string
  }[]

  return (
    <section id="cryptography" className="section crypto-section">
      <div className="container">
        <div className="crypto-panel">
          <div className="crypto-panel__glow" aria-hidden="true" />
          <div className="crypto-panel__grid" aria-hidden="true" />

          <div className="crypto-panel__intro">
            <p className="eyebrow eyebrow--light">{t('security.eyebrow')}</p>
            <h2 className="section-title section-title--light">{t('security.title')}</h2>
            <p className="section-lead section-lead--light">{t('security.description')}</p>
          </div>

          <ul className="crypto-grid">
            {items.map((item, index) => {
              const Icon = SECURITY_ICONS[index] ?? ShieldCheck
              return (
                <li className="crypto-card" key={item.title}>
                  <div className="crypto-card__top">
                    <span className="crypto-card__label">{item.label}</span>
                    <Icon size={20} strokeWidth={1.7} aria-hidden="true" />
                  </div>
                  <h3 className="crypto-card__title">{item.title}</h3>
                  <p className="crypto-card__body">{item.body}</p>
                </li>
              )
            })}
          </ul>

          <p className="crypto-panel__note">
            <Info size={16} strokeWidth={2} aria-hidden="true" />
            <span>{t('security.note')}</span>
          </p>
        </div>
      </div>
    </section>
  )
}
