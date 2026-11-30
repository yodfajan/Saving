import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Recurring } from '../db/db'
import { useI18n } from '../i18n/I18nProvider'
import { categoryName, formatDate, formatTHB, todayISO } from '../lib/format'
import { dueRules, recordFor, saveDue, skipDue } from '../lib/recurring'
import type { ScanPrefill } from '../pages/AddTransaction'
import { CategoryIcon, IconBadge, catColor } from './icons'
import { useToast } from './Toast'
import { SectionTitle, btnSecondary } from './ui'

const textBtn = 'inline-flex min-h-11 items-center rounded-lg px-3 text-label font-medium underline-offset-4 hover:underline'

/** "Due this month" on Home: one-tap Save (on the due date), Edit first, or Skip. Never automatic. */
export default function DueRecurring() {
  const { t, lang } = useI18n()
  const toast = useToast()
  const navigate = useNavigate()
  const rules = useLiveQuery(() => db.recurring.toArray(), [])
  const categories = useLiveQuery(() => db.categories.toArray(), [])
  const catMap = useMemo(() => new Map((categories ?? []).map((c) => [c.id!, c])), [categories])
  const due = dueRules(rules ?? [])
  if (!due.length) return null

  const editFirst = (r: Recurring) => {
    const prefill = recordFor(r, todayISO().slice(0, 7))
    const state: ScanPrefill = { mode: r.type, prefill, transfer: {}, lowConfidence: {} }
    navigate(`/add?type=${r.type}`, { state })
  }

  return (
    <section className="mb-8" aria-labelledby="due-title">
      <SectionTitle>
        <span id="due-title">{t('rec_dueTitle')}</span>
      </SectionTitle>
      <ul className="divide-y divide-line rounded-2xl border border-line bg-surface px-4">
        {due.map((r) => {
          const c = catMap.get(r.categoryId)
          const income = r.type === 'income'
          return (
            <li key={r.id} className="py-3">
              <div className="flex items-center gap-3">
                <IconBadge color={catColor(c?.color)} size={36}>
                  <CategoryIcon icon={c?.icon} size={17} />
                </IconBadge>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body font-medium">{r.merchant || categoryName(c, lang)}</span>
                  <span className="block text-caption text-muted">
                    {t('rec_due', { date: formatDate(recordFor(r, todayISO().slice(0, 7)).date, lang) })}
                  </span>
                </span>
                <span className={`tabular text-body font-semibold ${income ? 'text-good' : r.type === 'saving' ? 'text-brand' : ''}`}>
                  {r.type === 'saving' ? formatTHB(r.amount, lang) : formatTHB(income ? r.amount : -r.amount, lang, { sign: true })}
                </span>
              </div>
              <div className="mt-2 flex items-center gap-1 pl-12">
                <button
                  type="button"
                  className={`${btnSecondary} min-h-11 flex-1 py-2`}
                  onClick={async () => toast(t('toast_saved'), { undo: await saveDue(r) })}
                >
                  {t('rec_save')}
                </button>
                <button type="button" className={`${textBtn} text-brand`} onClick={() => editFirst(r)}>
                  {t('rec_edit')}
                </button>
                <button
                  type="button"
                  className={`${textBtn} text-ink-2`}
                  onClick={async () => toast(t('toast_skipped'), { undo: await skipDue(r) })}
                >
                  {t('rec_skip')}
                </button>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
