import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Info, ScanLine } from 'lucide-react'
import TransactionForm, { type LowConfidence } from '../components/TransactionForm'
import TransferForm from '../components/TransferForm'
import { Page, Segmented } from '../components/ui'
import type { Transaction, Transfer } from '../db/db'
import { useI18n } from '../i18n/I18nProvider'
import type { DraftMode } from '../lib/slips'

export interface ScanPrefill {
  mode: DraftMode
  prefill: Partial<Transaction>
  transfer: Partial<Transfer>
  lowConfidence: LowConfidence
  /** Present when the scan was a transfer slip */
  slip?: { sureMode: boolean; hasOwner: boolean }
}

export default function AddTransaction() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const state = useLocation().state as ScanPrefill | null
  const p = params.get('type')
  const mode: DraftMode = p === 'income' || p === 'transfer' || p === 'expense' ? p : state?.mode ?? 'expense'
  const setMode = (m: DraftMode) => setParams({ type: m }, { replace: true, state })

  return (
    <Page
      title={t('form_addTitle')}
      action={
        <Link to="/scan" className="flex items-center gap-1 rounded-full bg-brand-soft px-3 py-1.5 text-sm font-medium text-brand">
          <ScanLine size={16} aria-hidden /> {t('form_scan')}
        </Link>
      }
    >
      {state?.slip && (
        <div className="mb-3 flex gap-2 rounded-xl bg-warn-soft p-3 text-sm" role="note">
          <Info size={18} className="mt-0.5 shrink-0" aria-hidden />
          <div>
            <p className="font-semibold">{t('slip_read')}</p>
            {!state.slip.sureMode && <p>{t('slip_check')}</p>}
            {!state.slip.hasOwner && (
              <Link to="/settings" className="text-brand underline underline-offset-2">
                {t('slip_tip')}
              </Link>
            )}
          </div>
        </div>
      )}
      <div className="mb-4">
        <Segmented<DraftMode>
          value={mode}
          onChange={setMode}
          options={[
            { value: 'expense', label: t('expense') },
            { value: 'income', label: t('income') },
            { value: 'transfer', label: t('transfer_tab') },
          ]}
        />
      </div>
      {mode === 'transfer' ? (
        <TransferForm key={state ? 'scan' : 'manual'} initial={state?.transfer} onSaved={() => navigate('/accounts', { replace: true })} />
      ) : (
        <TransactionForm
          key={state ? 'scan' : 'manual'}
          type={mode}
          initial={state?.prefill ?? { type: mode }}
          lowConfidence={state?.lowConfidence}
          onSaved={() => navigate('/transactions', { replace: true })}
        />
      )}
    </Page>
  )
}
