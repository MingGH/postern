import { ArrowUpRight, BadgeDollarSign, Cloud, EyeOff } from 'lucide-react'
import type { ComponentType, SVGProps } from 'react'
import { useTranslation } from 'react-i18next'
import { SITE } from '../config'
import { GithubMark } from './icons/GithubMark'

const TRUST_ICONS: ComponentType<SVGProps<SVGSVGElement>>[] = [
  GithubMark,
  BadgeDollarSign,
  EyeOff,
  Cloud,
]

export function TrustSection() {
  const { t } = useTranslation()
  const cards = t('trust.cards', { returnObjects: true }) as unknown as {
    title: string
    body: string
    link?: string
  }[]

  return (
    <section id="open-source" className="section trust-section">
      <div className="container">
        <div className="section-heading">
          <p className="eyebrow">{t('trust.eyebrow')}</p>
          <h2 className="section-title">{t('trust.title')}</h2>
          <p className="section-lead">{t('trust.description')}</p>
        </div>

        <div className="trust-grid">
          {cards.map((card, index) => {
            const Icon = TRUST_ICONS[index] ?? Cloud
            return (
              <article className={`trust-card trust-card--${index + 1}`} key={card.title}>
                <div className="trust-card__top">
                  <span className="trust-card__icon" aria-hidden="true">
                    <Icon width={22} height={22} />
                  </span>
                  <span className="trust-card__index">{String(index + 1).padStart(2, '0')}</span>
                </div>
                <h3 className="trust-card__title">{card.title}</h3>
                <p className="trust-card__body">{card.body}</p>
                {card.link ? (
                  <a
                    className="text-link trust-card__link"
                    href={SITE.githubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {card.link}
                    <ArrowUpRight size={16} strokeWidth={2.2} aria-hidden="true" />
                    <span className="visually-hidden"> — {t('common.githubOpensNewTab')}</span>
                  </a>
                ) : null}
              </article>
            )
          })}
        </div>

        <p className="trust-section__footnote">{t('trust.footnote')}</p>
      </div>
    </section>
  )
}
