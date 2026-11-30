import { Link } from 'react-router-dom'
import { Receipt } from 'lucide-react'
import type { Account, Category, Transaction } from '../db/db'
import { useI18n } from '../i18n/I18nProvider'
import { categoryName, formatTHB } from '../lib/format'

export default function TransactionRow({ tx, category, account }: { tx: Transaction; category?: Category; account?: Account }) {
  const { lang } = useI18n()
  const name = categoryName(category, lang)
  const sub = [tx.merchant, tx.note, account?.name].filter(Boolean).join(' · ')
  return (
    <Link to={tx.transferId != null ? `/transfer/${tx.transferId}` : `/edit/${tx.id}`} className="flex items-center gap-3 py-2.5">
      <span
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-lg"
        style={{ background: `${category?.color ?? '#898781'}22` }}
        aria-hidden
      >
        {category?.icon ?? '•'}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1 font-medium">
          <span className="truncate">{name}</span>
          {tx.receiptImage && <Receipt size={14} className="shrink-0 text-muted" aria-label="receipt" />}
        </span>
        {sub && <span className="block truncate text-sm text-muted">{sub}</span>}
      </span>
      <span className={`tabular shrink-0 font-semibold ${tx.type === 'income' ? 'text-good' : 'text-ink'}`}>
        {formatTHB(tx.type === 'income' ? tx.amount : -tx.amount, lang, { sign: true })}
      </span>
    </Link>
  )
}
