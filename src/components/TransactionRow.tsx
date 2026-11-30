import { Link } from 'react-router-dom'
import { Receipt } from 'lucide-react'
import type { Account, Category, Transaction } from '../db/db'
import { useI18n } from '../i18n/I18nProvider'
import { categoryName, formatTHB } from '../lib/format'
import { CategoryIcon, IconBadge, catColor } from './icons'

export default function TransactionRow({ tx, category, account }: { tx: Transaction; category?: Category; account?: Account }) {
  const { t, lang } = useI18n()
  const name = categoryName(category, lang)
  const sub = [tx.merchant, tx.note, account?.name].filter(Boolean).join(' · ')
  const income = tx.type === 'income'
  return (
    <Link
      to={tx.transferId != null ? `/transfer/${tx.transferId}` : `/edit/${tx.id}`}
      className="flex min-h-14 items-center gap-3 py-2.5"
    >
      <IconBadge color={catColor(category?.color)}>
        <CategoryIcon icon={category?.icon} size={19} />
      </IconBadge>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1 text-body font-medium">
          <span className="truncate">{name}</span>
          {tx.receiptImage && <Receipt size={14} className="shrink-0 text-muted" aria-label={t('form_receipt')} />}
        </span>
        {sub && <span className="block truncate text-label text-muted">{sub}</span>}
      </span>
      {tx.type === 'saving' ? (
        // Put aside, not spent: no minus sign, labelled as saving.
        <span className="shrink-0 text-right">
          <span className="tabular block text-body font-semibold text-brand">{formatTHB(tx.amount, lang)}</span>
          <span className="block text-caption text-muted">{t('savingType')}</span>
        </span>
      ) : (
        <span className={`tabular shrink-0 text-body font-semibold ${income ? 'text-good' : 'text-ink'}`}>
          <span className="sr-only">{income ? t('income') : t('expense')} </span>
          {formatTHB(income ? tx.amount : -tx.amount, lang, { sign: true })}
        </span>
      )}
    </Link>
  )
}
