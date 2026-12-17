import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export function FAQ() {
  const { t } = useTranslation()
  const items = t('faq.items', { returnObjects: true }) as unknown as {
    question: string
    answer: string
  }[]

  return (
    <section id="faq" className="section faq-section">
      <div className="container faq-layout">
        <div className="faq-intro">
          <p className="eyebrow">{t('faq.eyebrow')}</p>
          <h2 className="section-title">{t('faq.title')}</h2>
          <p className="section-lead">{t('faq.description')}</p>
        </div>

        <div className="faq-list">
          {items.map((item, index) => (
            <details className="faq-item" key={item.question}>
              <summary className="faq-item__summary">
                <span className="faq-item__index">{String(index + 1).padStart(2, '0')}</span>
                <span className="faq-item__question">{item.question}</span>
                <span className="faq-item__icon" aria-hidden="true">
                  <Plus size={20} strokeWidth={1.9} />
                </span>
              </summary>
              <div className="faq-item__answer">
                <p>{item.answer}</p>
              </div>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}
