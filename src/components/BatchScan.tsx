import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react'
import { db, type TxType } from '../db/db'
import { KIND_ICON } from '../db/seed'
import { useI18n } from '../i18n/I18nProvider'
import { analyzeImage } from '../ocr/analyze'
import { categoryName, round2, todayISO } from '../lib/format'
import { findBySlipRef, loadClassifyContext, saveDraft, type SavedRef } from '../lib/slipStore'
import type { Draft, DraftMode } from '../lib/slips'
import { useAccounts } from '../lib/useAccounts'
import { Page, ProgressBar, Segmented, btnPrimary, btnSecondary, inputCls } from './ui'

interface Item {
  file: File
  url: string
  status: 'waiting' | 'reading' | 'done' | 'error'
  draft?: Draft
  stored?: Blob
  dup?: SavedRef
  include: boolean
}

const small = `${inputCls} py-2 text-sm`

function isValid(d?: Draft) {
  if (!d || !(Number(d.amount) > 0) || !d.date) return false
  return d.mode === 'transfer' ? d.fromAccountId != null && d.toAccountId != null && d.fromAccountId !== d.toAccountId : d.categoryId != null
}

export default function BatchScan({ files, onCancel }: { files: File[]; onCancel: () => void }) {
  const { t, lang } = useI18n()
  const navigate = useNavigate()
  const { accounts } = useAccounts()
  const categories = useLiveQuery(() => db.categories.toArray(), []) ?? []
  const [items, setItems] = useState<Item[]>(() =>
    files.map((file) => ({ file, url: URL.createObjectURL(file), status: 'waiting', include: false })),
  )
  const [saving, setSaving] = useState(false)
  const started = useRef(false)

  useEffect(() => () => items.forEach((i) => URL.revokeObjectURL(i.url)), []) // eslint-disable-line react-hooks/exhaustive-deps

  // Read the slips one by one on the device.
  useEffect(() => {
    if (started.current) return
    started.current = true
    void (async () => {
      const ctx = await loadClassifyContext()
      for (let i = 0; i < files.length; i++) {
        setItems((all) => all.map((it, k) => (k === i ? { ...it, status: 'reading' } : it)))
        try {
          const { draft, stored } = await analyzeImage(files[i], ctx)
          const dup = await findBySlipRef(draft.slipRef)
          const d = { ...draft, date: draft.date ?? todayISO() }
          setItems((all) => all.map((it, k) => (k === i ? { ...it, status: 'done', draft: d, stored, dup, include: !dup && isValid(d) } : it)))
        } catch (err) {
          console.error(err)
          setItems((all) => all.map((it, k) => (k === i ? { ...it, status: 'error' } : it)))
        }
      }
    })()
  }, [files])

  const done = items.filter((i) => i.status === 'done' || i.status === 'error').length
  const toSave = items.filter((i) => i.include && isValid(i.draft))
  const otherCat = useMemo(
    () => (type: TxType) => {
      const list = categories.filter((c) => c.type === type && c.key !== 'fee')
      return (list.find((c) => c.nameEn === 'Other') ?? list[0])?.id
    },
    [categories],
  )

  function patch(i: number, p: Partial<Draft>) {
    setItems((all) =>
      all.map((it, k) => {
        if (k !== i || !it.draft) return it
        const draft = { ...it.draft, ...p }
        return { ...it, draft, include: it.include || (!it.dup && isValid(draft)) }
      }),
    )
  }

  function setMode(i: number, mode: DraftMode) {
    const d = items[i].draft!
    if (mode === 'transfer') {
      patch(i, { mode, fromAccountId: d.fromAccountId ?? d.accountId, toAccountId: d.toAccountId })
    } else {
      patch(i, {
        mode,
        categoryId: otherCat(mode),
        accountId: d.accountId ?? (mode === 'expense' ? d.fromAccountId : d.toAccountId),
      })
    }
  }

  async function saveAll() {
    if (!toSave.length) return
    setSaving(true)
    for (const it of toSave) {
      await saveDraft({ ...it.draft!, amount: round2(Number(it.draft!.amount)) }, it.stored)
    }
    navigate('/transactions', { replace: true })
  }

  const accountOptions = accounts.map((a) => (
    <option key={a.id} value={a.id}>
      {KIND_ICON[a.kind]} {a.name}
    </option>
  ))
  const accSelect = (value: number | undefined, onChange: (id: number) => void, label: string) => (
    <select className={small} value={value ?? ''} onChange={(e) => onChange(Number(e.target.value))} aria-label={label}>
      <option value="" disabled>
        {label}
      </option>
      {accountOptions}
    </select>
  )

  return (
    <Page title={t('batch_title')}>
      {done < items.length && (
        <div className="mb-3 space-y-2" role="status" aria-live="polite">
          <p className="flex items-center gap-2 text-sm font-medium">
            <Loader2 size={16} className="animate-spin" aria-hidden />
            {t('batch_reading', { done: done + 1, total: items.length })}
          </p>
          <ProgressBar value={done / items.length} />
        </div>
      )}

      <div className="space-y-3 pb-28">
        {items.map((it, i) => {
          const d = it.draft
          return (
            <section key={it.url} className="rounded-2xl border border-line bg-surface p-3">
              <div className="flex gap-3">
                <a href={it.url} target="_blank" rel="noreferrer" className="shrink-0">
                  <img src={it.url} alt="" className="h-20 w-14 rounded-lg border border-line object-cover" />
                </a>
                <div className="min-w-0 flex-1 space-y-1 text-sm">
                  {it.status === 'waiting' && <p className="text-muted">...</p>}
                  {it.status === 'reading' && (
                    <p className="flex items-center gap-1 text-ink-2">
                      <Loader2 size={14} className="animate-spin" aria-hidden /> {t('scan_reading')}
                    </p>
                  )}
                  {it.status === 'error' && <p className="font-medium text-bad">{t('batch_failed')}</p>}
                  {d && (
                    <>
                      <p className="truncate font-medium">{d.merchant || (d.isSlip ? t('slip_read') : t('form_receipt'))}</p>
                      <div className="flex flex-wrap gap-1 text-xs">
                        {it.dup && (
                          <span className="rounded-full bg-warn-soft px-2 py-0.5">
                            <AlertTriangle size={11} className="mr-1 inline" aria-hidden />
                            {t('batch_dup')}
                          </span>
                        )}
                        {d.isSlip && !d.sure.mode && <span className="rounded-full bg-warn-soft px-2 py-0.5">{t('batch_check')}</span>}
                      </div>
                    </>
                  )}
                </div>
                {d && (
                  <label className="flex shrink-0 flex-col items-center gap-1 text-xs text-ink-2">
                    <input
                      type="checkbox"
                      className="h-5 w-5 accent-[var(--brand)]"
                      checked={it.include}
                      onChange={(e) => setItems((all) => all.map((x, k) => (k === i ? { ...x, include: e.target.checked } : x)))}
                    />
                    {t('batch_include')}
                  </label>
                )}
              </div>

              {d && (
                <div className="mt-3 space-y-2">
                  <Segmented<DraftMode>
                    value={d.mode}
                    onChange={(m) => setMode(i, m)}
                    options={[
                      { value: 'expense', label: t('expense') },
                      { value: 'income', label: t('income') },
                      { value: 'transfer', label: t('transfer_tab') },
                    ]}
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      className={`${small} tabular font-semibold`}
                      inputMode="decimal"
                      placeholder="0.00"
                      aria-label={t('form_amount')}
                      value={d.amount ?? ''}
                      onChange={(e) => patch(i, { amount: e.target.value === '' ? undefined : (e.target.value.replace(/[^\d.]/g, '') as unknown as number) })}
                    />
                    <input type="date" className={small} aria-label={t('form_date')} value={d.date ?? ''} onChange={(e) => patch(i, { date: e.target.value })} />
                  </div>
                  {d.mode === 'transfer' ? (
                    <div className="grid grid-cols-2 gap-2">
                      {accSelect(d.fromAccountId, (id) => patch(i, { fromAccountId: id }), t('tr_from'))}
                      {accSelect(d.toAccountId, (id) => patch(i, { toAccountId: id }), t('tr_to'))}
                      <input
                        className={`${small} tabular col-span-2`}
                        inputMode="decimal"
                        placeholder={t('tr_fee')}
                        aria-label={t('tr_fee')}
                        value={d.fee ?? ''}
                        onChange={(e) => patch(i, { fee: Number(e.target.value.replace(/[^\d.]/g, '')) || undefined })}
                      />
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      {accSelect(d.accountId, (id) => patch(i, { accountId: id }), t('acc_account'))}
                      <select
                        className={small}
                        value={d.categoryId ?? ''}
                        onChange={(e) => patch(i, { categoryId: Number(e.target.value) })}
                        aria-label={t('form_category')}
                      >
                        {categories
                          .filter((c) => c.type === d.mode)
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.icon} {categoryName(c, lang)}
                            </option>
                          ))}
                      </select>
                      <input
                        className={`${small} col-span-2`}
                        placeholder={t('form_merchant')}
                        aria-label={t('form_merchant')}
                        value={d.merchant ?? ''}
                        onChange={(e) => patch(i, { merchant: e.target.value })}
                      />
                    </div>
                  )}
                </div>
              )}
            </section>
          )
        })}
      </div>

      <div
        className="fixed inset-x-0 bottom-16 z-10 mx-auto flex max-w-lg gap-3 border-t border-line bg-page/95 px-4 py-3 backdrop-blur"
        style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
      >
        <button type="button" className={`${btnSecondary} flex-1`} onClick={onCancel} disabled={saving}>
          {t('goal_cancel')}
        </button>
        <button type="button" className={`${btnPrimary} flex-[2]`} onClick={saveAll} disabled={saving || !toSave.length}>
          {toSave.length ? (
            <>
              <CheckCircle2 size={18} aria-hidden /> {t('batch_save', { n: toSave.length })}
            </>
          ) : (
            t('batch_none')
          )}
        </button>
      </div>
    </Page>
  )
}
