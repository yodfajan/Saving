/**
 * Summary file for the iPhone home screen widget (Scriptable).
 * The app cannot write to iCloud Drive by itself, so the user saves this small JSON file
 * from the share sheet into iCloud Drive > Scriptable, where the widget script reads it.
 * Labels are included already translated, so the script needs no language logic.
 */
import { db, type Category, type Transaction } from '../db/db'
import type { Lang } from '../i18n/I18nProvider'
import { shareOrDownload } from './backup'
import { downloadBlob } from './exportImport'
import { categoryName, formatMonth, todayISO } from './format'
import { expenseByCategory, summarize } from './summary'

export const WIDGET_FILE = 'saving-widget.json'

export interface WidgetLabels {
  saved: string
  overspent: string
  income: string
  expense: string
  saving: string
  today: string
  budgetLeft: string
  budgetOver: string
  updated: string
}

export function buildWidgetData(args: {
  txs: Transaction[]
  categories: Category[]
  month: string
  lang: Lang
  labels: WidgetLabels
  budget?: number
  now?: Date
}) {
  const { txs, categories, month, lang, labels, budget, now = new Date() } = args
  const s = summarize(txs, month)
  const today = todayISO(now)
  const spentToday = txs.filter((t) => t.type === 'expense' && t.date === today).reduce((n, t) => n + t.amount, 0)
  const byId = new Map(categories.map((c) => [c.id, c]))
  const top = expenseByCategory(txs, month)
    .slice(0, 3)
    .map((r) => ({ name: categoryName(byId.get(r.categoryId), lang), amount: r.total, color: byId.get(r.categoryId)?.color ?? '#898781' }))
  return {
    v: 1,
    updatedAt: now.toISOString(),
    month,
    monthLabel: formatMonth(month, lang),
    lang,
    income: s.income,
    expense: s.expense,
    saving: s.saving,
    net: s.net,
    savingRate: s.savingRate,
    spentToday: Math.round(spentToday * 100) / 100,
    budget: budget ?? null,
    top,
    labels,
  }
}

export type WidgetData = ReturnType<typeof buildWidgetData>

/** Build this month's summary and hand it to the share sheet (or download on a computer). */
export async function exportWidgetData(lang: Lang, labels: WidgetLabels) {
  const month = todayISO().slice(0, 7)
  const [txs, categories, budget] = await Promise.all([
    db.transactions.where('date').between(`${month}-01`, `${month}-31`, true, true).toArray(),
    db.categories.toArray(),
    db.settings.get('monthlyBudget').then((r) => r?.value as number | undefined),
  ])
  const data = buildWidgetData({ txs, categories, month, lang, labels, budget })
  const done = await shareOrDownload(new Blob([JSON.stringify(data)], { type: 'application/json' }), WIDGET_FILE, downloadBlob)
  if (done) await db.settings.put({ key: 'widgetUpdatedAt', value: Date.now() })
  return done
}
