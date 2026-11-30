import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Info, ScanLine } from 'lucide-react'
import { useToast } from '../components/Toast'
import TransactionForm, { type LowConfidence } from '../components/TransactionForm'
import TransferForm from '../components/TransferForm'
import { Page, Segmented, linkCls } from '../components/ui'
import { db, type Transaction, type Transfer } from '../db/db'
import { useI18n } from '../i18n/I18nProvider'
import type { DraftMode } from '../lib/slips'
import { useAccountsEnabled } from '../lib/features'
import { deleteTransferUndoable } from '../lib/undo'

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
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const state = useLocation().state as ScanPrefill | null
  const accountsOn = useAccountsEnabled()
  const p = params.get('type')
  const requested: DraftMode =
    p === 'income' || p === 'transfer' || p === 'expense' || p === 'saving' ? p : state?.mode ?? 'expense'
  // Transfers exist only when accounts are turned on.
  const mode: DraftMode = requested === 'transfer' && !accountsOn ? 'expense' : requested
  const setMode = (m: DraftMode) => setParams({ type: m }, { replace: true, state })

  return (
    <Page
      title={t('form_addTitle')}
      action={
        <Link
          to="/scan"
          className="flex min-h-11 items-center gap-1.5 rounded-full bg-brand-soft px-4 text-label font-medium text-brand"
        >
          <ScanLine size={18} aria-hidden /> {t('form_scan')}
        </Link>
      }
    >
      {state?.slip && (
        <div className="mb-4 flex gap-2 rounded-xl bg-warn-soft p-3 text-label" role="note">
          <Info size={18} className="mt-0.5 shrink-0" aria-hidden />
          <div>
            <p className="font-semibold">{t('slip_read')}</p>
            {!state.slip.sureMode && <p>{t('slip_check')}</p>}
            {!state.slip.hasOwner && (
              <Link to="/settings#owner" className={linkCls}>
                {t('slip_tip')}
              </Link>
            )}
          </div>
        </div>
      )}
      <div className="mb-5">
        <Segmented<DraftMode>
          value={mode}
          onChange={setMode}
          label={t('form_type')}
          options={[
            { value: 'expense', label: t('expense') },
            { value: 'income', label: t('income') },
            { value: 'saving', label: t('savingType') },
            ...(accountsOn ? [{ value: 'transfer' as const, label: t('transfer_tab') }] : []),
          ]}
        />
      </div>
      {mode === 'transfer' ? (
        <TransferForm
          key={state ? 'scan' : 'manual'}
          initial={state?.transfer}
          onSaved={(id) => {
            toast(t('toast_saved'), { undo: () => deleteTransferUndoable(id) })
            navigate('/accounts', { replace: true })
          }}
        />
      ) : (
        <TransactionForm
          key={state ? 'scan' : 'manual'}
          type={mode}
          initial={state?.prefill ?? { type: mode }}
          lowConfidence={state?.lowConfidence}
          onSaved={(id) => {
            toast(t('toast_saved'), { undo: () => db.transactions.delete(id) })
            navigate('/transactions', { replace: true })
          }}
        />
      )}
    </Page>
  )
}
