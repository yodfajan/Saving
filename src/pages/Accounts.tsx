import { Link, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeftRight, ChevronRight, Plus } from 'lucide-react'
import AccountForm from '../components/AccountForm'
import TransferRow from '../components/TransferRow'
import { Card, Page, SectionTitle, btnPrimary } from '../components/ui'
import { db } from '../db/db'
import { KIND_ICON } from '../db/seed'
import { useI18n } from '../i18n/I18nProvider'
import { formatTHB } from '../lib/format'
import { useAccounts } from '../lib/useAccounts'

export default function Accounts() {
  const { t, lang } = useI18n()
  const [params, setParams] = useSearchParams()
  const creating = params.get('new') === '1'
  const { accounts, balances, byId, total } = useAccounts()
  const transfers = useLiveQuery(() => db.transfers.orderBy('date').reverse().limit(20).toArray(), [])

  return (
    <Page
      title={t('acc_title')}
      action={
        !creating && (
          <button
            type="button"
            className="flex items-center gap-1 rounded-full bg-brand-soft px-3 py-1.5 text-sm font-medium text-brand"
            onClick={() => setParams({ new: '1' }, { replace: true })}
          >
            <Plus size={16} aria-hidden /> {t('acc_add')}
          </button>
        )
      }
    >
      <Card className="mb-3 bg-brand-soft">
        <p className="text-sm text-ink-2">{t('acc_total')}</p>
        <p className={`tabular text-3xl font-bold ${total < 0 ? 'text-bad' : ''}`}>{formatTHB(total, lang)}</p>
        <Link to="/add?type=transfer" className={`${btnPrimary} mt-3 w-full`}>
          <ArrowLeftRight size={18} aria-hidden /> {t('transfer')}
        </Link>
      </Card>

      {creating && (
        <Card className="mb-3">
          <SectionTitle>{t('acc_new')}</SectionTitle>
          <AccountForm colorIndex={accounts.length} onDone={() => setParams({}, { replace: true })} />
        </Card>
      )}

      <Card className="mb-3 py-2">
        <ul className="divide-y divide-line">
          {accounts.map((a) => {
            const b = balances.get(a.id!) ?? 0
            return (
              <li key={a.id}>
                <Link to={`/accounts/${a.id}`} className="flex items-center gap-3 py-3">
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-lg"
                    style={{ background: `${a.color}22` }}
                    aria-hidden
                  >
                    {KIND_ICON[a.kind]}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{a.name}</span>
                    <span className="block text-xs text-muted">{t(`kind_${a.kind}`)}</span>
                  </span>
                  <span className={`tabular font-semibold ${b < 0 ? 'text-bad' : ''}`}>{formatTHB(b, lang)}</span>
                  <ChevronRight size={16} className="text-muted" aria-hidden />
                </Link>
              </li>
            )
          })}
        </ul>
      </Card>

      <Card>
        <SectionTitle>{t('acc_recentTransfers')}</SectionTitle>
        {transfers && transfers.length === 0 && <p className="text-sm text-muted">{t('acc_noTransfers')}</p>}
        <div className="divide-y divide-line">
          {transfers?.map((tr) => <TransferRow key={tr.id} transfer={tr} byId={byId} showDate />)}
        </div>
      </Card>
    </Page>
  )
}
