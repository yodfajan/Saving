import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertTriangle, Camera, ImageUp, Loader2 } from 'lucide-react'
import BatchScan from '../components/BatchScan'
import { Page, ProgressBar, btnPrimary, btnSecondary } from '../components/ui'
import { useI18n } from '../i18n/I18nProvider'
import { analyzeImage } from '../ocr/analyze'
import { draftToScanState, findBySlipRef, loadClassifyContext, savedRefPath, type SavedRef } from '../lib/slipStore'
import { useObjectUrl } from '../lib/useObjectUrl'
import type { ScanPrefill } from './AddTransaction'

type Phase = 'idle' | 'loading' | 'recognizing' | 'error' | 'duplicate'

export default function ScanReceipt() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const cameraRef = useRef<HTMLInputElement>(null)
  const pickRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<Blob>()
  const [batch, setBatch] = useState<File[]>()
  const [phase, setPhase] = useState<Phase>('idle')
  const [progress, setProgress] = useState(0)
  const [duplicate, setDuplicate] = useState<{ existing: SavedRef; ref: string; state: ScanPrefill }>()
  const preview = useObjectUrl(file)
  const busy = phase === 'loading' || phase === 'recognizing'

  const openForm = (state: ScanPrefill) => navigate(`/add?type=${state.mode}`, { state, replace: true })

  async function run(image: Blob) {
    setFile(image)
    setPhase('loading')
    setProgress(0)
    try {
      const ctx = await loadClassifyContext()
      const { draft, stored } = await analyzeImage(image, ctx, (status, p) => {
        setPhase(status)
        setProgress(p)
      })
      const state = draftToScanState(draft, stored, ctx.ownerNames.length > 0)
      const existing = await findBySlipRef(draft.slipRef)
      if (existing) {
        setDuplicate({ existing, ref: draft.slipRef!, state })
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
    <Page title={t('scan_title')}>
      <p className="mb-2 text-sm text-ink-2">{t('scan_hint')}</p>
      <p className="mb-4 text-sm text-ink-2">{t('scan_slipHint')}</p>

      {preview ? (
        <div className="mb-4 overflow-hidden rounded-2xl border border-line bg-surface">
          <img src={preview} alt={t('form_receipt')} className="mx-auto max-h-[50vh] object-contain" />
        </div>
      ) : (
        <div className="mb-4 grid grid-cols-2 gap-3">
          <button type="button" className={`${btnPrimary} flex-col py-6`} onClick={() => cameraRef.current?.click()}>
            <Camera size={28} aria-hidden />
            {t('scan_camera')}
          </button>
          <button type="button" className={`${btnSecondary} flex-col py-6`} onClick={() => pickRef.current?.click()}>
            <ImageUp size={28} aria-hidden />
            {t('scan_pick')}
          </button>
        </div>
      )}

      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={onFiles} />
      <input ref={pickRef} type="file" accept="image/*" multiple hidden onChange={onFiles} />

      {busy && (
        <div className="mb-4 space-y-2" role="status" aria-live="polite">
          <p className="flex items-center gap-2 text-sm font-medium">
            <Loader2 size={16} className="animate-spin" aria-hidden />
            {phase === 'loading' ? t('scan_loading') : t('scan_reading')}
          </p>
          <ProgressBar value={phase === 'loading' ? progress * 0.3 : 0.3 + progress * 0.7} />
        </div>
      )}

      {phase === 'duplicate' && duplicate && (
        <div className="mb-4 space-y-3">
          <p className="flex gap-2 rounded-xl bg-warn-soft p-3 text-sm" role="alert">
            <AlertTriangle size={18} className="shrink-0" aria-hidden />
            {t('scan_duplicate', { ref: duplicate.ref })}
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
          <p className="rounded-xl bg-warn-soft p-3 text-sm" role="alert">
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

      <p className="mb-4 rounded-xl bg-surface-2 p-3 text-xs text-ink-2">{t('scan_firstTime')}</p>

      <Link to="/add" className="block text-center text-sm text-brand underline-offset-2 hover:underline">
        {t('scan_manual')}
      </Link>
    </Page>
  )
}
