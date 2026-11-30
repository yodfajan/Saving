import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { registerSW } from 'virtual:pwa-register'
import { I18nProvider } from './i18n/I18nProvider'
import { AccountsProvider } from './lib/AccountsProvider'
import { ToastProvider } from './components/Toast'
import App from './App'
import './index.css'

registerSW({ immediate: true })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '') || '/'}>
      <I18nProvider>
        <AccountsProvider>
          <ToastProvider>
            <App />
          </ToastProvider>
        </AccountsProvider>
      </I18nProvider>
    </BrowserRouter>
  </StrictMode>,
)
