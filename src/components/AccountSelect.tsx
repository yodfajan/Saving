import type { Account } from '../db/db'
import { KIND_ICON } from '../db/seed'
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
      <span className="mb-1 block text-sm font-medium text-ink-2">{label}</span>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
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
              className={`flex shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm disabled:opacity-35 ${
                selected ? 'border-brand bg-brand-soft font-semibold' : 'border-line bg-surface'
              }`}
            >
              <span className="text-lg" aria-hidden>
                {KIND_ICON[a.kind]}
              </span>
              <span>
                <span className="block max-w-36 truncate">{a.name}</span>
                {balances && (
                  <span className="tabular block text-xs font-normal text-muted">{formatTHB(balances.get(a.id!) ?? 0, lang)}</span>
                )}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
