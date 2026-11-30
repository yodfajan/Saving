import { useState } from 'react'
import { db, type Account, type AccountKind } from '../db/db'
import { ACCOUNT_PRESETS, PALETTE } from '../db/seed'
import { useI18n } from '../i18n/I18nProvider'
import { round2 } from '../lib/format'
import { Field, Segmented, btnPrimary, btnSecondary, inputCls } from './ui'

interface Props {
  initial?: Account
  colorIndex?: number
  onDone: () => void
}

export default function AccountForm({ initial, colorIndex = 0, onDone }: Props) {
  const { t } = useI18n()
  const [kind, setKind] = useState<AccountKind>(initial?.kind ?? 'bank')
  const [name, setName] = useState(initial?.name ?? '')
  const [opening, setOpening] = useState(initial ? String(initial.openingBalance) : '')
  const [slipDigits, setSlipDigits] = useState(initial?.slipDigits ?? '')
  const presets = kind === 'bank' || kind === 'ewallet' ? ACCOUNT_PRESETS[kind] : []

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    const openingBalance = round2(Number(opening.replace(/,/g, '')) || 0)
    const digits = slipDigits.replace(/\D/g, '') || undefined
    if (initial?.id != null) {
      await db.accounts.update(initial.id, { name: name.trim(), kind, openingBalance, slipDigits: digits })
    } else {
      await db.accounts.add({
        name: name.trim(),
        kind,
        openingBalance,
        slipDigits: digits,
        color: PALETTE[colorIndex % PALETTE.length],
        createdAt: Date.now(),
      })
    }
    onDone()
  }

  return (
    <form onSubmit={save} className="space-y-3">
      <Segmented<AccountKind>
        value={kind}
        onChange={setKind}
        options={[
          { value: 'bank', label: t('kind_bank') },
          { value: 'ewallet', label: t('kind_ewallet') },
          { value: 'cash', label: t('kind_cash') },
          { value: 'other', label: t('kind_other') },
        ]}
      />
      <Field label={t('acc_name')}>
        <input className={inputCls} placeholder={t('acc_namePh')} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      {presets.length > 0 && (
        <div>
          <span className="mb-1 block text-xs text-muted">{t('acc_suggest')}</span>
          <div className="flex flex-wrap gap-1.5">
            {presets.map((p) => (
              <button
                type="button"
                key={p}
                onClick={() => setName(p)}
                className={`rounded-full border px-3 py-1 text-sm ${name === p ? 'border-brand bg-brand-soft' : 'border-line bg-surface'}`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      )}
      <Field label={t('acc_opening')} hint={<span className="mt-1 block text-xs text-muted">{t('acc_openingHint')}</span>}>
        <input
          className={`${inputCls} tabular`}
          inputMode="decimal"
          placeholder="0.00"
          value={opening}
          onChange={(e) => setOpening(e.target.value.replace(/[^\d.,-]/g, ''))}
        />
      </Field>
      {kind !== 'cash' && (
        <Field label={t('acc_slipDigits')} hint={<span className="mt-1 block text-xs text-muted">{t('acc_slipDigitsHint')}</span>}>
          <input
            className={`${inputCls} tabular`}
            inputMode="numeric"
            placeholder="1234"
            maxLength={10}
            value={slipDigits}
            onChange={(e) => setSlipDigits(e.target.value.replace(/\D/g, ''))}
          />
        </Field>
      )}
      <div className="flex gap-3">
        <button type="button" className={`${btnSecondary} flex-1`} onClick={onDone}>
          {t('goal_cancel')}
        </button>
        <button type="submit" className={`${btnPrimary} flex-1`} disabled={!name.trim()}>
          {t('form_save')}
        </button>
      </div>
    </form>
  )
}
