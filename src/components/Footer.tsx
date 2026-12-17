import { ArrowUp } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { LOCALE_META, localePath, otherLocale, SITE, type Locale } from '../config'
import { Logo } from './Logo'

export function Footer({ locale }: { locale: Locale }) {
  const { t } = useTranslation()
  const targetLocale = otherLocale(locale)

  return (
    <footer className="site-footer">
      <img
        className="site-footer__watermark"
        src="/brand/logo-mark-light.svg"
        alt=""
        width="560"
        height="560"
        loading="lazy"
        aria-hidden="true"
      />
      <div className="container site-footer__inner">
        <div className="site-footer__top">
          <div className="site-footer__brand-block">
            <a href={localePath(locale)} className="site-footer__brand" aria-label={`${SITE.name} — home`}>
              <Logo light />
            </a>
            <p className="site-footer__title">{t('footer.title')}</p>
            <p className="site-footer__description">{t('footer.description')}</p>
          </div>

          <div className="site-footer__links">
            <nav className="site-footer__column" aria-label={t('footer.explore')}>
              <h3>{t('footer.explore')}</h3>
              <a href="#how-it-works">{t('nav.how')}</a>
              <a href="#cryptography">{t('nav.crypto')}</a>
              <a href="#faq">{t('nav.faq')}</a>
            </nav>

            <nav className="site-footer__column" aria-label={t('footer.trust')}>
              <h3>{t('footer.trust')}</h3>
              <a href={SITE.githubUrl} target="_blank" rel="noopener noreferrer">
                {t('footer.source')}
              </a>
              <a href="https://pages.cloudflare.com/" target="_blank" rel="noopener noreferrer">
                {t('footer.cloudflare')}
              </a>
              <span>{t('footer.license')}</span>
            </nav>
          </div>
        </div>

        <div className="site-footer__bottom">
          <p className="site-footer__rights">{t('footer.rights')}</p>
          <p className="site-footer__built">{t('footer.builtOn')}</p>
          <div className="site-footer__utility">
            <a
              href={localePath(targetLocale)}
              hrefLang={LOCALE_META[targetLocale].htmlLang}
              lang={LOCALE_META[targetLocale].htmlLang}
            >
              {t('nav.switchLanguage')}
            </a>
            <a href="#top" className="site-footer__top-link">
              {t('footer.backToTop')}
              <ArrowUp size={14} strokeWidth={2.2} aria-hidden="true" />
            </a>
          </div>
        </div>

        <div className="site-footer__legal">
          <p>{t('footer.noTracking')}</p>
          <p>{t('footer.independence')}</p>
        </div>
      </div>
    </footer>
  )
}
