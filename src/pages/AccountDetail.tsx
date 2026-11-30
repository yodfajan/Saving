import { Fragment, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDownLeft, ArrowUpRight, Pencil, Trash2 } from 'lucide-react'
import AccountForm from '../components/AccountForm'
import { AccountIcon, CategoryIcon } from '../components/icons'
import { useToast } from '../components/Toast'
import { Card, IconButton, MonthPicker, Page, SectionTitle } from '../components/ui'
import { db, type Category } from '../db/db'
import { useI18n } from '../i18n/I18nProvider'
import { categoryName, formatDayHeader, formatTHB, todayISO } from '../lib/format'
import { buildLedger, type LedgerEntry } from '../lib/ledger'
import { deleteAccountUndoable } from '../lib/undo'
import { useAccounts } from '../lib/useAccounts'

/** Account page as a passbook: every line with the balance after it, newest first. */
export default function AccountDetail() {
  const { t, lang } = useI18n()
  const navigate = useNavigate()
  const toast = useToast()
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

  const ledger = useMemo(
    () => (data && account ? buildLedger(account, data.txs, data.transfers, month) : undefined),
    [data, account, month],
  )

  if (loaded && !account)
    return (
      <Page title={t('acc_title')} back="/accounts">
        <p className="text-body text-muted">{t('form_notFound')}</p>
      </Page>
    )
  if (!account) return null
  const inUse = (data?.txs.length ?? 0) + (data?.transfers.length ?? 0) > 0
  const balance = balances.get(id) ?? 0
  const isNow = month === todayISO().slice(0, 7)

  async function remove() {
    const restore = await deleteAccountUndoable(id)
    toast(t('toast_deleted'), { undo: restore })
    navigate('/accounts', { replace: true })
  }

  return (
    <Page
      title={account.name}
      back="/accounts"
      action={
        <div className="-mr-2 flex">
          <IconButton label={t('acc_edit')} onClick={() => setEditing((v) => !v)}>
            <Pencil size={19} />
          </IconButton>
          {!inUse && (
            <IconButton label={t('form_delete')} onClick={remove} tone="danger">
              <Trash2 size={19} />
            </IconButton>
          )}
        </div>
      }
    >
      <div className="mb-6">
        <p className="flex items-center gap-1.5 text-label text-ink-2">
          <AccountIcon kind={account.kind} size={16} /> {t(`kind_${account.kind}`)}
        </p>
        <p className={`tabular text-figure font-bold ${balance < 0 ? 'text-bad' : ''}`}>{formatTHB(balance, lang)}</p>
      </div>

      {editing && (
        <Card className="mb-6">
          <SectionTitle>{t('acc_edit')}</SectionTitle>
          <AccountForm initial={account} onDone={() => setEditing(false)} />
          {inUse && <p className="mt-3 text-caption text-muted">{t('acc_inUse')}</p>}
        </Card>
      )}

      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-body font-semibold">{t('pb_title')}</h2>
        <MonthPicker month={month} onChange={setMonth} />
      </div>

      {ledger && (
        <>
          {/* Month totals: in / out */}
          <dl className="mb-3 flex gap-4 text-label">
            <div className="flex items-center gap-1">
              <ArrowDownLeft size={16} className="text-good" aria-hidden />
              <dt className="text-ink-2">{t('pb_in')}</dt>
              <dd className="tabular font-semibold">{formatTHB(ledger.totalIn, lang)}</dd>
            </div>
            <div className="flex items-center gap-1">
              <ArrowUpRight size={16} className="text-ink-2" aria-hidden />
              <dt className="text-ink-2">{t('pb_out')}</dt>
              <dd className="tabular font-semibold">{formatTHB(ledger.totalOut, lang)}</dd>
            </div>
          </dl>

          <section className="rounded-2xl border border-line bg-surface" aria-label={t('pb_title')}>
            <div className="flex min-h-12 items-center justify-between border-b border-line px-4 text-label">
              <span className="font-medium">{isNow ? t('pb_balanceNow') : t('pb_carriedForward')}</span>
              <span className="tabular font-semibold">{formatTHB(ledger.closing, lang)}</span>
            </div>

            {ledger.entries.length === 0 && <p className="px-4 py-6 text-center text-label text-muted">{t('acc_noActivity')}</p>}

            <ol>
              {ledger.entries.map((e, i) => {
                const newDay = i === 0 || ledger.entries[i - 1].date !== e.date
                return (
                  <Fragment key={`${e.kind}${e.id}`}>
                    {newDay && (
                      <li className="bg-surface-2/60 px-4 py-1 text-caption text-muted" aria-hidden>
                        {formatDayHeader(e.date, lang)}
                      </li>
                    )}
                    <li className="border-b border-line last:border-b-0">
                      <PassbookLine entry={e} cats={data!.cats} />
                    </li>
                  </Fragment>
                )
              })}
            </ol>

            {/* Passbook-style double rule above the brought-forward line, no tinted panel. */}
            <div className="flex min-h-12 items-center justify-between border-t-[3px] border-double border-field px-4 text-label text-ink-2">
              <span>{t('pb_broughtForward')}</span>
              <span className="tabular font-semibold">{formatTHB(ledger.opening, lang)}</span>
            </div>
          </section>
        </>
      )}
    </Page>
  )
}

function PassbookLine({ entry: e, cats }: { entry: LedgerEntry; cats: Map<number, Category> }) {
  const { t, lang } = useI18n()
  const { byId } = useAccounts()
  const incoming = e.amount >= 0

  let title: string
  let sub: string | undefined
  let icon: React.ReactNode
  let to: string
  if (e.kind === 'tx') {
    const c = cats.get(e.tx.categoryId)
    title = categoryName(c, lang)
    sub = [e.tx.merchant, e.tx.note].filter(Boolean).join(' · ') || undefined
    icon = <CategoryIcon icon={c?.icon} size={16} />
    to = `/edit/${e.tx.id}`
  } else {
    const other = byId.get(e.direction === 'out' ? e.tr.toAccountId : e.tr.fromAccountId)
    const topUp = e.direction === 'out' && other?.kind === 'ewallet'
    title = e.direction === 'out' ? t(topUp ? 'pb_topUpTo' : 'pb_transferTo', { name: other?.name ?? '?' }) : t('pb_transferFrom', { name: other?.name ?? '?' })
    sub = [e.fee ? t('pb_inclFee', { amount: formatTHB(e.fee, lang) }) : null, e.tr.note].filter(Boolean).join(' · ') || undefined
    icon = e.direction === 'out' ? <ArrowUpRight size={16} /> : <ArrowDownLeft size={16} />
    to = `/transfer/${e.tr.id}`
  }

  return (
    <Link to={to} className="flex min-h-16 items-center gap-3 px-4 py-2.5">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink-2" aria-hidden>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-3">
          <span className="truncate text-body font-medium">{title}</span>
          <span className={`tabular shrink-0 text-body font-semibold ${incoming ? 'text-good' : 'text-ink'}`}>
            <span className="sr-only">{incoming ? t('pb_in') : t('pb_out')} </span>
            {formatTHB(e.amount, lang, { sign: true })}
          </span>
        </span>
        <span className="flex items-baseline justify-between gap-3 text-caption text-muted">
          <span className="truncate">{sub}</span>
          <span className="tabular shrink-0">
            {t('pb_balance')} {formatTHB(e.balance, lang)}
          </span>
        </span>
      </span>
    </Link>
  )
}
