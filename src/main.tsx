import '@fontsource-variable/manrope'
import '@fontsource/instrument-serif/400.css'
import '@fontsource/instrument-serif/400-italic.css'
import './styles/index.css'
import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { I18nextProvider } from 'react-i18next'
import App from './App'
import { localeFromPath } from './config'
import { createAppI18n } from './i18n'

const container = document.getElementById('root')
if (!container) throw new Error('Root element was not found')

const locale = localeFromPath(window.location.pathname)
const i18n = createAppI18n(locale)

const app = (
  <StrictMode>
    <I18nextProvider i18n={i18n}>
      <App locale={locale} />
    </I18nextProvider>
  </StrictMode>
)

if (container.hasChildNodes()) {
  hydrateRoot(container, app)
} else {
  createRoot(container).render(app)
}
