import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeftRight, Plus, ScanLine, Search } from 'lucide-react'
import TransactionRow from '../components/TransactionRow'
import TransferRow from '../components/TransferRow'
import { Card, MonthPicker, Page, btnPrimary, btnSecondary, inputCls } from '../components/ui'
import { db, type TxType } from '../db/db'
import { useI18n } from '../i18n/I18nProvider'
import { categoryName, formatDayHeader, formatTHB, todayISO } from '../lib/format'
import { summarize } from '../lib/summary'
import { useAccounts } from '../lib/useAccounts'
import { useAccountsEnabled } from '../lib/features'

export default function Transactions() {
  const { t, lang } = useI18n()
  const [month, setMonth] = useState(todayISO().slice(0, 7))
  const [type, setType] = useState<'all' | TxType | 'transfer'>('all')
  const [categoryId, setCategoryId] = useState<number | 'all'>('all')
  const [q, setQ] = useState('')
  const showTransfers = type === 'transfer'

  const txs = useLiveQuery(
    () => db.transactions.where('date').between(`${month}-01`, `${month}-31`, true, true).toArray(),
    [month],
  )
  const transfers = useLiveQuery(
    () => db.transfers.where('date').between(`${month}-01`, `${month}-31`, true, true).toArray(),
    [month],
  )
  const categories = useLiveQuery(() => db.categories.toArray(), [])
  const catMap = useMemo(() => new Map((categories ?? []).map((c) => [c.id!, c])), [categories])
  const { accounts, byId: accById } = useAccounts()
  const accountsOn = useAccountsEnabled()

  // Transfers move money between own accounts: listed on request, never in the totals.
  const transferGroups = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const list = (transfers ?? [])
      .filter((x) => {
        if (!needle) return true
        const names = `${accById.get(x.fromAccountId)?.name ?? ''} ${accById.get(x.toAccountId)?.name ?? ''} ${x.note ?? ''}`
        return names.toLowerCase().includes(needle)
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
    const m = new Map<string, typeof list>()
    for (const x of list) m.set(x.date, [...(m.get(x.date) ?? []), x])
    return [...m.entries()]
  }, [transfers, q, accById])

  const filtered = useMemo(() => {
    if (showTransfers) return []
    const needle = q.trim().toLowerCase()
    return (txs ?? [])
      .filter((x) => type === 'all' || x.type === type)
      .filter((x) => categoryId === 'all' || x.categoryId === categoryId)
      .filter((x) => !needle || `${x.merchant ?? ''} ${x.note ?? ''}`.toLowerCase().includes(needle))
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
  }, [txs, type, categoryId, q, showTransfers])

  const groups = useMemo(() => {
    const m = new Map<string, typeof filtered>()
    for (const x of filtered) m.set(x.date, [...(m.get(x.date) ?? []), x])
    return [...m.entries()]
  }, [filtered])

  const sum = summarize(filtered)
  const visibleCats = (categories ?? []).filter((c) => type === 'all' || c.type === type)

  return (
    <Page title={t('tx_title')} action={<MonthPicker month={month} onChange={setMonth} />}>
      {showTransfers ? (
        <p className="mb-4 flex items-start gap-2 rounded-xl bg-surface-2 px-3 py-2.5 text-label text-ink-2">
          <ArrowLeftRight size={16} className="mt-0.5 shrink-0" aria-hidden /> {t('tx_transfersNote')}
        </p>
      ) : (
        <dl
          className={`mb-4 grid divide-x divide-line rounded-xl border border-line bg-surface py-2 text-center ${sum.saving > 0 ? 'grid-cols-4' : 'grid-cols-3'}`}
        >
          <Stat label={t('income')} value={formatTHB(sum.income, lang, { compact: true })} />
          <Stat label={t('expense')} value={formatTHB(sum.expense, lang, { compact: true })} />
          {sum.saving > 0 && <Stat label={t('savingType')} value={formatTHB(sum.saving, lang, { compact: true })} />}
          <Stat label={t('net')} value={formatTHB(sum.net, lang, { compact: true })} tone={sum.net < 0 ? 'bad' : undefined} />
        </dl>
      )}

      <div className="mb-4 space-y-2">
        <div className="relative">
          <Search size={18} className="pointer-events-none absolute top-3.5 left-3 text-muted" aria-hidden />
          <input
            type="search"
            className={`${inputCls} pl-10`}
            placeholder={t('tx_search')}
            aria-label={t('tx_search')}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <div className="flex gap-2">
          <select
            className={inputCls}
            value={type}
            onChange={(e) => {
              setType(e.target.value as typeof type)
              setCategoryId('all')
            }}
            aria-label={t('tx_title')}
          >
            <option value="all">{t('all')}</option>
            <option value="income">{t('income')}</option>
            <option value="expense">{t('expense')}</option>
            <option value="saving">{t('savingType')}</option>
            {accountsOn && <option value="transfer">{t('transfer_tab')}</option>}
          </select>
          <select
            className={`${inputCls} disabled:opacity-50`}
            value={categoryId}
            disabled={showTransfers}
            onChange={(e) => setCategoryId(e.target.value === 'all' ? 'all' : Number(e.target.value))}
            aria-label={t('tx_category')}
          >
            <option value="all">
              {t('tx_category')}: {t('all')}
            </option>
            {visibleCats.map((c) => (
              <option key={c.id} value={c.id}>
                {categoryName(c, lang)}
                {type === 'all' ? ` (${c.type === 'income' ? t('income') : c.type === 'saving' ? t('savingType') : t('expense')})` : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      {showTransfers && transfers && (
        <>
          {transferGroups.length === 0 && <p className="py-8 text-center text-body text-muted">{t('acc_noTransfers')}</p>}
          <div className="space-y-3">
            {transferGroups.map(([date, items]) => (
              <Card key={date} className="py-2">
                <div className="border-b border-line py-1.5 text-caption text-muted">{formatDayHeader(date, lang)}</div>
                <div className="divide-y divide-line">
                  {items.map((tr) => (
                    <TransferRow key={tr.id} transfer={tr} byId={accById} />
                  ))}
                </div>
              </Card>
            ))}
          </div>
        </>
      )}

      {!showTransfers && txs && groups.length === 0 && (
        <div className="rounded-2xl border border-dashed border-field p-6 text-center">
          <p className="mb-4 text-body text-ink-2">{q || type !== 'all' || categoryId !== 'all' ? t('tx_noMatch') : t('tx_empty')}</p>
          <div className="flex justify-center gap-2">
            <Link to="/scan" className={btnPrimary}>
              <ScanLine size={18} aria-hidden /> {t('dash_scan')}
            </Link>
            <Link to="/add" className={btnSecondary}>
              <Plus size={18} aria-hidden /> {t('nav_add')}
            </Link>
          </div>
        </div>
      )}

      <div className="space-y-3">
        {groups.map(([date, items]) => {
          const day = summarize(items)
          return (
            <Card key={date} className="py-2">
              <div className="flex justify-between border-b border-line py-1.5 text-caption text-muted">
                <span>{formatDayHeader(date, lang)}</span>
                <span className="tabular">{formatTHB(day.net, lang, { sign: true })}</span>
              </div>
              <div className="divide-y divide-line">
                {items.map((x) => (
                  <TransactionRow
                    key={x.id}
                    tx={x}
                    category={catMap.get(x.categoryId)}
                    account={accountsOn && accounts.length > 1 ? accById.get(x.accountId!) : undefined}
                  />
                ))}
              </div>
            </Card>
          )
        })}
      </div>
      {filtered.length > 0 && (
        <p className="py-4 text-center text-caption text-muted">{t('tx_count', { n: filtered.length })}</p>
      )}
    </Page>
  )
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'bad' }) {
  return (
    <div className="px-2">
      <dt className="text-caption text-muted">{label}</dt>
      <dd className={`tabular text-body font-semibold ${tone === 'bad' ? 'text-bad' : ''}`}>{value}</dd>
    </div>
  )
}
