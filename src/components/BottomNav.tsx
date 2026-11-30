import { NavLink } from 'react-router-dom'
import { ChartPie, Home, List, Plus, Target, Wallet } from 'lucide-react'
import { useI18n } from '../i18n/I18nProvider'
import { useAccountsEnabled } from '../lib/features'

export default function BottomNav() {
  const { t } = useI18n()
  const accounts = useAccountsEnabled()
  const item = (to: string, label: string, Icon: typeof Home) => (
    <NavLink
      to={to}
      end={to === '/' || to === '/transactions'}
      className={({ isActive }) =>
        `flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-caption ${isActive ? 'font-semibold text-brand' : 'text-ink-2'}`
      }
    >
      <Icon size={22} strokeWidth={1.9} aria-hidden />
      {label}
    </NavLink>
  )
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      aria-label={t('nav_main')}
    >
      <div className="mx-auto flex max-w-lg items-end px-2">
        {item('/', t('nav_home'), Home)}
        {item('/analysis', t('nav_analysis'), ChartPie)}
        <NavLink to="/add" className="-mt-4 flex flex-1 flex-col items-center gap-0.5 pb-1.5 text-caption text-ink-2">
          <span className="flex h-12 w-12 items-center justify-center rounded-full border border-primary-line bg-primary text-primary-ink shadow-sm" aria-hidden>
            <Plus size={26} strokeWidth={2.5} />
          </span>
          {t('nav_add')}
        </NavLink>
        {item('/transactions', t('nav_transactions'), List)}
        {/* Without accounts, the last tab is saving goals. */}
        {accounts ? item('/accounts', t('nav_accounts'), Wallet) : item('/goals', t('nav_goals'), Target)}
      </div>
    </nav>
  )
}
