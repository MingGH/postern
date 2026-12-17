import { renderToString } from 'react-dom/server'
import { I18nextProvider } from 'react-i18next'
import App from './App'
import type { Locale } from './config'
import { createAppI18n } from './i18n'

/** Render the full application to static HTML for a given locale. */
export function render(locale: Locale): string {
  const i18n = createAppI18n(locale)
  return renderToString(
    <I18nextProvider i18n={i18n}>
      <App locale={locale} />
    </I18nextProvider>,
  )
}
