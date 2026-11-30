import { useLiveQuery } from 'dexie-react-hooks'
import { useParams } from 'react-router-dom'
import { useToast } from '../components/Toast'
import TransferForm from '../components/TransferForm'
import { Page, useGoBack } from '../components/ui'
import { db } from '../db/db'
import { useI18n } from '../i18n/I18nProvider'
import { saveTransfer } from '../lib/transfers'
import { deleteTransferUndoable } from '../lib/undo'

export default function EditTransfer() {
  const { t } = useI18n()
  const toast = useToast()
  const goBack = useGoBack('/accounts')
  const id = Number(useParams().id)
  const tr = useLiveQuery(async () => (await db.transfers.get(id)) ?? null, [id])

  return (
    <Page title={t('tr_editTitle')} back="/accounts">
      {tr === null && <p className="text-body text-muted">{t('form_notFound')}</p>}
      {tr && (
        <TransferForm
          key={tr.id}
          initial={tr}
          onSaved={() => {
            const before = tr
            toast(t('toast_updated'), { undo: () => saveTransfer(before) })
            goBack()
          }}
          onDelete={async () => {
            const restore = await deleteTransferUndoable(id)
            toast(t('toast_deleted'), { undo: restore })
            goBack()
          }}
        />
      )}
    </Page>
  )
}
