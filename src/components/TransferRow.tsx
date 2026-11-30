import { Link } from 'react-router-dom'
import { ArrowLeftRight, Smartphone } from 'lucide-react'
import type { Account, Transfer } from '../db/db'
import { useI18n } from '../i18n/I18nProvider'
import { formatDate, formatTHB } from '../lib/format'

interface Props {
  transfer: Transfer
  byId: Map<number, Account>
  /** When shown inside one account, the amount is signed from its point of view. */
  accountId?: number
  showDate?: boolean
}

export default function TransferRow({ transfer: tr, byId, accountId, showDate }: Props) {
  const { t, lang } = useI18n()
  const from = byId.get(tr.fromAccountId)?.name ?? '?'
  const to = byId.get(tr.toAccountId)?.name ?? '?'
  const topUp = byId.get(tr.toAccountId)?.kind === 'ewallet'
  const signed = accountId == null ? null : accountId === tr.fromAccountId ? -tr.amount : tr.amount
  const sub = [
    showDate ? formatDate(tr.date, lang) : null,
    tr.fee ? t('tr_feeLabel', { amount: formatTHB(tr.fee, lang) }) : null,
    tr.note,
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <Link to={`/transfer/${tr.id}`} className="flex min-h-14 items-center gap-3 py-2.5">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink-2" aria-hidden>
        {topUp ? <Smartphone size={18} /> : <ArrowLeftRight size={18} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">
          {topUp ? t('topup') : t('transfer_short')}: {from} → {to}
        </span>
        {sub && <span className="block truncate text-label text-muted">{sub}</span>}
      </span>
      <span className="tabular shrink-0 font-semibold text-ink-2">
        {signed == null ? formatTHB(tr.amount, lang) : formatTHB(signed, lang, { sign: true })}
      </span>
    </Link>
  )
}
