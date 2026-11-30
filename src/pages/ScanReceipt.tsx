import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, Camera, Download, ImageUp, Loader2, Share2, ShieldCheck, Sparkles } from 'lucide-react'
import BatchScan from '../components/BatchScan'
import { useToast } from '../components/Toast'
import { useAiEnabled } from '../lib/aiKey'
import { Page, ProgressBar, btnPrimary, btnSecondary, linkCls } from '../components/ui'
import { db } from '../db/db'
import { useI18n } from '../i18n/I18nProvider'
import { analyzeImage } from '../ocr/analyze'
import { draftToScanState, feeOnlyDraft, findDuplicate, loadClassifyContext, savedRefPath, type Duplicate } from '../lib/slipStore'
import { formatTHB } from '../lib/format'
import { takeSharedFiles } from '../lib/shareTarget'
import { useObjectUrl } from '../lib/useObjectUrl'
import type { ScanPrefill } from './AddTransaction'

type Phase = 'idle' | 'loading' | 'recognizing' | 'error' | 'duplicate' | 'own'

export default function ScanReceipt() {
  const { t, lang } = useI18n()
  const navigate = useNavigate()
  const cameraRef = useRef<HTMLInputElement>(null)
  const pickRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<Blob>()
  const [batch, setBatch] = useState<File[]>()
  const [phase, setPhase] = useState<Phase>('idle')
  const [progress, setProgress] = useState(0)
  const [duplicate, setDuplicate] = useState<Duplicate & { ref?: string; state: ScanPrefill }>()
  const [sharedMsg, setSharedMsg] = useState<string>()
  const [own, setOwn] = useState<{ amount?: number; fee?: ScanPrefill; asExpense: ScanPrefill; asSaving: ScanPrefill }>()
  const [params, setParams] = useSearchParams()

  // Photos shared to the app (Android share sheet) arrive via the service worker.
  useEffect(() => {
    if (!params.has('shared')) return
    setParams({}, { replace: true })
    void takeSharedFiles().then((files) => {
      if (!files.length) return setSharedMsg(t('scan_noImages'))
      setSharedMsg(t('scan_shared', { n: files.length }))
      if (files.length > 1) setBatch(files)
      else void run(files[0])
    })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const preview = useObjectUrl(file)
  const busy = phase === 'loading' || phase === 'recognizing'
  const ocrReady = useLiveQuery(async () => !!(await db.settings.get('ocrReady'))?.value, [])
  const isAndroid = /android/i.test(navigator.userAgent)
  const ai = useAiEnabled()
  const toast = useToast()

  const openForm = (state: ScanPrefill) => navigate(`/add?type=${state.mode}`, { state, replace: true })

  async function run(image: Blob) {
    setFile(image)
    setPhase('loading')
    setProgress(0)
    try {
      const ctx = await loadClassifyContext()
      if (ai) setPhase('recognizing')
      const { draft, stored, aiError } = await analyzeImage(image, ctx, (status, p) => {
        setPhase(status)
        setProgress(p)
      })
      if (aiError) toast(t(`ai_err_${aiError}`))
      const hasOwner = ctx.ownerNames.length > 0
      // Without accounts, money moved between my own accounts is not recorded.
      if (!ctx.accountsEnabled && draft.mode === 'transfer') {
        const fee = feeOnlyDraft(draft, ctx.categories.find((c) => c.key === 'fee')?.id, t('own_feeMerchant'))
        const savingCat = ctx.categories.find((c) => c.type === 'saving')?.id
        setOwn({
          amount: draft.amount,
          fee: fee ? draftToScanState(fee, stored, hasOwner) : undefined,
          asExpense: draftToScanState({ ...draft, mode: 'expense', fee: undefined }, stored, hasOwner),
          asSaving: draftToScanState({ ...draft, mode: 'saving', fee: undefined, categoryId: savingCat }, stored, hasOwner),
        })
        setPhase('own')
        return
      }
      const state = draftToScanState(draft, stored, hasOwner)
      const dup = await findDuplicate(draft)
      if (dup) {
        setDuplicate({ ...dup, ref: draft.slipRef, state })
        setPhase('duplicate')
        return
      }
      openForm(state)
    } catch (err) {
      console.error(err)
      setPhase('error')
    }
  }

  const onFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])]
    e.target.value = ''
    if (files.length > 1) setBatch(files)
    else if (files[0]) void run(files[0])
  }

  if (batch) return <BatchScan files={batch} onCancel={() => setBatch(undefined)} />

  return (
    <Page title={t('scan_title')} back="/">
      {sharedMsg && (
        <p className="mb-3 rounded-xl bg-brand-soft p-3 text-label" role="status">
          {sharedMsg}
        </p>
      )}

      {preview ? (
        <div className="mb-4 overflow-hidden rounded-2xl border border-line bg-surface">
          <img src={preview} alt={t('form_receipt')} className="mx-auto max-h-[50vh] object-contain" />
        </div>
      ) : (
        <>
          <p className="mb-4 text-body text-ink-2">{t('scan_hintShort')}</p>
          <div className="mb-3 grid grid-cols-2 gap-3">
            <button type="button" className={`${btnPrimary} min-h-28 flex-col`} onClick={() => cameraRef.current?.click()}>
              <Camera size={28} aria-hidden />
              {t('scan_camera')}
            </button>
            <button type="button" className={`${btnSecondary} min-h-28 flex-col`} onClick={() => pickRef.current?.click()}>
              <ImageUp size={28} aria-hidden />
              {t('scan_pickMany')}
            </button>
          </div>
        </>
      )}

      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={onFiles} />
      <input ref={pickRef} type="file" accept="image/*" multiple hidden onChange={onFiles} />

      {busy && (
        <div className="mb-4 space-y-2" role="status" aria-live="polite">
          <p className="flex items-center gap-2 text-label font-medium">
            <Loader2 size={16} className="animate-spin" aria-hidden />
            {phase === 'loading' ? t('scan_loading') : ai && progress === 0 ? t('ai_reading') : t('scan_reading')}
          </p>
          {!(ai && progress === 0) && <ProgressBar value={phase === 'loading' ? progress * 0.3 : 0.3 + progress * 0.7} />}
        </div>
      )}

      {phase === 'own' && own && (
        <div className="mb-4 space-y-3" role="status">
          <div className="rounded-xl border border-line bg-surface p-4">
            <p className="text-body font-semibold">{t('own_title')}</p>
            <p className="mt-1 text-label text-ink-2">
              {t('own_body', { amount: own.amount != null ? formatTHB(own.amount, lang) : '-' })}
            </p>
          </div>
          {own.fee && (
            <button type="button" className={`${btnPrimary} w-full`} onClick={() => openForm(own.fee!)}>
              {t('own_saveFee', { amount: formatTHB(own.fee.prefill.amount ?? 0, lang) })}
            </button>
          )}
          {/* Moving my money into an investment or emergency account is saving. */}
          <button type="button" className={`${btnSecondary} w-full`} onClick={() => openForm(own.asSaving)}>
            {t('own_asSaving')}
          </button>
          <div className="flex gap-3">
            <button
              type="button"
              className={`${btnSecondary} flex-1`}
              onClick={() => {
                setFile(undefined)
                setOwn(undefined)
                setPhase('idle')
              }}
            >
              {t('scan_retake')}
            </button>
            <button type="button" className={`${btnSecondary} flex-1`} onClick={() => openForm(own.asExpense)}>
              {t('own_notOwn')}
            </button>
          </div>
        </div>
      )}

      {phase === 'duplicate' && duplicate && (
        <div className="mb-4 space-y-3">
          <p className="flex gap-2 rounded-xl bg-warn-soft p-3 text-label" role="alert">
            <AlertTriangle size={18} className="shrink-0" aria-hidden />
            {duplicate.level === 'similar'
              ? t('scan_similar')
              : duplicate.ref
                ? t('scan_duplicate', { ref: duplicate.ref })
                : t('batch_dup')}
          </p>
          <div className="flex gap-3">
            <Link to={savedRefPath(duplicate.existing)} replace className={`${btnPrimary} flex-1`}>
              {t('scan_viewExisting')}
            </Link>
            <button type="button" className={`${btnSecondary} flex-1`} onClick={() => openForm(duplicate.state)}>
              {t('scan_saveAnyway')}
            </button>
          </div>
        </div>
      )}

      {phase === 'error' && (
        <div className="mb-4 space-y-3">
          <p className="rounded-xl bg-warn-soft p-3 text-label" role="alert">
            {t('scan_failed')}
          </p>
          <div className="flex gap-3">
            <button type="button" className={`${btnSecondary} flex-1`} onClick={() => file && run(file)}>
              {t('scan_read')}
            </button>
            <button
              type="button"
              className={`${btnSecondary} flex-1`}
              onClick={() => {
                setFile(undefined)
                setPhase('idle')
              }}
            >
              {t('scan_retake')}
            </button>
          </div>
        </div>
      )}

      {phase === 'idle' && (
        <ul className="mb-4 space-y-2 text-caption text-muted">
          {ai ? (
            <li className="flex gap-2">
              <Sparkles size={16} className="shrink-0" aria-hidden />
              <span>
                {t('ai_scanNote')}{' '}
                <Link to="/settings#ai" className="font-medium text-brand underline underline-offset-4">
                  {t('ai_settingsLink')}
                </Link>
              </span>
            </li>
          ) : (
            <li className="flex gap-2">
              <ShieldCheck size={16} className="shrink-0" aria-hidden /> {t('scan_private')}
            </li>
          )}
          {ocrReady === false && !ai && (
            <li className="flex gap-2">
              <Download size={16} className="shrink-0" aria-hidden /> {t('scan_firstTimeShort')}
            </li>
          )}
          {isAndroid && (
            <li className="flex gap-2">
              <Share2 size={16} className="shrink-0" aria-hidden /> {t('scan_shareTip')}
            </li>
          )}
        </ul>
      )}

      <Link to="/add" className={`${linkCls} w-full justify-center`}>
        {t('scan_manual')}
      </Link>
    </Page>
  )
}
