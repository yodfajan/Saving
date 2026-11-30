/**
 * Monthly recurring entries (salary, rent, bills). Shown as "due" from their day of the
 * month; saved only when the user taps Save, on the due date. Pure helpers are unit tested
 * in recurring.test.ts.
 */
import { db, type Recurring, type Transaction } from '../db/db'
import { todayISO } from './format'

const pad = (n: number) => String(n).padStart(2, '0')

/** Due date of a rule in a month, clamped to the month's last day (31st -> 30 Nov). */
export function dueDate(rule: Pick<Recurring, 'day'>, month: string) {
  const [y, m] = month.split('-').map(Number)
  const last = new Date(y, m, 0).getDate()
  return `${month}-${pad(Math.min(rule.day, last))}`
}

/** Rules due now: active, not yet saved or skipped this month, and the due day has come. */
export function dueRules(rules: Recurring[], today = todayISO()) {
  const month = today.slice(0, 7)
  return rules
    .filter((r) => r.active && (r.lastMonth ?? '') < month && today >= dueDate(r, month))
    .sort((a, b) => a.day - b.day || a.createdAt - b.createdAt)
}

/** The record a rule creates for a month. */
export function recordFor(rule: Recurring, month: string): Transaction {
  return {
    type: rule.type,
    amount: rule.amount,
    categoryId: rule.categoryId,
    accountId: rule.accountId,
    merchant: rule.merchant,
    note: rule.note,
    date: dueDate(rule, month),
    recurringId: rule.id,
    createdAt: Date.now(),
  }
}

/**
 * Keeps a saved record's recurring rule in step with the form's "Repeat every month" switch.
 * Turning it on creates (or updates) the rule from the record; turning it off pauses the rule.
 */
export async function syncRecurringFromRecord(tx: Transaction, repeat: boolean) {
  const month = tx.date.slice(0, 7)
  const rule = tx.recurringId != null ? await db.recurring.get(tx.recurringId) : undefined
  if (!repeat) {
    if (rule?.active) await db.recurring.update(rule.id!, { active: false })
    return
  }
  const fields = {
    type: tx.type,
    amount: tx.amount,
    categoryId: tx.categoryId,
    accountId: tx.accountId,
    merchant: tx.merchant,
    note: tx.note,
    day: Number(tx.date.slice(8, 10)),
    active: true,
  }
  if (rule) {
    await db.recurring.update(rule.id!, { ...fields, lastMonth: (rule.lastMonth ?? '') > month ? rule.lastMonth : month })
  } else {
    const id = (await db.recurring.add({ ...fields, lastMonth: month, createdAt: Date.now() })) as number
    await db.transactions.update(tx.id!, { recurringId: id })
  }
}

/** Save this month's record for a due rule. Returns an undo function. */
export async function saveDue(rule: Recurring, today = todayISO()) {
  const month = today.slice(0, 7)
  const before = rule.lastMonth
  const id = (await db.transactions.add(recordFor(rule, month))) as number
  await db.recurring.update(rule.id!, { lastMonth: month })
  return async () => {
    await db.transactions.delete(id)
    await db.recurring.update(rule.id!, { lastMonth: before })
  }
}

/** Skip this month for a due rule. Returns an undo function. */
export async function skipDue(rule: Recurring, today = todayISO()) {
  const before = rule.lastMonth
  await db.recurring.update(rule.id!, { lastMonth: today.slice(0, 7) })
  return async () => {
    await db.recurring.update(rule.id!, { lastMonth: before })
  }
}
