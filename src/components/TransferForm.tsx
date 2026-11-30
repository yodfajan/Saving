import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownUp, Trash2, X } from 'lucide-react'
import { useObjectUrl } from '../lib/useObjectUrl'
import type { Transfer } from '../db/db'
import { useI18n } from '../i18n/I18nProvider'
import { formatTHB, round2, todayISO } from '../lib/format'
import { saveTransfer } from '../lib/transfers'
import { useAccounts } from '../lib/useAccounts'
import AccountSelect from './AccountSelect'
import { Field, Hint, btnPrimary, btnSecondary, inputCls } from './ui'

interface Props {
  /** A saved transfer to edit, or a partial prefill (e.g. from a scanned slip) */
  initial?: Partial<Transfer>
  onSaved: (id: number, isNew: boolean) => void
  onDelete?: () => void
}

export default function TransferForm({ initial, onSaved, onDelete }: Props) {
  const { t, lang } = useI18n()
  const { accounts, balances, byId, loaded } = useAccounts()
  const [fromId, setFromId] = useState<number | undefined>(initial?.fromAccountId)
  const [toId, setToId] = useState<number | undefined>(initial?.toAccountId)
  const [amount, setAmount] = useState(initial?.amount != null ? initial.amount.toFixed(2) : '')
  const [fee, setFee] = useState(initial?.fee ? initial.fee.toFixed(2) : '')
  const [date, setDate] = useState(initial?.date ?? todayISO())
  const [note, setNote] = useState(initial?.note ?? '')
  const [receiptImage, setReceiptImage] = useState(initial?.receiptImage)
  const [error, setError] = useState<string>()
  const imageUrl = useObjectUrl(receiptImage)

  // Fill missing sides: from the first bank (or first account), to the first e-wallet (or another account).
  useEffect(() => {
    if (accounts.length < 2 || (fromId != null && toId != null)) return
    const from = fromId ?? (accounts.find((a) => a.kind === 'bank' && a.id !== toId) ?? accounts.find((a) => a.id !== toId)!).id
    const to =
      toId ?? (accounts.find((a) => a.kind === 'ewallet' && a.id !== from) ?? accounts.find((a) => a.id !== from)!).id
    setFromId(from)
    setToId(to)
  }, [accounts, fromId, toId])

  if (loaded && accounts.length < 2) {
    return (
      <div className="space-y-3 rounded-2xl border border-dashed border-line p-6 text-center">
        <p className="text-muted">{t('acc_needTwo')}</p>
        <Link to="/accounts?new=1" className={btnPrimary}>
          {t('acc_add')}
        </Link>
      </div>
    )
  }

  const isTopUp = toId != null && byId.get(toId)?.kind === 'ewallet'
  const amountValue = round2(Number(amount.replace(/,/g, '')))
  const feeValue = fee.trim() ? round2(Number(fee.replace(/,/g, ''))) : 0

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!Number.isFinite(amountValue) || amountValue <= 0) return setError(t('form_errAmount'))
    if (!Number.isFinite(feeValue) || feeValue < 0) return setError(t('tr_errFee'))
    if (fromId == null || toId == null || fromId === toId) return setError(t('tr_same'))
    setError(undefined)
    const id = await saveTransfer({
      ...(initial?.id != null ? { id: initial.id } : {}),
      fromAccountId: fromId,
      toAccountId: toId,
      amount: amountValue,
      fee: feeValue || undefined,
      date,
      note: note.trim() || undefined,
      receiptImage,
      ocrText: initial?.ocrText,
      slipRef: initial?.slipRef,
      imageHash: initial?.imageHash,
      createdAt: initial?.createdAt ?? Date.now(),
    })
    onSaved(id, initial?.id == null)
  }

  return (
    <form onSubmit={save} className="space-y-5" noValidate>
      <Field label={t('form_amount')}>
        <input
          className={`${inputCls} tabular text-heading font-bold`}
          inputMode="decimal"
          enterKeyHint="done"
          placeholder="0.00"
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ''))}
        />
      </Field>

      <AccountSelect
        label={t('tr_from')}
        accounts={accounts}
        balances={balances}
        value={fromId}
        disabledId={toId}
        onChange={setFromId}
      />
      <div className="flex justify-center">
        <button
          type="button"
          className="flex min-h-11 items-center gap-1.5 rounded-full border border-field bg-surface px-4 text-label text-ink-2"
          onClick={() => {
            setFromId(toId)
            setToId(fromId)
          }}
        >
          <ArrowDownUp size={16} aria-hidden /> {t('tr_swap')}
        </button>
      </div>
      <AccountSelect label={t('tr_to')} accounts={accounts} balances={balances} value={toId} disabledId={fromId} onChange={setToId} />

      <Field label={t('tr_fee')} hint={<Hint>{t('tr_feeHint')}</Hint>}>
        <input
          className={`${inputCls} tabular`}
          inputMode="decimal"
          placeholder="0.00"
          value={fee}
          onChange={(e) => setFee(e.target.value.replace(/[^\d.,]/g, ''))}
        />
      </Field>
      {feeValue > 0 && amountValue > 0 && fromId != null && (
        <p className="tabular rounded-xl bg-warn-soft p-3 text-label" role="status">
          {t('tr_totalOut', { amount: formatTHB(amountValue + feeValue, lang), account: byId.get(fromId)?.name ?? '' })}
        </p>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Field label={t('form_date')}>
          <input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value || todayISO())} />
        </Field>
        <Field label={t('form_note')}>
          <input className={inputCls} placeholder={t('form_notePh')} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>

      {imageUrl && (
        <div className="relative w-fit pt-2 pr-2">
          <a href={imageUrl} target="_blank" rel="noreferrer" aria-label={t('form_openPhoto')}>
            <img src={imageUrl} alt={t('form_receipt')} className="max-h-40 rounded-xl border border-line" />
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
      )}

      <p className="text-caption text-muted">{t('acc_total_hint')}</p>
      {error && (
        <p className="text-label font-medium text-bad" role="alert">
          {error}
        </p>
      )}

      <div className="flex gap-3 pt-2">
        {onDelete && (
          <button type="button" className={`${btnSecondary} text-bad`} onClick={onDelete} aria-label={t('form_delete')}>
            <Trash2 size={18} aria-hidden />
          </button>
        )}
        <button type="submit" className={`${btnPrimary} flex-1`}>
          {isTopUp ? t('topup') : t('transfer_short')}
        </button>
      </div>
    </form>
  )
}
