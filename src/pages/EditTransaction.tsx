import { useLiveQuery } from 'dexie-react-hooks'
import { Navigate, useParams } from 'react-router-dom'
import { useToast } from '../components/Toast'
import TransactionForm from '../components/TransactionForm'
import { ArrowLeftRight } from 'lucide-react'
import { Page, btnSecondary, useGoBack } from '../components/ui'
import { db } from '../db/db'
import { useI18n } from '../i18n/I18nProvider'
import { deleteTransactionUndoable } from '../lib/undo'

export default function EditTransaction() {
  const { t } = useI18n()
  const toast = useToast()
  const goBack = useGoBack('/transactions')
  const id = Number(useParams().id)
  // null = not found, undefined = still loading
  const tx = useLiveQuery(async () => (await db.transactions.get(id)) ?? null, [id])

  return (
    <Page title={t('form_editTitle')} back="/transactions">
      {tx === null && <p className="text-body text-muted">{t('form_notFound')}</p>}
      {/* A transfer fee is edited through its transfer. */}
      {tx?.transferId != null && <Navigate to={`/transfer/${tx.transferId}`} replace />}
      {tx && tx.transferId == null && (
        <TransactionForm
          key={tx.id}
          initial={tx}
          onSaved={() => {
            const before = tx
            toast(t('toast_updated'), { undo: () => db.transactions.put(before) })
            goBack()
          }}
          onDelete={async () => {
            const restore = await deleteTransactionUndoable(id)
            toast(t('toast_deleted'), { undo: restore })
            goBack()
          }}
        />
      )}
      {/* A slip saved as income or expense that was really my own money moving to another bank. */}
      {tx && tx.transferId == null && tx.type !== 'saving' && (tx.slipRef || tx.paymentMethod === 'transfer') && (
        <div className="mt-6 border-t border-line pt-4">
          <p className="mb-2 text-label text-ink-2">{t('own_fixHint')}</p>
          <button
            type="button"
            className={`${btnSecondary} w-full`}
            onClick={async () => {
              const restore = await deleteTransactionUndoable(id)
              toast(t('own_fixed'), { undo: restore })
              goBack()
            }}
          >
            <ArrowLeftRight size={18} aria-hidden /> {t('own_fix')}
          </button>
        </div>
      )}
    </Page>
  )
}
