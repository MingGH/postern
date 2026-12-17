import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

export function Hero({ children }: { children: ReactNode }) {
  const { t } = useTranslation()

  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="container hero__inner">
        <div className="hero__copy">
          <p className="eyebrow hero__eyebrow">
            <span className="eyebrow__dot" aria-hidden="true" />
            {t('hero.eyebrow')}
          </p>
          <h1 id="hero-title" className="hero__title">
            <span className="hero__title-line">{t('hero.titleLead')}</span>
            <span className="hero__title-line hero__title-line--accent">{t('hero.titleRest')}</span>
          </h1>
          <p className="hero__description">{t('hero.description')}</p>

          <ul className="hero__stats" role="list">
            <li>{t('hero.statLocal')}</li>
            <li>{t('hero.statHybrid')}</li>
            <li>{t('hero.statOpen')}</li>
          </ul>

          <p className="hero__note">
            <span className="hero__note-line" aria-hidden="true" />
            {t('hero.quickNote')}
          </p>
        </div>

        <div className="hero__tool" id="seal">
          {children}
        </div>
      </div>
      <div className="hero__orbit hero__orbit--one" aria-hidden="true" />
      <div className="hero__orbit hero__orbit--two" aria-hidden="true" />
      <div className="hero__grid-fade" aria-hidden="true" />
    </section>
  )
}
