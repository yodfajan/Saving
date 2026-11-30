import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate, useParams } from 'react-router-dom'
import TransferForm from '../components/TransferForm'
import { Page } from '../components/ui'
import { db } from '../db/db'
import { useI18n } from '../i18n/I18nProvider'
import { deleteTransfer } from '../lib/transfers'

export default function EditTransfer() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const id = Number(useParams().id)
  const tr = useLiveQuery(async () => (await db.transfers.get(id)) ?? null, [id])

  return (
    <Page title={t('tr_editTitle')}>
      {tr === null && <p className="text-muted">{t('form_notFound')}</p>}
      {tr && (
        <TransferForm
          key={tr.id}
          initial={tr}
          onSaved={() => navigate(-1)}
          onDelete={async () => {
            if (!confirm(t('tr_confirmDelete'))) return
            await deleteTransfer(id)
            navigate(-1)
          }}
        />
      )}
    </Page>
  )
}
