import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, type Recurring } from '../db/db'
import { dueDate, dueRules, recordFor, saveDue, skipDue, syncRecurringFromRecord } from './recurring'

const rule = (p: Partial<Recurring>): Recurring => ({
  id: 1,
  type: 'expense',
  amount: 500,
  categoryId: 1,
  day: 25,
  active: true,
  createdAt: 0,
  ...p,
})

describe('due dates', () => {
  it('clamps to the last day of the month', () => {
    expect(dueDate({ day: 31 }, '2026-11')).toBe('2026-11-30')
    expect(dueDate({ day: 31 }, '2026-02')).toBe('2026-02-28')
    expect(dueDate({ day: 5 }, '2026-12')).toBe('2026-12-05')
  })

  it('is due from its day until saved or skipped this month', () => {
    const rules = [rule({ id: 1, day: 25, lastMonth: '2026-10' }), rule({ id: 2, day: 28, lastMonth: '2026-10' })]
    expect(dueRules(rules, '2026-11-24').map((r) => r.id)).toEqual([])
    expect(dueRules(rules, '2026-11-25').map((r) => r.id)).toEqual([1])
    expect(dueRules(rules, '2026-11-30').map((r) => r.id)).toEqual([1, 2])
    expect(dueRules([rule({ lastMonth: '2026-11' })], '2026-11-30')).toEqual([])
    expect(dueRules([rule({ active: false })], '2026-11-30')).toEqual([])
  })

  it('creates the record on the due date', () => {
    expect(recordFor(rule({ merchant: 'Rent', accountId: 2 }), '2026-11')).toMatchObject({
      type: 'expense',
      amount: 500,
      date: '2026-11-25',
      merchant: 'Rent',
      accountId: 2,
      recurringId: 1,
    })
  })
})

describe('recurring store', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  it('turns a saved record into a rule, then saves, skips and undoes', async () => {
    const txId = (await db.transactions.add({ type: 'income', amount: 35000, categoryId: 20, date: '2026-10-25', createdAt: 1 })) as number
    await syncRecurringFromRecord((await db.transactions.get(txId))!, true)
    const [r] = await db.recurring.toArray()
    expect(r).toMatchObject({ type: 'income', amount: 35000, day: 25, active: true, lastMonth: '2026-10' })
    expect((await db.transactions.get(txId))!.recurringId).toBe(r.id)

    const undoSave = await saveDue(r, '2026-11-26')
    expect(await db.transactions.where('date').equals('2026-11-25').count()).toBe(1)
    expect((await db.recurring.get(r.id!))!.lastMonth).toBe('2026-11')
    await undoSave()
    expect(await db.transactions.where('date').equals('2026-11-25').count()).toBe(0)
    expect((await db.recurring.get(r.id!))!.lastMonth).toBe('2026-10')

    const undoSkip = await skipDue(r, '2026-11-26')
    expect(dueRules(await db.recurring.toArray(), '2026-11-27')).toEqual([])
    await undoSkip()
    expect(dueRules(await db.recurring.toArray(), '2026-11-27')).toHaveLength(1)

    // Switching "repeat" off pauses the rule.
    await syncRecurringFromRecord((await db.transactions.get(txId))!, false)
    expect((await db.recurring.get(r.id!))!.active).toBe(false)
  })
})
