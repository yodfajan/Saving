import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react'
import { db, type TxType } from '../db/db'
import { useI18n } from '../i18n/I18nProvider'
import { analyzeImage } from '../ocr/analyze'
import { categoryName, round2, todayISO } from '../lib/format'
import { feeOnlyDraft, findDuplicate, loadClassifyContext, saveDraft } from '../lib/slipStore'
import { useAccountsEnabled } from '../lib/features'
import type { Draft, DraftMode } from '../lib/slips'
import { useAccounts } from '../lib/useAccounts'
import { useToast } from './Toast'
import { InlineConfirm, Page, ProgressBar, Segmented, btnPrimary, inputCls } from './ui'

interface Item {
  file: File
  url: string
  status: 'waiting' | 'reading' | 'done' | 'error'
  draft?: Draft
  stored?: Blob
  /** exact: already saved; similar: same amount and date saved; batch: same photo/slip earlier in this batch */
  dup?: 'exact' | 'similar' | 'batch'
  /** Own-money transfer (accounts off): 'skip' = not counted, 'fee' = only its fee kept as an expense */
  own?: 'skip' | 'fee'
  include: boolean
}

const small = `${inputCls} text-label`

/** Small preview so 30 phone photos don't sit decoded in memory at full size. */
async function makeThumb(file: File): Promise<string> {
  try {
    const bmp = await createImageBitmap(file)
    const scale = 160 / Math.max(bmp.width, bmp.height)
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bmp.width * scale)
    canvas.height = Math.round(bmp.height * scale)
    canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
    bmp.close()
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.7))
    return blob ? URL.createObjectURL(blob) : ''
  } catch {
    return ''
  }
}

function isValid(d?: Draft) {
  if (!d || !(Number(d.amount) > 0) || !d.date) return false
  return d.mode === 'transfer' ? d.fromAccountId != null && d.toAccountId != null && d.fromAccountId !== d.toAccountId : d.categoryId != null
}

export default function BatchScan({ files, onCancel }: { files: File[]; onCancel: () => void }) {
  const { t, lang } = useI18n()
  const navigate = useNavigate()
  const { accounts } = useAccounts()
  const accountsOn = useAccountsEnabled()
  const categories = useLiveQuery(() => db.categories.toArray(), []) ?? []
  const toast = useToast()
  const [items, setItems] = useState<Item[]>(() => files.map((file) => ({ file, url: '', status: 'waiting', include: false })))
  const [saving, setSaving] = useState(false)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const started = useRef(false)
  const urls = useRef<string[]>([])

  useEffect(() => () => urls.current.forEach((u) => u && URL.revokeObjectURL(u)), [])

  // Read the slips one by one on the device.
  useEffect(() => {
    if (started.current) return
    started.current = true
    void (async () => {
      for (let i = 0; i < files.length; i++) {
        const url = await makeThumb(files[i])
        urls.current.push(url)
        setItems((all) => all.map((it, k) => (k === i ? { ...it, url } : it)))
      }
    })()
    void (async () => {
      const ctx = await loadClassifyContext()
      const seen = new Set<string>()
      let aiWarned = false
      for (let i = 0; i < files.length; i++) {
        setItems((all) => all.map((it, k) => (k === i ? { ...it, status: 'reading' } : it)))
        try {
          const { draft, stored, aiError } = await analyzeImage(files[i], ctx)
          if (aiError && !aiWarned) {
            aiWarned = true
            toast(t(`ai_err_${aiError}`))
          }
          const keys = [draft.imageHash && `h:${draft.imageHash}`, draft.slipRef && `r:${draft.slipRef}`].filter(Boolean) as string[]
          const inBatch = keys.some((k) => seen.has(k))
          keys.forEach((k) => seen.add(k))
          const dup: Item['dup'] = inBatch ? 'batch' : (await findDuplicate(draft))?.level
          let d: Draft = { ...draft, date: draft.date ?? todayISO() }
          let own: Item['own']
          // Without accounts, a transfer between my own money is not recorded; only its fee can be.
          if (!ctx.accountsEnabled && d.mode === 'transfer') {
            const fee = feeOnlyDraft(d, ctx.categories.find((c) => c.key === 'fee')?.id, t('own_feeMerchant'))
            own = fee ? 'fee' : 'skip'
            if (fee) d = fee
            else d = { ...d, mode: 'expense', categoryId: undefined }
          }
          const include = !dup && own !== 'skip' && isValid(d)
          setItems((all) => all.map((it, k) => (k === i ? { ...it, status: 'done', draft: d, stored, dup, own, include } : it)))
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
      // An own-money slip the user now records (e.g. as saving) is no longer "not recorded".
      if (items[i].own === 'skip') setItems((all) => all.map((it, k) => (k === i ? { ...it, own: undefined } : it)))
    }
  }

  async function saveAll() {
    if (!toSave.length) return
    setSaving(true)
    for (const it of toSave) {
      await saveDraft({ ...it.draft!, amount: round2(Number(it.draft!.amount)) }, it.stored)
    }
    toast(t('batch_saved', { n: toSave.length }))
    navigate('/transactions', { replace: true })
  }

  const readCount = items.filter((i) => i.status === 'done').length
  function cancel() {
    if (readCount) setConfirmCancel(true)
    else onCancel()
  }

  const accountOptions = accounts.map((a) => (
    <option key={a.id} value={a.id}>
      {a.name}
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
    <Page
      title={t('batch_title')}
      action={
        <button type="button" className="min-h-11 rounded-lg px-3 text-label font-medium text-ink-2" onClick={cancel} disabled={saving}>
          {t('goal_cancel')}
        </button>
      }
    >
      {confirmCancel && (
        <div className="mb-3">
          <InlineConfirm
            message={t('batch_discard', { n: readCount })}
            confirmLabel={t('confirm_discard')}
            onCancel={() => setConfirmCancel(false)}
            onConfirm={onCancel}
          />
        </div>
      )}

      {done < items.length && (
        <div className="mb-3 space-y-2" role="status" aria-live="polite">
          <p className="flex items-center gap-2 text-label font-medium">
            <Loader2 size={16} className="animate-spin" aria-hidden />
            {t('batch_reading', { done: done + 1, total: items.length })}
          </p>
          <ProgressBar value={done / items.length} />
        </div>
      )}

      {items.some((i) => i.dup) && (
        <p className="mb-3 flex items-center gap-2 rounded-xl bg-warn-soft p-3 text-label" role="status">
          <AlertTriangle size={16} className="shrink-0" aria-hidden />
          {t('batch_skipped', { n: items.filter((i) => i.dup).length })}
        </p>
      )}

      <div className="space-y-3 pb-28">
        {items.map((it, i) => {
          const d = it.draft
          return (
            <section key={i} className="rounded-2xl border border-line bg-surface p-3" aria-label={t('batch_item', { n: i + 1 })}>
              <div className="flex gap-3">
                <button
                  type="button"
                  className="shrink-0"
                  aria-label={t('batch_openPhoto', { n: i + 1 })}
                  onClick={() => {
                    const u = URL.createObjectURL(it.file)
                    window.open(u, '_blank')
                    setTimeout(() => URL.revokeObjectURL(u), 60_000)
                  }}
                >
                  {it.url ? (
                    <img src={it.url} alt="" className="h-20 w-14 rounded-lg border border-line object-cover" />
                  ) : (
                    <span className="block h-20 w-14 rounded-lg bg-surface-2" />
                  )}
                </button>
                <div className="min-w-0 flex-1 space-y-1 text-label">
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
                      <div className="flex flex-wrap gap-1 text-caption">
                        {it.dup && (
                          <span className="rounded-full bg-warn-soft px-2 py-0.5">
                            <AlertTriangle size={12} className="mr-1 inline" aria-hidden />
                            {it.dup === 'exact' ? t('batch_dup') : it.dup === 'similar' ? t('batch_similar') : t('batch_sameBatch')}
                          </span>
                        )}
                        {it.own === 'skip' && <span className="rounded-full bg-surface-2 px-2 py-0.5">{t('own_badge')}</span>}
                        {it.own === 'fee' && <span className="rounded-full bg-surface-2 px-2 py-0.5">{t('own_feeBadge')}</span>}
                        {d.isSlip && !it.own && !d.sure.mode && <span className="rounded-full bg-warn-soft px-2 py-0.5">{t('batch_check')}</span>}
                      </div>
                    </>
                  )}
                </div>
                {d && (
                  <label className="flex min-h-11 min-w-11 shrink-0 flex-col items-center justify-center gap-1 text-caption text-ink-2">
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
                    label={t('form_type')}
                    options={[
                      { value: 'expense', label: t('expense') },
                      { value: 'income', label: t('income') },
                      { value: 'saving', label: t('savingType') },
                      ...(accountsOn ? [{ value: 'transfer' as const, label: t('transfer_tab') }] : []),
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
                      {accountsOn && accSelect(d.accountId, (id) => patch(i, { accountId: id }), t('acc_account'))}
                      <select
                        className={accountsOn ? small : `${small} col-span-2`}
                        value={d.categoryId ?? ''}
                        onChange={(e) => patch(i, { categoryId: Number(e.target.value) })}
                        aria-label={t('form_category')}
                      >
                        <option value="" disabled>
                          {t('form_category')}
                        </option>
                        {categories
                          .filter((c) => c.type === d.mode)
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              {categoryName(c, lang)}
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
        className="fixed inset-x-0 z-10 mx-auto max-w-lg border-t border-line bg-page px-4 py-3"
        style={{ bottom: 'calc(64px + env(safe-area-inset-bottom))' }}
      >
        <button type="button" className={`${btnPrimary} w-full`} onClick={saveAll} disabled={saving || !toSave.length}>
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
