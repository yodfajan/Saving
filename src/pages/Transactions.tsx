import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Search } from 'lucide-react'
import TransactionRow from '../components/TransactionRow'
import { Card, MonthPicker, Page, inputCls } from '../components/ui'
import { db, type TxType } from '../db/db'
import { useI18n } from '../i18n/I18nProvider'
import { categoryName, formatDayHeader, formatTHB, todayISO } from '../lib/format'
import { summarize } from '../lib/summary'
import { useAccounts } from '../lib/useAccounts'

export default function Transactions() {
  const { t, lang } = useI18n()
  const [month, setMonth] = useState(todayISO().slice(0, 7))
  const [type, setType] = useState<'all' | TxType>('all')
  const [categoryId, setCategoryId] = useState<number | 'all'>('all')
  const [q, setQ] = useState('')

  const txs = useLiveQuery(
    () => db.transactions.where('date').between(`${month}-01`, `${month}-31`, true, true).toArray(),
    [month],
  )
  const categories = useLiveQuery(() => db.categories.toArray(), [])
  const catMap = useMemo(() => new Map((categories ?? []).map((c) => [c.id!, c])), [categories])
  const { accounts, byId: accById } = useAccounts()

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return (txs ?? [])
      .filter((x) => type === 'all' || x.type === type)
      .filter((x) => categoryId === 'all' || x.categoryId === categoryId)
      .filter((x) => !needle || `${x.merchant ?? ''} ${x.note ?? ''}`.toLowerCase().includes(needle))
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
  }, [txs, type, categoryId, q])

  const groups = useMemo(() => {
    const m = new Map<string, typeof filtered>()
    for (const x of filtered) m.set(x.date, [...(m.get(x.date) ?? []), x])
    return [...m.entries()]
  }, [filtered])

  const sum = summarize(filtered)
  const visibleCats = (categories ?? []).filter((c) => type === 'all' || c.type === type)

  return (
    <Page title={t('tx_title')} action={<MonthPicker month={month} onChange={setMonth} />}>
      <div className="mb-3 grid grid-cols-3 gap-2 text-center">
        <Stat label={t('income')} value={formatTHB(sum.income, lang, { compact: true })} />
        <Stat label={t('expense')} value={formatTHB(sum.expense, lang, { compact: true })} />
        <Stat label={t('net')} value={formatTHB(sum.net, lang, { compact: true })} tone={sum.net < 0 ? 'bad' : 'good'} />
      </div>

      <div className="mb-3 space-y-2">
        <div className="relative">
          <Search size={18} className="absolute top-3 left-3 text-muted" aria-hidden />
          <input className={`${inputCls} pl-10`} placeholder={t('tx_search')} value={q} onChange={(e) => setQ(e.target.value)} />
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
          </select>
          <select
            className={inputCls}
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value === 'all' ? 'all' : Number(e.target.value))}
            aria-label={t('tx_category')}
          >
            <option value="all">
              {t('tx_category')}: {t('all')}
            </option>
            {visibleCats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.icon} {categoryName(c, lang)}
                {type === 'all' ? ` (${c.type === 'income' ? t('income') : t('expense')})` : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      {txs && groups.length === 0 && <p className="py-10 text-center text-muted">{t('tx_empty')}</p>}

      <div className="space-y-3">
        {groups.map(([date, items]) => {
          const day = summarize(items)
          return (
            <Card key={date} className="py-2">
              <div className="flex justify-between border-b border-line py-1.5 text-xs text-muted">
                <span>{formatDayHeader(date, lang)}</span>
                <span className="tabular">{formatTHB(day.net, lang, { sign: true })}</span>
              </div>
              <div className="divide-y divide-line">
                {items.map((x) => (
                  <TransactionRow
                    key={x.id}
                    tx={x}
                    category={catMap.get(x.categoryId)}
                    account={accounts.length > 1 ? accById.get(x.accountId!) : undefined}
                  />
                ))}
              </div>
            </Card>
          )
        })}
      </div>
      {filtered.length > 0 && (
        <p className="py-4 text-center text-xs text-muted">{t('tx_count', { n: filtered.length })}</p>
      )}
    </Page>
  )
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'good' | 'bad' }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-2 py-2">
      <div className="text-xs text-muted">{label}</div>
      <div className={`tabular text-sm font-semibold ${tone === 'bad' ? 'text-bad' : tone === 'good' ? 'text-good' : ''}`}>
        {value}
      </div>
    </div>
  )
}
