import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Pencil, Trash2 } from 'lucide-react'
import AccountForm from '../components/AccountForm'
import TransactionRow from '../components/TransactionRow'
import TransferRow from '../components/TransferRow'
import { Card, MonthPicker, Page, SectionTitle } from '../components/ui'
import { db, type Transaction, type Transfer } from '../db/db'
import { KIND_ICON } from '../db/seed'
import { useI18n } from '../i18n/I18nProvider'
import { formatDayHeader, formatTHB, todayISO } from '../lib/format'
import { useAccounts } from '../lib/useAccounts'

type Item = { kind: 'tx'; date: string; createdAt: number; tx: Transaction } | { kind: 'tr'; date: string; createdAt: number; tr: Transfer }

export default function AccountDetail() {
  const { t, lang } = useI18n()
  const navigate = useNavigate()
  const id = Number(useParams().id)
  const [month, setMonth] = useState(todayISO().slice(0, 7))
  const [editing, setEditing] = useState(false)
  const { byId, balances, loaded } = useAccounts()
  const account = byId.get(id)

  const data = useLiveQuery(async () => {
    const [txs, out, inn, cats] = await Promise.all([
      db.transactions.where('accountId').equals(id).toArray(),
      db.transfers.where('fromAccountId').equals(id).toArray(),
      db.transfers.where('toAccountId').equals(id).toArray(),
      db.categories.toArray(),
    ])
    return { txs, transfers: [...out, ...inn], cats: new Map(cats.map((c) => [c.id!, c])) }
  }, [id])

  const groups = useMemo(() => {
    if (!data) return []
    const items: Item[] = [
      ...data.txs.filter((x) => x.date.startsWith(month)).map((tx) => ({ kind: 'tx' as const, date: tx.date, createdAt: tx.createdAt, tx })),
      ...data.transfers.filter((x) => x.date.startsWith(month)).map((tr) => ({ kind: 'tr' as const, date: tr.date, createdAt: tr.createdAt, tr })),
    ].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
    const m = new Map<string, Item[]>()
    for (const it of items) m.set(it.date, [...(m.get(it.date) ?? []), it])
    return [...m.entries()]
  }, [data, month])

  if (loaded && !account) return <Page title={t('acc_title')}><p className="text-muted">{t('form_notFound')}</p></Page>
  if (!account) return null
  const inUse = (data?.txs.length ?? 0) + (data?.transfers.length ?? 0) > 0

  async function remove() {
    if (inUse) return alert(t('acc_inUse'))
    if (!confirm(t('acc_confirmDelete'))) return
    await db.accounts.delete(id)
    navigate('/accounts', { replace: true })
  }

  return (
    <Page
      title={`${KIND_ICON[account.kind]} ${account.name}`}
      action={
        <div className="flex gap-1">
          <button type="button" className="rounded-full p-2 text-ink-2" onClick={() => setEditing((v) => !v)} aria-label={t('acc_edit')}>
            <Pencil size={18} />
          </button>
          <button type="button" className="rounded-full p-2 text-ink-2" onClick={remove} aria-label={t('form_delete')}>
            <Trash2 size={18} />
          </button>
        </div>
      }
    >
      <Card className="mb-3 bg-brand-soft">
        <p className="text-sm text-ink-2">{t(`kind_${account.kind}`)}</p>
        <p className="tabular text-3xl font-bold">{formatTHB(balances.get(id) ?? 0, lang)}</p>
      </Card>

      {editing && (
        <Card className="mb-3">
          <SectionTitle>{t('acc_edit')}</SectionTitle>
          <AccountForm initial={account} onDone={() => setEditing(false)} />
        </Card>
      )}

      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-ink-2">{t('acc_activity')}</h2>
        <MonthPicker month={month} onChange={setMonth} />
      </div>
      {data && groups.length === 0 && <p className="py-8 text-center text-muted">{t('acc_noActivity')}</p>}
      <div className="space-y-3">
        {groups.map(([date, items]) => (
          <Card key={date} className="py-2">
            <div className="border-b border-line py-1.5 text-xs text-muted">{formatDayHeader(date, lang)}</div>
            <div className="divide-y divide-line">
              {items.map((it) =>
                it.kind === 'tx' ? (
                  <TransactionRow key={`tx${it.tx.id}`} tx={it.tx} category={data!.cats.get(it.tx.categoryId)} />
                ) : (
                  <TransferRow key={`tr${it.tr.id}`} transfer={it.tr} byId={byId} accountId={id} />
                ),
              )}
            </div>
          </Card>
        ))}
      </div>
    </Page>
  )
}
