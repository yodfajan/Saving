import { useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, ImagePlus, Trash2, X } from 'lucide-react'
import { db, type Transaction, type TxType } from '../db/db'
import { useI18n } from '../i18n/I18nProvider'
import { categoryName, round2, todayISO } from '../lib/format'
import { useObjectUrl } from '../lib/useObjectUrl'
import { useAccounts } from '../lib/useAccounts'
import AccountSelect from './AccountSelect'
import { Field, Segmented, btnPrimary, btnSecondary, inputCls } from './ui'

export interface LowConfidence {
  amount?: boolean
  date?: boolean
  merchant?: boolean
}

interface Props {
  initial?: Partial<Transaction>
  lowConfidence?: LowConfidence
  onSaved: (id: number) => void
  onDelete?: () => void
  /** When set, the page owns the type switch and the form hides its own. */
  type?: TxType
}

const PAYMENT_METHODS = ['cash', 'transfer', 'qr', 'card', 'other'] as const

export default function TransactionForm({ initial, lowConfidence, onSaved, onDelete, type: controlledType }: Props) {
  const { t, lang } = useI18n()
  const [ownType, setType] = useState<TxType>(initial?.type ?? 'expense')
  const type = controlledType ?? ownType
  const { accounts, balances } = useAccounts()
  const [accountId, setAccountId] = useState<number | undefined>(initial?.accountId)
  useEffect(() => {
    if (accountId == null && accounts.length) setAccountId(accounts[0].id)
  }, [accounts, accountId])
  const [amount, setAmount] = useState(initial?.amount != null ? initial.amount.toFixed(2) : '')
  const [categoryId, setCategoryId] = useState<number | undefined>(initial?.categoryId)
  const [date, setDate] = useState(initial?.date ?? todayISO())
  const [merchant, setMerchant] = useState(initial?.merchant ?? '')
  const [note, setNote] = useState(initial?.note ?? '')
  const [paymentMethod, setPaymentMethod] = useState(initial?.paymentMethod ?? 'cash')
  const [receiptImage, setReceiptImage] = useState<Blob | undefined>(initial?.receiptImage)
  const [errors, setErrors] = useState<{ amount?: string; category?: string }>({})
  const [touched, setTouched] = useState<LowConfidence>({})
  const [saving, setSaving] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const imageUrl = useObjectUrl(receiptImage)

  const allCategories = useLiveQuery(() => db.categories.toArray(), [])
  const categories = useMemo(() => (allCategories ?? []).filter((c) => c.type === type), [allCategories, type])

  // Keep the selected category valid for the chosen type.
  useEffect(() => {
    if (!categories.length) return
    if (!categories.some((c) => c.id === categoryId)) setCategoryId(categories[0].id)
  }, [categories, categoryId])

  const flag = (k: keyof LowConfidence) => lowConfidence?.[k] && !touched[k]

  async function save(e: React.FormEvent) {
    e.preventDefault()
    const value = round2(Number(amount.replace(/,/g, '')))
    const errs: typeof errors = {}
    if (!Number.isFinite(value) || value <= 0) errs.amount = t('form_errAmount')
    if (categoryId == null) errs.category = t('form_errCategory')
    setErrors(errs)
    if (Object.keys(errs).length) return
    setSaving(true)
    const record: Transaction = {
      ...(initial?.id != null ? { id: initial.id } : {}),
      type,
      amount: value,
      categoryId: categoryId!,
      accountId,
      date,
      merchant: merchant.trim() || undefined,
      note: note.trim() || undefined,
      paymentMethod,
      receiptImage,
      ocrText: initial?.ocrText,
      slipRef: initial?.slipRef,
      transferId: initial?.transferId,
      createdAt: initial?.createdAt ?? Date.now(),
    }
    const id = await db.transactions.put(record)
    setSaving(false)
    onSaved(id as number)
  }

  const flagHint = (k: keyof LowConfidence) =>
    flag(k) ? (
      <span className="mt-1 flex items-center gap-1 text-xs text-ink-2">
        <AlertTriangle size={13} aria-hidden /> {t('form_check')}
      </span>
    ) : null
  const flagCls = (k: keyof LowConfidence) => (flag(k) ? ' bg-warn-soft border-[#eda100]' : '')

  return (
    <form onSubmit={save} className="space-y-4" noValidate>
      {!controlledType && (
        <Segmented<TxType>
          value={type}
          onChange={setType}
          options={[
            { value: 'expense', label: t('expense') },
            { value: 'income', label: t('income') },
          ]}
        />
      )}

      <Field label={t('form_amount')} hint={errors.amount ? <Err>{errors.amount}</Err> : flagHint('amount')}>
        <input
          className={`${inputCls} tabular text-2xl font-bold${flagCls('amount')}`}
          inputMode="decimal"
          placeholder="0.00"
          value={amount}
          autoFocus={!initial?.id}
          onChange={(e) => {
            setAmount(e.target.value.replace(/[^\d.,]/g, ''))
            setTouched((s) => ({ ...s, amount: true }))
          }}
        />
      </Field>

      <div>
        <span className="mb-1 block text-sm font-medium text-ink-2">{t('form_category')}</span>
        <div className="grid grid-cols-4 gap-2">
          {categories.map((c) => (
            <button
              type="button"
              key={c.id}
              onClick={() => setCategoryId(c.id)}
              aria-pressed={categoryId === c.id}
              className={`flex flex-col items-center gap-1 rounded-xl border p-2 text-xs ${
                categoryId === c.id ? 'border-brand bg-brand-soft font-semibold' : 'border-line bg-surface'
              }`}
            >
              <span className="text-xl" aria-hidden>
                {c.icon}
              </span>
              <span className="line-clamp-2 text-center leading-tight">{categoryName(c, lang)}</span>
            </button>
          ))}
        </div>
        {errors.category && <Err>{errors.category}</Err>}
      </div>

      {accounts.length > 1 && (
        <AccountSelect label={t('acc_account')} accounts={accounts} balances={balances} value={accountId} onChange={setAccountId} />
      )}

      <div className="grid grid-cols-2 gap-3">
        <Field label={t('form_date')} hint={flagHint('date')}>
          <input
            type="date"
            className={`${inputCls}${flagCls('date')}`}
            value={date}
            onChange={(e) => {
              setDate(e.target.value || todayISO())
              setTouched((s) => ({ ...s, date: true }))
            }}
          />
        </Field>
        <Field label={t('form_payment')}>
          <select className={inputCls} value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
            {PAYMENT_METHODS.map((p) => (
              <option key={p} value={p}>
                {t(`pay_${p}`)}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <Field label={t('form_merchant')} hint={flagHint('merchant')}>
        <input
          className={`${inputCls}${flagCls('merchant')}`}
          placeholder={t('form_merchantPh')}
          value={merchant}
          onChange={(e) => {
            setMerchant(e.target.value)
            setTouched((s) => ({ ...s, merchant: true }))
          }}
        />
      </Field>

      <Field label={t('form_note')}>
        <input className={inputCls} placeholder={t('form_notePh')} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>

      <div>
        <span className="mb-1 block text-sm font-medium text-ink-2">{t('form_receipt')}</span>
        {imageUrl ? (
          <div className="relative w-fit">
            <a href={imageUrl} target="_blank" rel="noreferrer">
              <img src={imageUrl} alt={t('form_receipt')} className="max-h-48 rounded-xl border border-line" />
            </a>
            <button
              type="button"
              onClick={() => setReceiptImage(undefined)}
              className="absolute -top-2 -right-2 rounded-full bg-ink p-1 text-page"
              aria-label={t('form_remove')}
            >
              <X size={14} />
            </button>
          </div>
        ) : (
          <button type="button" className={btnSecondary} onClick={() => fileRef.current?.click()}>
            <ImagePlus size={18} aria-hidden /> {t('form_attach')}
          </button>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) setReceiptImage(f)
            e.target.value = ''
          }}
        />
      </div>

      {initial?.ocrText && (
        <details className="rounded-xl border border-line bg-surface p-3 text-sm">
          <summary className="cursor-pointer text-ink-2">{t('form_ocrText')}</summary>
          <pre className="mt-2 max-h-60 overflow-auto whitespace-pre-wrap font-sans text-xs text-ink-2">
            {initial.ocrText}
          </pre>
        </details>
      )}

      <div className="flex gap-3 pt-2">
        {onDelete && (
          <button type="button" className={`${btnSecondary} text-bad`} onClick={onDelete} aria-label={t('form_delete')}>
            <Trash2 size={18} aria-hidden />
          </button>
        )}
        <button type="submit" className={`${btnPrimary} flex-1`} disabled={saving}>
          {t('form_save')}
        </button>
      </div>
    </form>
  )
}

function Err({ children }: { children: React.ReactNode }) {
  return <span className="mt-1 block text-xs font-medium text-bad">{children}</span>
}
