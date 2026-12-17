import { ArrowRight, KeyRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'

interface KeySafetyProps {
  onMakeKeys: () => void
}

export function KeySafety({ onMakeKeys }: KeySafetyProps) {
  const { t } = useTranslation()
  const points = t('safety.points', { returnObjects: true }) as unknown as string[]

  return (
    <section id="key-safety" className="section safety-section">
      <div className="container">
        <div className="safety-panel">
          <div className="safety-panel__stamp" aria-hidden="true">
            <KeyRound size={76} strokeWidth={1.15} />
          </div>

          <div className="safety-panel__intro">
            <p className="eyebrow eyebrow--ink">{t('safety.eyebrow')}</p>
            <h2 className="section-title section-title--ink">{t('safety.title')}</h2>
            <p className="safety-panel__description">{t('safety.description')}</p>
          </div>

          <div className="safety-panel__side">
            <ul className="safety-points">
              {points.map((point, index) => (
                <li key={point}>
                  <span className="safety-points__number">{String(index + 1).padStart(2, '0')}</span>
                  <span>{point}</span>
                </li>
              ))}
            </ul>

            <button type="button" className="button button--ink" onClick={onMakeKeys}>
              {t('safety.cta')}
              <ArrowRight size={18} strokeWidth={2.2} aria-hidden="true" />
            </button>

            <p className="safety-panel__note">{t('safety.note')}</p>
          </div>
        </div>
      </div>
    </section>
  )
}
