/**
 * Calculations for the Analysis page. Pure functions, unit tested in analysis.test.ts.
 * Transfers between own accounts are not transactions, so they never appear here;
 * transfer fees do (as expenses in the Fees category).
 */
import type { Transaction, TxType } from '../db/db'
import { parseISODate, todayISO } from './format'
import { addMonths } from './summary'

const r2 = (n: number) => Math.round(n * 100) / 100

export interface Period {
  months: string[]
  start: string
  end: string
}

/** The n months ending at endMonth (YYYY-MM). */
export function periodFor(endMonth: string, n: number): Period {
  const months = Array.from({ length: n }, (_, i) => addMonths(endMonth, i - (n - 1)))
  return { months, start: `${months[0]}-01`, end: `${months[n - 1]}-31` }
}

/** The period of the same length just before p. */
export function previousPeriod(p: Period) {
  return periodFor(addMonths(p.months[0], -1), p.months.length)
}

export const inPeriod = (t: { date: string }, p: Period) => t.date >= p.start && t.date <= p.end

/** Calendar days of the period that have already happened. */
export function elapsedDays(p: Period, today = todayISO()): string[] {
  const out: string[] = []
  const last = p.end < today ? p.end : today
  for (let d = parseISODate(p.start); ; d.setDate(d.getDate() + 1)) {
    const iso = todayISO(d)
    if (iso > last || !p.months.includes(iso.slice(0, 7))) break
    out.push(iso)
  }
  return out
}

/** Relative change, or null when there is nothing to compare with. */
export function pctChange(cur: number, prev: number) {
  return prev > 0 ? (cur - prev) / prev : null
}

export interface CategoryTotal {
  categoryId: number
  total: number
  count: number
  prevTotal: number
  /** null when the category had no spending in the previous period */
  change: number | null
}

export function categoryTotals(txs: Transaction[], prevTxs: Transaction[], type: TxType): CategoryTotal[] {
  const sum = (list: Transaction[]) => {
    const m = new Map<number, { total: number; count: number }>()
    for (const t of list) {
      if (t.type !== type) continue
      const e = m.get(t.categoryId) ?? { total: 0, count: 0 }
      e.total += t.amount
      e.count++
      m.set(t.categoryId, e)
    }
    return m
  }
  const cur = sum(txs)
  const prev = sum(prevTxs)
  return [...cur.entries()]
    .map(([categoryId, e]) => {
      const prevTotal = r2(prev.get(categoryId)?.total ?? 0)
      const total = r2(e.total)
      return { categoryId, total, count: e.count, prevTotal, change: pctChange(total, prevTotal) }
    })
    .sort((a, b) => b.total - a.total)
}

/** Who you pay the most (expenses grouped by shop / receiver name). */
export function topPayees(txs: Transaction[], n = 5) {
  const m = new Map<string, { name: string; total: number; count: number }>()
  for (const t of txs) {
    const name = t.merchant?.trim()
    if (t.type !== 'expense' || !name || t.transferId != null) continue
    const key = name.toLowerCase().replace(/\s+/g, ' ')
    const e = m.get(key) ?? { name, total: 0, count: 0 }
    e.total += t.amount
    e.count++
    m.set(key, e)
  }
  return [...m.values()]
    .map((e) => ({ ...e, total: r2(e.total) }))
    .sort((a, b) => b.total - a.total)
    .slice(0, n)
}

export function biggestExpenses(txs: Transaction[], n = 5) {
  return txs
    .filter((t) => t.type === 'expense')
    .sort((a, b) => b.amount - a.amount || b.date.localeCompare(a.date))
    .slice(0, n)
}

/** Expense per elapsed day of the period. */
export function dailyExpense(txs: Transaction[], p: Period, today = todayISO()) {
  const m = new Map(elapsedDays(p, today).map((d) => [d, 0]))
  for (const t of txs) if (t.type === 'expense' && m.has(t.date)) m.set(t.date, m.get(t.date)! + t.amount)
  return [...m.entries()].map(([date, total]) => ({ date, total: r2(total) }))
}

/** Average expense per weekday (0 = Sunday), over the elapsed days of the period. */
export function weekdayAverages(txs: Transaction[], p: Period, today = todayISO()) {
  const days = elapsedDays(p, today)
  const occurrences = Array(7).fill(0)
  for (const d of days) occurrences[parseISODate(d).getDay()]++
  const totals = Array(7).fill(0)
  const daySet = new Set(days)
  for (const t of txs) if (t.type === 'expense' && daySet.has(t.date)) totals[parseISODate(t.date).getDay()] += t.amount
  return totals.map((total, weekday) => ({ weekday, avg: occurrences[weekday] ? r2(total / occurrences[weekday]) : 0 }))
}

/** Every day of a month (up to today for the current month) with income and expense. */
export function dailyIncomeExpense(txs: Transaction[], month: string, today = todayISO()) {
  const p = periodFor(month, 1)
  const rows = new Map(elapsedDays(p, today).map((d) => [d, { date: d, income: 0, expense: 0 }]))
  for (const t of txs) {
    const row = rows.get(t.date)
    if (row && t.type !== 'saving') row[t.type] += t.amount
  }
  return [...rows.values()].map((r) => ({ ...r, income: r2(r.income), expense: r2(r.expense) }))
}

/**
 * Spending so far by day of month, this month vs the month before.
 * `current` stops at today; `previous` covers the whole previous month.
 */
export function cumulativeSpend(txs: Transaction[], month: string, prevMonth: string, today = todayISO()) {
  const daysIn = (m: string) => new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0).getDate()
  const perDay = (m: string) => {
    const arr = Array(daysIn(m) + 1).fill(0)
    for (const t of txs) if (t.type === 'expense' && t.date.startsWith(m)) arr[Number(t.date.slice(8, 10))] += t.amount
    return arr
  }
  const cur = perDay(month)
  const prev = perDay(prevMonth)
  const lastDay = month < today.slice(0, 7) ? cur.length - 1 : month === today.slice(0, 7) ? Number(today.slice(8, 10)) : 0
  const length = Math.max(cur.length, prev.length) - 1
  let c = 0
  let p = 0
  return Array.from({ length }, (_, i) => {
    const day = i + 1
    c += cur[day] ?? 0
    p += prev[day] ?? 0
    return { day, current: day <= lastDay && day < cur.length ? r2(c) : null, previous: day < prev.length ? r2(p) : null }
  })
}

/** Monthly totals of one category. */
export function categoryByMonth(txs: Transaction[], categoryId: number, months: string[]) {
  const m = new Map(months.map((x) => [x, 0]))
  for (const t of txs) {
    if (t.categoryId !== categoryId) continue
    const k = t.date.slice(0, 7)
    if (m.has(k)) m.set(k, m.get(k)! + t.amount)
  }
  return months.map((month) => ({ month, total: r2(m.get(month)!) }))
}

export type Insight =
  | { kind: 'saved'; rate: number; amount: number }
  | { kind: 'overspent'; amount: number }
  | { kind: 'topCategory'; categoryId: number; share: number }
  | { kind: 'categoryChange'; categoryId: number; change: number; diff: number }
  | { kind: 'weekday'; weekday: number }
  | { kind: 'fees'; amount: number }

export function buildInsights(args: {
  income: number
  expense: number
  categories: CategoryTotal[]
  weekdays: { weekday: number; avg: number }[]
  elapsedDayCount: number
  feeCategoryId?: number
}): Insight[] {
  const { income, expense, categories, weekdays, elapsedDayCount, feeCategoryId } = args
  const out: Insight[] = []
  const net = r2(income - expense)
  if (net < 0) out.push({ kind: 'overspent', amount: -net })
  else if (income > 0) out.push({ kind: 'saved', rate: net / income, amount: net })

  if (expense > 0 && categories.length) {
    out.push({ kind: 'topCategory', categoryId: categories[0].categoryId, share: categories[0].total / expense })
  }

  // The category whose spending moved the most, if the move is meaningful.
  const minDiff = Math.max(100, expense * 0.05)
  const moved = categories
    .map((c) => ({ c, diff: r2(c.total - c.prevTotal) }))
    .filter(({ c, diff }) => c.change !== null && Math.abs(c.change) >= 0.2 && Math.abs(diff) >= minDiff)
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))[0]
  if (moved) out.push({ kind: 'categoryChange', categoryId: moved.c.categoryId, change: moved.c.change!, diff: moved.diff })

  if (elapsedDayCount >= 14 && expense > 0) {
    const top = [...weekdays].sort((a, b) => b.avg - a.avg)[0]
    if (top.avg > 0) out.push({ kind: 'weekday', weekday: top.weekday })
  }

  const fees = categories.find((c) => c.categoryId === feeCategoryId)?.total ?? 0
  if (fees > 0) out.push({ kind: 'fees', amount: fees })
  return out
}
