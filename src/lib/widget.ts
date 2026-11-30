/**
 * The iPhone home screen widget (Scriptable) and the app talk through two small files
 * in iCloud Drive > Scriptable:
 *  - saving-widget.json: this month's summary and analysis, written by the app
 *    (the user saves it from the share sheet; a web app cannot write to iCloud itself).
 *  - saving-inbox.json: records added from the widget's quick-add form, which the app
 *    imports from Settings. Imported ids go back out in saving-widget.json so the script
 *    can clear them from its inbox.
 * Labels go out already translated, so the script needs no language logic.
 */
import { db, type Category, type Transaction, type TxType } from '../db/db'
import type { Lang } from '../i18n/I18nProvider'
import { buildInsights, categoryTotals, dailyExpense, elapsedDays, pctChange, periodFor, weekdayAverages } from './analysis'
import { shareOrDownload } from './backup'
import { downloadBlob } from './exportImport'
import { categoryName, formatMonth, todayISO } from './format'
import { insightText, type TFn } from './insightText'
import { addMonths, expenseByCategory, summarize } from './summary'

export const WIDGET_FILE = 'saving-widget.json'
const IMPORTED_KEY = 'widgetImportedIds'

/** Every piece of text the widget script shows, in the app's language. */
export function widgetLabels(t: TFn) {
  return {
    saved: t('home_saved'),
    overspent: t('home_overspentLabel'),
    income: t('income'),
    expense: t('expense'),
    saving: t('savingType'),
    today: t('wg_today'),
    budgetLeft: t('wg_budgetLeft'),
    budgetOver: t('wg_budgetOver'),
    updated: t('wg_updated'),
    rate: t('savingRate'),
    avgDaily: t('an_avgDaily'),
    vsLast: t('wg_vsLast'),
    topSpending: t('wg_topSpending'),
    insights: t('an_insights'),
    add: t('wg_add'),
    addTitle: t('wg_addTitle'),
    chooseType: t('wg_chooseType'),
    amount: t('form_amount'),
    note: t('wg_note'),
    category: t('form_category'),
    next: t('wg_next'),
    cancel: t('wg_cancel'),
    invalidAmount: t('form_errAmount'),
    added: t('wg_added'),
    addedHint: t('wg_addedHint'),
    pending: t('wg_pending'),
    summary: t('wg_summary'),
    ok: t('wg_ok'),
  }
}
export type WidgetLabels = ReturnType<typeof widgetLabels>

export function buildWidgetData(args: {
  /** Records of this month and the month before */
  txs: Transaction[]
  categories: Category[]
  month: string
  lang: Lang
  t: TFn
  budget?: number
  importedIds?: string[]
  now?: Date
}) {
  const { txs, categories, month, lang, t, budget, importedIds = [], now = new Date() } = args
  const prevMonth = addMonths(month, -1)
  const cur = txs.filter((x) => x.date.startsWith(month))
  const prev = txs.filter((x) => x.date.startsWith(prevMonth))
  const s = summarize(cur)
  const before = summarize(prev)
  const today = todayISO(now)
  const period = periodFor(month, 1)
  const days = elapsedDays(period, today)
  const byId = new Map(categories.map((c) => [c.id!, c]))
  const expenseCats = categoryTotals(cur, prev, 'expense')
  const insights = buildInsights({
    income: s.income,
    expense: s.expense,
    categories: expenseCats,
    weekdays: weekdayAverages(cur, period, today),
    elapsedDayCount: days.length,
    feeCategoryId: categories.find((c) => c.key === 'fee')?.id,
  }).map((ins) => insightText(ins, t, lang, byId))
  const r2 = (n: number) => Math.round(n * 100) / 100

  return {
    v: 2,
    updatedAt: now.toISOString(),
    month,
    monthLabel: formatMonth(month, lang),
    lang,
    income: s.income,
    expense: s.expense,
    saving: s.saving,
    net: s.net,
    savingRate: s.savingRate,
    spentToday: r2(cur.filter((x) => x.type === 'expense' && x.date === today).reduce((n, x) => n + x.amount, 0)),
    avgDaily: days.length ? r2(s.expense / days.length) : 0,
    prevExpense: before.expense,
    /** Change in spending vs the previous month, or null without data */
    expenseChange: pctChange(s.expense, before.expense),
    budget: budget ?? null,
    daily: dailyExpense(cur, period, today).map((d) => d.total),
    top: expenseByCategory(cur, month)
      .slice(0, 5)
      .map((r) => ({
        name: categoryName(byId.get(r.categoryId), lang),
        amount: r.total,
        share: s.expense ? r.total / s.expense : 0,
        color: byId.get(r.categoryId)?.color ?? '#898781',
      })),
    insights,
    /** For the quick-add form */
    categories: categories
      .filter((c) => c.id != null)
      .map((c) => ({ id: c.id!, type: c.type, name: categoryName(c, lang) })),
    importedIds,
    labels: widgetLabels(t),
  }
}

export type WidgetData = ReturnType<typeof buildWidgetData>

/** Build this month's summary and hand it to the share sheet (or download on a computer). */
export async function exportWidgetData(lang: Lang, t: TFn) {
  const month = todayISO().slice(0, 7)
  const [txs, categories, budget, imported] = await Promise.all([
    db.transactions.where('date').between(`${addMonths(month, -1)}-01`, `${month}-31`, true, true).toArray(),
    db.categories.toArray(),
    db.settings.get('monthlyBudget').then((r) => r?.value as number | undefined),
    db.settings.get(IMPORTED_KEY).then((r) => (r?.value as string[] | undefined) ?? []),
  ])
  const data = buildWidgetData({ txs, categories, month, lang, t, budget, importedIds: imported.slice(-300) })
  const done = await shareOrDownload(new Blob([JSON.stringify(data)], { type: 'application/json' }), WIDGET_FILE, downloadBlob)
  if (done) await db.settings.put({ key: 'widgetUpdatedAt', value: Date.now() })
  return done
}

export interface InboxItem {
  id: string
  type: TxType
  amount: number
  categoryId: number
  date: string
  note?: string
  createdAt?: number
}

const TYPES: TxType[] = ['income', 'expense', 'saving']

/**
 * Turn inbox entries into records. Skips ids already imported and anything malformed;
 * a category that no longer exists falls back to that type's "Other". Pure; unit tested.
 */
export function inboxToTransactions(raw: unknown, categories: Category[], importedIds: string[]) {
  const list: unknown[] = Array.isArray(raw) ? raw : Array.isArray((raw as { items?: unknown[] })?.items) ? (raw as { items: unknown[] }).items : []
  const seen = new Set(importedIds)
  const fallback = (type: TxType) => {
    const ofType = categories.filter((c) => c.type === type && c.key !== 'fee')
    return (ofType.find((c) => c.nameEn === 'Other') ?? ofType[0])?.id
  }
  const out: { tx: Transaction; id: string }[] = []
  for (const r of list as Partial<InboxItem>[]) {
    if (!r || typeof r.id !== 'string' || seen.has(r.id)) continue
    const type = r.type as TxType
    const amount = Math.round(Number(r.amount) * 100) / 100
    if (!TYPES.includes(type) || !(amount > 0) || typeof r.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.date)) continue
    const categoryId = categories.some((c) => c.id === r.categoryId && c.type === type) ? r.categoryId! : fallback(type)
    if (categoryId == null) continue
    seen.add(r.id)
    out.push({
      id: r.id,
      tx: { type, amount, categoryId, date: r.date, note: r.note?.trim() || undefined, createdAt: Number(r.createdAt) || Date.now() },
    })
  }
  return out
}

/** Import the widget's saving-inbox.json. Returns how many records were added. */
export async function importInbox(file: File) {
  const raw = JSON.parse(await file.text())
  const [categories, imported] = await Promise.all([
    db.categories.toArray(),
    db.settings.get(IMPORTED_KEY).then((r) => (r?.value as string[] | undefined) ?? []),
  ])
  const items = inboxToTransactions(raw, categories, imported)
  if (items.length) {
    await db.transaction('rw', db.transactions, db.settings, async () => {
      await db.transactions.bulkAdd(items.map((i) => i.tx))
      await db.settings.put({ key: IMPORTED_KEY, value: [...imported, ...items.map((i) => i.id)].slice(-500) })
    })
  }
  return items.length
}
