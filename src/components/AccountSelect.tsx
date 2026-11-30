import type { Account } from '../db/db'
import { AccountIcon } from './icons'
import { useI18n } from '../i18n/I18nProvider'
import { formatTHB } from '../lib/format'

interface Props {
  label: string
  accounts: Account[]
  balances?: Map<number, number>
  value?: number
  onChange: (id: number) => void
  disabledId?: number
}

/** Horizontally scrolling account chips, easy to tap on a phone. */
export default function AccountSelect({ label, accounts, balances, value, onChange, disabledId }: Props) {
  const { lang } = useI18n()
  return (
    <div role="radiogroup" aria-label={label}>
      <span className="mb-1 block text-label font-medium text-ink-2">{label}</span>
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {accounts.map((a) => {
          const selected = value === a.id
          const disabled = disabledId === a.id
          return (
            <button
              type="button"
              key={a.id}
              role="radio"
              aria-checked={selected}
              disabled={disabled}
              onClick={() => onChange(a.id!)}
              className={`flex shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-left text-label disabled:opacity-35 ${
                selected ? 'border-brand bg-brand-soft font-semibold' : 'border-line bg-surface'
              }`}
            >
              <AccountIcon kind={a.kind} size={20} className={selected ? 'text-brand' : 'text-ink-2'} />
              <span>
                <span className="block max-w-36 truncate">{a.name}</span>
                {balances && (
                  <span className="tabular block text-caption font-normal text-muted">{formatTHB(balances.get(a.id!) ?? 0, lang)}</span>
                )}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
