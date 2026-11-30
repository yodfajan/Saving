import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, ChevronDown, ImagePlus, Trash2, X } from 'lucide-react'
import { db, getSetting, setSetting, type AccountKind, type Transaction, type TxType } from '../db/db'
import { useI18n } from '../i18n/I18nProvider'
import { categoryName, round2, todayISO } from '../lib/format'
import { useObjectUrl } from '../lib/useObjectUrl'
import { useAccounts } from '../lib/useAccounts'
import { useAccountsEnabled } from '../lib/features'
import AccountSelect from './AccountSelect'
import { CategoryIcon, catColor, tint } from './icons'
import { syncRecurringFromRecord } from '../lib/recurring'
import { Field, Segmented, Switch, btnPrimary, btnSecondary, inputCls, useRovingRadio } from './ui'

export interface LowConfidence {
  amount?: boolean
  date?: boolean
  merchant?: boolean
}

interface Props {
  initial?: Partial<Transaction>
  lowConfidence?: LowConfidence
  onSaved: (id: number, saved: Transaction) => void
  onDelete?: () => void
  /** When set, the page owns the type switch and the form hides its own. */
  type?: TxType
}

const PAYMENT_BY_KIND: Record<AccountKind, string> = { cash: 'cash', bank: 'transfer', ewallet: 'qr', other: 'card' }
const norm = (s?: string) => (s ?? '').trim().toLowerCase().replace(/\s+/g, ' ')

export default function TransactionForm({ initial, lowConfidence, onSaved, onDelete, type: controlledType }: Props) {
  const { t, lang } = useI18n()
  const [ownType, setType] = useState<TxType>(initial?.type ?? 'expense')
  const type = controlledType ?? ownType
  const { accounts, balances, byId } = useAccounts()
  const accountsOn = useAccountsEnabled()
  const [accountId, setAccountId] = useState<number | undefined>(initial?.accountId)
  const [amount, setAmount] = useState(initial?.amount != null ? initial.amount.toFixed(2) : '')
  const [categoryId, setCategoryId] = useState<number | undefined>(initial?.categoryId)
  const [date, setDate] = useState(initial?.date ?? todayISO())
  const [merchant, setMerchant] = useState(initial?.merchant ?? '')
  const [note, setNote] = useState(initial?.note ?? '')
  const [receiptImage, setReceiptImage] = useState<Blob | undefined>(initial?.receiptImage)
  const [moreOpen, setMoreOpen] = useState(!!(initial?.note || initial?.receiptImage))
  // "Repeat every month": on when this record belongs to an active recurring entry.
  const [repeat, setRepeat] = useState(false)
  useEffect(() => {
    if (initial?.recurringId == null) return
    void db.recurring.get(initial.recurringId).then((r) => setRepeat(!!r?.active))
  }, [initial?.recurringId])
  const [errors, setErrors] = useState<{ amount?: string; category?: string }>({})
  const [touched, setTouched] = useState<LowConfidence & { category?: boolean; account?: boolean }>({})
  const [saving, setSaving] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const imageUrl = useObjectUrl(receiptImage)
  const ids = { merchants: useId(), more: useId(), category: useId() }

  // Default account: the one used last time.
  useEffect(() => {
    if (accountId != null || !accounts.length) return
    void getSetting<number | undefined>('lastAccountId', undefined).then((last) => {
      setAccountId(accounts.some((a) => a.id === last) ? last : accounts[0].id)
    })
  }, [accounts, accountId])

  const allCategories = useLiveQuery(() => db.categories.toArray(), [])
  const categories = useMemo(() => (allCategories ?? []).filter((c) => c.type === type), [allCategories, type])
  useEffect(() => {
    if (!categories.length) return
    if (!categories.some((c) => c.id === categoryId)) setCategoryId(categories[0].id)
  }, [categories, categoryId])

  const pickCategory = (i: number) => {
    setCategoryId(categories[i].id)
    setTouched((s) => ({ ...s, category: true }))
  }
  const catRoving = useRovingRadio(
    categories.length,
    categories.findIndex((c) => c.id === categoryId),
    pickCategory,
  )

  // Recent shop / payee names for suggestions.
  const recentMerchants = useLiveQuery(async () => {
    const recent = await db.transactions.orderBy('createdAt').reverse().limit(300).toArray()
    return [...new Set(recent.filter((x) => x.type === type && x.merchant && x.transferId == null).map((x) => x.merchant!.trim()))].slice(0, 40)
  }, [type])

  /** Same shop as before: reuse its category and account unless the user already chose. */
  async function applyMerchantMemory(name: string) {
    const key = norm(name)
    if (!key) return
    const last = await db.transactions
      .orderBy('createdAt')
      .reverse()
      .filter((x) => x.type === type && norm(x.merchant) === key && x.transferId == null)
      .first()
    if (!last) return
    if (!touched.category && categories.some((c) => c.id === last.categoryId)) setCategoryId(last.categoryId)
    if (!touched.account && last.accountId != null && byId.has(last.accountId)) setAccountId(last.accountId)
  }

  const flag = (k: keyof LowConfidence) => lowConfidence?.[k] && !touched[k]
  const flagHint = (k: keyof LowConfidence) =>
    flag(k) ? (
      <span className="mt-1.5 flex items-center gap-1 text-caption text-ink-2">
        <AlertTriangle size={14} aria-hidden /> {t('form_check')}
      </span>
    ) : null
  const flagCls = (k: keyof LowConfidence) => (flag(k) ? ' bg-warn-soft border-warn-line' : '')

  async function save(e: React.FormEvent) {
    e.preventDefault()
    const value = round2(Number(amount.replace(/,/g, '')))
    const errs: typeof errors = {}
    if (!Number.isFinite(value) || value <= 0) errs.amount = t('form_errAmount')
    if (categoryId == null) errs.category = t('form_errCategory')
    setErrors(errs)
    if (Object.keys(errs).length) return
    setSaving(true)
    const kind = accountId != null ? byId.get(accountId)?.kind : undefined
    const record: Transaction = {
      ...(initial?.id != null ? { id: initial.id } : {}),
      type,
      amount: value,
      categoryId: categoryId!,
      accountId,
      date,
      merchant: merchant.trim() || undefined,
      note: note.trim() || undefined,
      paymentMethod: initial?.paymentMethod ?? (kind ? PAYMENT_BY_KIND[kind] : undefined),
      receiptImage,
      ocrText: initial?.ocrText,
      slipRef: initial?.slipRef,
      imageHash: initial?.imageHash,
      transferId: initial?.transferId,
      recurringId: initial?.recurringId,
      createdAt: initial?.createdAt ?? Date.now(),
    }
    const id = (await db.transactions.put(record)) as number
    if (repeat || record.recurringId != null) await syncRecurringFromRecord({ ...record, id }, repeat)
    if (accountId != null) void setSetting('lastAccountId', accountId)
    setSaving(false)
    onSaved(id, { ...record, id })
  }

  return (
    <form onSubmit={save} className="space-y-5" noValidate>
      {!controlledType && (
        <Segmented<TxType>
          value={type}
          onChange={setType}
          label={t('form_type')}
          options={[
            { value: 'expense', label: t('expense') },
            { value: 'income', label: t('income') },
            { value: 'saving', label: t('savingType') },
          ]}
        />
      )}
      {type === 'saving' && <p className="-mt-2 text-caption text-muted">{t('saving_hint')}</p>}

      <Field label={t('form_amount')} hint={errors.amount ? <Err>{errors.amount}</Err> : flagHint('amount')}>
        <input
          className={`${inputCls} tabular text-heading font-bold${flagCls('amount')}`}
          inputMode="decimal"
          enterKeyHint="done"
          placeholder="0.00"
          value={amount}
          aria-invalid={!!errors.amount}
          onChange={(e) => {
            setAmount(e.target.value.replace(/[^\d.,]/g, ''))
            setTouched((s) => ({ ...s, amount: true }))
          }}
        />
      </Field>

      <div>
        <span id={ids.category} className="mb-1.5 block text-label font-medium text-ink-2">
          {t('form_category')}
        </span>
        <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-labelledby={ids.category}>
          {categories.map((c, i) => {
            const selected = categoryId === c.id
            const color = catColor(c.color)
            return (
              <button
                type="button"
                key={c.id}
                ref={catRoving.ref(i)}
                role="radio"
                aria-checked={selected}
                tabIndex={catRoving.tabIndex(i)}
                onKeyDown={catRoving.onKeyDown(i)}
                onClick={() => pickCategory(i)}
                className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border px-1 py-2 text-caption ${
                  selected ? 'border-brand bg-brand-soft font-semibold text-ink' : 'border-line bg-surface text-ink-2'
                }`}
              >
                <span
                  className="flex h-8 w-8 items-center justify-center rounded-full"
                  style={{ background: tint(color, selected ? 24 : 14), color: `color-mix(in oklch, ${color} 70%, var(--ink))` }}
                >
                  <CategoryIcon icon={c.icon} size={17} />
                </span>
                <span className="line-clamp-2 text-center leading-tight">{categoryName(c, lang)}</span>
              </button>
            )
          })}
        </div>
        {errors.category && <Err>{errors.category}</Err>}
      </div>

      {accountsOn && accounts.length > 1 && (
        <AccountSelect
          label={t('acc_account')}
          accounts={accounts}
          balances={balances}
          value={accountId}
          onChange={(id) => {
            setAccountId(id)
            setTouched((s) => ({ ...s, account: true }))
          }}
        />
      )}

      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-3">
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
        <Field label={t('form_merchant')} hint={flagHint('merchant')}>
          <input
            className={`${inputCls}${flagCls('merchant')}`}
            placeholder={t('form_merchantPh')}
            value={merchant}
            list={ids.merchants}
            autoComplete="off"
            enterKeyHint="done"
            onChange={(e) => {
              setMerchant(e.target.value)
              setTouched((s) => ({ ...s, merchant: true }))
              if (recentMerchants?.includes(e.target.value)) void applyMerchantMemory(e.target.value)
            }}
            onBlur={(e) => void applyMerchantMemory(e.target.value)}
          />
          <datalist id={ids.merchants}>
            {recentMerchants?.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </Field>
      </div>

      <Switch
        checked={repeat}
        onChange={setRepeat}
        label={t('rec_repeat')}
        hint={repeat ? t('rec_repeatHint', { day: Number(date.slice(8, 10)) }) : t('rec_repeatOff')}
      />

      <div>
        <button
          type="button"
          className="flex min-h-11 w-full items-center justify-between rounded-xl text-label font-medium text-ink-2"
          aria-expanded={moreOpen}
          aria-controls={ids.more}
          onClick={() => setMoreOpen((v) => !v)}
        >
          <span>
            {t('form_more')}
            {!moreOpen && (note || receiptImage) ? ` · ${[note && t('form_note'), receiptImage && t('form_receipt')].filter(Boolean).join(', ')}` : ''}
          </span>
          <ChevronDown size={18} className={`transition-transform duration-150 ${moreOpen ? 'rotate-180' : ''}`} aria-hidden />
        </button>
        <div id={ids.more} hidden={!moreOpen} className="space-y-4 pt-2">
          <Field label={t('form_note')}>
            <input className={inputCls} placeholder={t('form_notePh')} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>

          <div>
            <span className="mb-1.5 block text-label font-medium text-ink-2">{t('form_receipt')}</span>
            {imageUrl ? (
              <div className="relative w-fit pt-2 pr-2">
                <a href={imageUrl} target="_blank" rel="noreferrer" aria-label={t('form_openPhoto')}>
                  <img src={imageUrl} alt={t('form_receipt')} className="max-h-48 rounded-xl border border-line" />
                </a>
                <button
                  type="button"
                  onClick={() => setReceiptImage(undefined)}
                  className="absolute -top-2 -right-2 flex h-11 w-11 items-center justify-center"
                  aria-label={t('form_remove')}
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-ink text-page shadow">
                    <X size={16} />
                  </span>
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
            <details className="rounded-xl border border-line bg-surface p-3 text-label">
              <summary className="min-h-11 cursor-pointer content-center text-ink-2">{t('form_ocrText')}</summary>
              <pre className="mt-2 max-h-60 overflow-auto font-sans text-caption whitespace-pre-wrap text-ink-2">{initial.ocrText}</pre>
            </details>
          )}
        </div>
      </div>

      <div className="flex gap-3 pt-1">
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
  return (
    <span className="mt-1.5 block text-caption font-medium text-bad" role="alert">
      {children}
    </span>
  )
}
