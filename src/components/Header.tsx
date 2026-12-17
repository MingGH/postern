import { ExternalLink, Languages } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { LOCALE_META, otherLocale, localePath, SITE, type Locale } from '../config'
import { GithubMark } from './icons/GithubMark'

export function Header({ locale }: { locale: Locale }) {
  const { t } = useTranslation()
  const targetLocale = otherLocale(locale)

  return (
    <header className="site-header">
      <div className="container site-header__inner">
        <a className="site-header__brand" href={localePath(locale)} aria-label={`${SITE.name} — home`}>
          <img
            className="logo__mark"
            src="/brand/logo-mark.svg"
            alt=""
            width="36"
            height="36"
            aria-hidden="true"
          />
          <span className="logo__word">{SITE.name}</span>
        </a>

        <nav className="site-header__nav">
          <a href="#how-it-works">{t('nav.how')}</a>
          <a href="#cryptography">{t('nav.crypto')}</a>
          <a href="#faq">{t('nav.faq')}</a>
          <a
            className="site-header__project"
            href="https://996.ninja/"
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${t('nav.otherProject')} — ${t('common.externalOpensNewTab')}`}
          >
            <span>{t('nav.otherProject')}</span>
            <ExternalLink size={13} strokeWidth={2} aria-hidden="true" />
          </a>
        </nav>

        <div className="site-header__actions">
          <a
            className="pill-link pill-link--quiet"
            href={localePath(targetLocale)}
            hrefLang={LOCALE_META[targetLocale].htmlLang}
            lang={LOCALE_META[targetLocale].htmlLang}
            aria-label={`${t('nav.switchLanguage')} — ${t('nav.switchLanguageAria')}`}
          >
            <Languages size={15} strokeWidth={2.1} aria-hidden="true" />
            <span>{t('nav.switchLanguage')}</span>
          </a>
          <a
            className="pill-link pill-link--dark"
            href={SITE.githubUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${t('nav.source')} — ${t('common.githubOpensNewTab')}`}
          >
            <GithubMark width={16} height={16} />
            <span className="pill-link__label">{t('nav.source')}</span>
          </a>
        </div>
      </div>
    </header>
  )
}
