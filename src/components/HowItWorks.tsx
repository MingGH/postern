import { Download, FileUp, KeyRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'

const STEP_ICONS = [FileUp, KeyRound, Download]

export function HowItWorks() {
  const { t } = useTranslation()
  const steps = t('how.steps', { returnObjects: true }) as unknown as { title: string; body: string }[]

  return (
    <section id="how-it-works" className="section how-section">
      <div className="container">
        <div className="section-heading">
          <p className="eyebrow">{t('how.eyebrow')}</p>
          <h2 className="section-title">{t('how.title')}</h2>
          <p className="section-lead">{t('how.description')}</p>
        </div>

        <ol className="steps">
          {steps.map((step, index) => {
            const Icon = STEP_ICONS[index] ?? FileUp
            return (
              <li className="step-card" key={step.title}>
                <div className="step-card__top">
                  <span className="step-card__number">{String(index + 1).padStart(2, '0')}</span>
                  <span className="step-card__icon" aria-hidden="true">
                    <Icon size={23} strokeWidth={1.8} />
                  </span>
                </div>
                <h3 className="step-card__title">{step.title}</h3>
                <p className="step-card__body">{step.body}</p>
              </li>
            )
          })}
        </ol>

        <p className="how-section__footnote">{t('how.footnote')}</p>
      </div>
    </section>
  )
}
