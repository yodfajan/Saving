import { NavLink } from 'react-router-dom'
import { Home, List, Plus, Target, Wallet } from 'lucide-react'
import { useI18n } from '../i18n/I18nProvider'

export default function BottomNav() {
  const { t } = useI18n()
  const item = (to: string, label: string, Icon: typeof Home) => (
    <NavLink
      to={to}
      end={to === '/' || to === '/transactions'}
      className={({ isActive }) =>
        `flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] ${isActive ? 'text-brand font-semibold' : 'text-muted'}`
      }
    >
      <Icon size={22} strokeWidth={2} aria-hidden />
      {label}
    </NavLink>
  )
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/95 backdrop-blur"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="mx-auto flex max-w-lg items-end px-2">
        {item('/', t('nav_home'), Home)}
        {item('/transactions', t('nav_transactions'), List)}
        <NavLink
          to="/add"
          aria-label={t('nav_add')}
          className="-mt-5 flex flex-1 flex-col items-center gap-0.5 pb-2 text-[11px] text-muted"
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand text-brand-ink shadow-lg">
            <Plus size={26} strokeWidth={2.5} aria-hidden />
          </span>
          {t('nav_add')}
        </NavLink>
        {item('/accounts', t('nav_accounts'), Wallet)}
        {item('/goals', t('nav_goals'), Target)}
      </div>
    </nav>
  )
}
