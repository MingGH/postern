import i18next from 'i18next'
import { initReactI18next } from 'react-i18next'
import type { Locale } from '../config'
import en from './en'
import zh from './zh'

export const resources = {
  en: { translation: en },
  zh: { translation: zh },
} as const

/**
 * Each render (SSR or client) gets its own i18next instance. Resources are
 * inlined, so initialisation is synchronous and hydration has no loading gap.
 */
export function createAppI18n(locale: Locale) {
  const instance = i18next.createInstance()
  instance.use(initReactI18next).init({
    resources,
    lng: locale,
    fallbackLng: 'en',
    supportedLngs: ['en', 'zh'],
    initAsync: false,
    interpolation: { escapeValue: false },
    react: { useSuspense: false },
    returnNull: false,
  })
  return instance
}

export function normalizeLocale(language: string | undefined | null): Locale {
  return language?.toLowerCase().startsWith('zh') ? 'zh' : 'en'
}
