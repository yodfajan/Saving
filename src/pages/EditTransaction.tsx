import { useLiveQuery } from 'dexie-react-hooks'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import TransactionForm from '../components/TransactionForm'
import { Page } from '../components/ui'
import { db } from '../db/db'
import { useI18n } from '../i18n/I18nProvider'

export default function EditTransaction() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const id = Number(useParams().id)
  // null = not found, undefined = still loading
  const tx = useLiveQuery(async () => (await db.transactions.get(id)) ?? null, [id])

  return (
    <Page title={t('form_editTitle')}>
      {tx === null && <p className="text-muted">{t('form_notFound')}</p>}
      {/* A transfer fee is edited through its transfer. */}
      {tx?.transferId != null && <Navigate to={`/transfer/${tx.transferId}`} replace />}
      {tx && tx.transferId == null && (
        <TransactionForm
          key={tx.id}
          initial={tx}
          onSaved={() => navigate(-1)}
          onDelete={async () => {
            if (!confirm(t('form_confirmDelete'))) return
            await db.transactions.delete(id)
            navigate(-1)
          }}
        />
      )}
    </Page>
  )
}
