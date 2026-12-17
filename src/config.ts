const stripTrailingSlash = (value: string) => value.replace(/\/+$/, '')

/**
 * Product-level configuration. Override the two URLs with VITE_SITE_URL and
 * VITE_GITHUB_URL at build time when deploying to another domain or fork.
 */
export const SITE = {
  name: 'Waxwing',
  siteUrl: stripTrailingSlash(
    (import.meta.env.VITE_SITE_URL as string | undefined) ?? 'https://waxwing.pages.dev',
  ),
  githubUrl:
    (import.meta.env.VITE_GITHUB_URL as string | undefined) ??
    'https://github.com/MingGH/postern',
  license: 'MIT',
  email: 'hello@waxwing.app',
} as const

export const LOCALES = ['en', 'zh'] as const
export type Locale = (typeof LOCALES)[number]

export const LOCALE_META: Record<Locale, { htmlLang: string; label: string; shortLabel: string }> = {
  en: { htmlLang: 'en', label: 'English', shortLabel: 'EN' },
  zh: { htmlLang: 'zh-CN', label: '简体中文', shortLabel: '中文' },
}

/** Chinese is served from /zh/ so each language has a crawlable URL. */
export function localeFromPath(pathname: string): Locale {
  return pathname === '/zh' || pathname.startsWith('/zh/') ? 'zh' : 'en'
}

export function localePath(locale: Locale, hash = ''): string {
  const base = locale === 'zh' ? '/zh/' : '/'
  return `${base}${hash}`
}

export function otherLocale(locale: Locale): Locale {
  return locale === 'en' ? 'zh' : 'en'
}
