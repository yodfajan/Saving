import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { DatabaseBackup, Share, SquarePlus, X } from 'lucide-react'
import { db, setSetting } from '../db/db'
import { useI18n } from '../i18n/I18nProvider'
import { backupDue, isIOS, isStandalone } from '../lib/backup'
import { exportJSON } from '../lib/exportImport'
import { formatDate, todayISO } from '../lib/format'
import { useToast } from './Toast'
import { IconButton, btnPrimary, linkCls } from './ui'

const DAY = 86_400_000

/**
 * Home-screen safety net, one message at a time:
 * 1) iPhone in Safari: add to home screen, or Safari may clear the data after 7 days unused.
 * 2) Backup reminder when none was made, it is old, or many records were added since.
 */
export default function SafetyBanners({ hideBackup = false }: { hideBackup?: boolean }) {
  const { t, lang } = useI18n()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const state = useLiveQuery(async () => {
    const [txCount, trCount, last, count, snooze, iosDismissed] = await Promise.all([
      db.transactions.count(),
      db.transfers.count(),
      db.settings.get('lastBackupAt'),
      db.settings.get('backupRecordCount'),
      db.settings.get('backupSnoozeUntil'),
      db.settings.get('iosTipDismissed'),
    ])
    return {
      records: txCount + trCount,
      lastAt: last?.value as number | undefined,
      recordsAtBackup: count?.value as number | undefined,
      snoozeUntil: snooze?.value as number | undefined,
      iosDismissed: !!iosDismissed?.value,
    }
  }, [])
  if (!state) return null

  if (isIOS() && !isStandalone() && !state.iosDismissed) {
    return (
      <section className="mb-6 rounded-2xl border border-warn-line bg-warn-soft p-4" aria-labelledby="ios-tip">
        <div className="flex items-start gap-2">
          <SquarePlus size={20} className="mt-0.5 shrink-0" aria-hidden />
          <div className="min-w-0 flex-1">
            <h2 id="ios-tip" className="text-body font-semibold">
              {t('safe_iosTitle')}
            </h2>
            <p className="mt-1 text-label text-ink-2">{t('safe_iosWhy')}</p>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-label">
              <li>
                {t('safe_iosStep1')} <Share size={15} className="inline align-text-bottom" aria-label={t('safe_iosShareIcon')} />
              </li>
              <li>{t('safe_iosStep2')}</li>
            </ol>
          </div>
          <IconButton label={t('safe_later')} onClick={() => void setSetting('iosTipDismissed', true)} className="-mt-2 -mr-2">
            <X size={18} />
          </IconButton>
        </div>
      </section>
    )
  }

  if (hideBackup) return null
  const reason = backupDue({ lastAt: state.lastAt, recordsNow: state.records, recordsAtBackup: state.recordsAtBackup, snoozeUntil: state.snoozeUntil })
  if (!reason) return null
  const message =
    reason === 'never'
      ? t('safe_backupNever', { n: state.records })
      : reason === 'many'
        ? t('safe_backupMany', { n: state.records - (state.recordsAtBackup ?? 0) })
        : t('safe_backupOld', { date: formatDate(todayISO(new Date(state.lastAt!)), lang, 'long') })

  return (
    <section className="mb-6 rounded-2xl border border-line bg-surface p-4" aria-labelledby="backup-tip">
      <div className="flex items-start gap-2">
        <DatabaseBackup size={20} className="mt-0.5 shrink-0 text-brand" aria-hidden />
        <div className="min-w-0 flex-1">
          <h2 id="backup-tip" className="text-body font-semibold">
            {t('safe_backupTitle')}
          </h2>
          <p className="mt-1 text-label text-ink-2">{message}</p>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <button
          type="button"
          className={`${btnPrimary} flex-1`}
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            const ok = await exportJSON()
            setBusy(false)
            if (ok) toast(t('safe_backupDone'))
          }}
        >
          <DatabaseBackup size={18} aria-hidden /> {t('safe_backupNow')}
        </button>
        <button type="button" className={`${linkCls} text-ink-2`} onClick={() => void setSetting('backupSnoozeUntil', Date.now() + 7 * DAY)}>
          {t('safe_later')}
        </button>
      </div>
    </section>
  )
}
