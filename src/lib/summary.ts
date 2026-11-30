import type { Transaction } from '../db/db'

const r2 = (n: number) => Math.round(n * 100) / 100

export function monthOf(date: string) {
  return date.slice(0, 7)
}

/** Shift a YYYY-MM month by delta months. */
export function addMonths(month: string, delta: number) {
  const [y, m] = month.split('-').map(Number)
  const idx = y * 12 + (m - 1) + delta
  const ny = Math.floor(idx / 12)
  const nm = (idx % 12) + 1
  return `${ny}-${String(nm).padStart(2, '0')}`
}

/** The n months ending at endMonth, oldest first. */
export function lastNMonths(endMonth: string, n: number) {
  return Array.from({ length: n }, (_, i) => addMonths(endMonth, i - (n - 1)))
}

export interface MonthSummary {
  income: number
  expense: number
  /** Put into investments, emergency fund or savings (not an expense) */
  saving: number
  net: number
  /** net / income, or null when there is no income */
  savingRate: number | null
}

export function summarize(txs: Transaction[], month?: string): MonthSummary {
  let income = 0
  let expense = 0
  let saving = 0
  for (const t of txs) {
    if (month && monthOf(t.date) !== month) continue
    if (t.type === 'income') income += t.amount
    else if (t.type === 'saving') saving += t.amount
    else expense += t.amount
  }
  income = r2(income)
  expense = r2(expense)
  saving = r2(saving)
  // Saved = income minus spending. Money put into investments or the emergency fund is
  // part of what was saved, not spending; `saving` shows how much of it was put aside.
  const net = r2(income - expense)
  return { income, expense, saving, net, savingRate: income > 0 ? net / income : null }
}

export function monthlySeries(txs: Transaction[], months: string[]) {
  const map = new Map(months.map((m) => [m, { month: m, income: 0, expense: 0, saving: 0 }]))
  for (const t of txs) {
    const row = map.get(monthOf(t.date))
    if (!row) continue
    row[t.type] += t.amount
  }
  return months.map((m) => {
    const row = map.get(m)!
    return { month: m, income: r2(row.income), expense: r2(row.expense), saving: r2(row.saving) }
  })
}

/** Expense totals per category for a month, largest first. */
export function expenseByCategory(txs: Transaction[], month: string) {
  const totals = new Map<number, number>()
  for (const t of txs) {
    if (t.type !== 'expense' || monthOf(t.date) !== month) continue
    totals.set(t.categoryId, (totals.get(t.categoryId) ?? 0) + t.amount)
  }
  return [...totals.entries()]
    .map(([categoryId, total]) => ({ categoryId, total: r2(total) }))
    .sort((a, b) => b.total - a.total)
}
