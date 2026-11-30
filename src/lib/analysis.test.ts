import { describe, expect, it } from 'vitest'
import type { Transaction } from '../db/db'
import {
  biggestExpenses,
  buildInsights,
  categoryByMonth,
  categoryTotals,
  cumulativeSpend,
  dailyExpense,
  dailyIncomeExpense,
  elapsedDays,
  inPeriod,
  pctChange,
  periodFor,
  previousPeriod,
  topPayees,
  weekdayAverages,
} from './analysis'

const tx = (type: 'income' | 'expense', amount: number, date: string, categoryId: number, merchant?: string): Transaction => ({
  type,
  amount,
  date,
  categoryId,
  merchant,
  createdAt: 0,
})

const FOOD = 1
const TRAVEL = 2
const FEE = 9
const SALARY = 20

describe('periods', () => {
  it('builds periods and the previous one', () => {
    const p = periodFor('2026-11', 3)
    expect(p).toEqual({ months: ['2026-09', '2026-10', '2026-11'], start: '2026-09-01', end: '2026-11-31' })
    expect(previousPeriod(p).months).toEqual(['2026-06', '2026-07', '2026-08'])
    expect(inPeriod({ date: '2026-11-30' }, p)).toBe(true)
    expect(inPeriod({ date: '2026-12-01' }, p)).toBe(false)
  })

  it('counts only days that already happened', () => {
    expect(elapsedDays(periodFor('2026-11', 1), '2026-11-05')).toHaveLength(5)
    expect(elapsedDays(periodFor('2026-02', 1), '2026-11-05')).toHaveLength(28)
    expect(pctChange(150, 100)).toBe(0.5)
    expect(pctChange(150, 0)).toBeNull()
  })
})

describe('chart series', () => {
  const txs = [
    tx('expense', 100, '2026-10-01', FOOD),
    tx('expense', 50, '2026-10-31', FOOD),
    tx('expense', 30, '2026-11-01', FOOD),
    tx('income', 1000, '2026-11-02', SALARY),
    tx('expense', 20, '2026-11-03', TRAVEL),
    tx('expense', 70, '2026-11-10', FOOD),
  ]

  it('gives income and expense for each day so far', () => {
    const d = dailyIncomeExpense(txs, '2026-11', '2026-11-03')
    expect(d).toEqual([
      { date: '2026-11-01', income: 0, expense: 30 },
      { date: '2026-11-02', income: 1000, expense: 0 },
      { date: '2026-11-03', income: 0, expense: 20 },
    ])
  })

  it('runs spending totals for this month (to today) against last month', () => {
    const c = cumulativeSpend(txs, '2026-11', '2026-10', '2026-11-03')
    expect(c).toHaveLength(31)
    expect(c[0]).toEqual({ day: 1, current: 30, previous: 100 })
    expect(c[2]).toEqual({ day: 3, current: 50, previous: 100 })
    expect(c[3].current).toBeNull() // future days are empty
    expect(c[29]).toEqual({ day: 30, current: null, previous: 100 })
    expect(c[30]).toEqual({ day: 31, current: null, previous: 150 })
  })

  it('totals one category per month', () => {
    expect(categoryByMonth(txs, FOOD, ['2026-10', '2026-11'])).toEqual([
      { month: '2026-10', total: 150 },
      { month: '2026-11', total: 100 },
    ])
  })
})

describe('breakdowns', () => {
  const cur = [
    tx('expense', 300, '2026-11-02', FOOD, '7-Eleven'),
    tx('expense', 200, '2026-11-03', FOOD, '7-eleven '),
    tx('expense', 1500, '2026-11-04', TRAVEL, 'Grab'),
    tx('expense', 10, '2026-11-04', FEE),
    tx('income', 30000, '2026-11-01', SALARY),
  ]
  const prev = [tx('expense', 1000, '2026-10-02', FOOD), tx('expense', 200, '2026-10-03', TRAVEL)]

  it('compares categories with the previous period', () => {
    const c = categoryTotals(cur, prev, 'expense')
    expect(c.map((x) => [x.categoryId, x.total, x.prevTotal])).toEqual([
      [TRAVEL, 1500, 200],
      [FOOD, 500, 1000],
      [FEE, 10, 0],
    ])
    expect(c[0].change).toBe(6.5)
    expect(c[1].change).toBe(-0.5)
    expect(c[2].change).toBeNull()
  })

  it('groups payees ignoring case and spaces', () => {
    expect(topPayees(cur)).toEqual([
      { name: 'Grab', total: 1500, count: 1 },
      { name: '7-Eleven', total: 500, count: 2 },
    ])
    expect(biggestExpenses(cur, 2).map((t) => t.amount)).toEqual([1500, 300])
  })

  it('sums per day and averages per weekday', () => {
    const p = periodFor('2026-11', 1)
    const daily = dailyExpense(cur, p, '2026-11-04')
    expect(daily).toEqual([
      { date: '2026-11-01', total: 0 },
      { date: '2026-11-02', total: 300 },
      { date: '2026-11-03', total: 200 },
      { date: '2026-11-04', total: 1510 },
    ])
    // 2026-11-04 is a Wednesday (3)
    expect(weekdayAverages(cur, p, '2026-11-04')[3]).toEqual({ weekday: 3, avg: 1510 })
  })

  it('writes insights', () => {
    const categories = categoryTotals(cur, prev, 'expense')
    const p = periodFor('2026-11', 1)
    const insights = buildInsights({
      income: 30000,
      expense: 2010,
      categories,
      weekdays: weekdayAverages(cur, p, '2026-11-30'),
      elapsedDayCount: 30,
      feeCategoryId: FEE,
    })
    expect(insights).toEqual([
      { kind: 'saved', rate: 27990 / 30000, amount: 27990 },
      { kind: 'topCategory', categoryId: TRAVEL, share: 1500 / 2010 },
      { kind: 'categoryChange', categoryId: TRAVEL, change: 6.5, diff: 1300 },
      { kind: 'weekday', weekday: 3 },
      { kind: 'fees', amount: 10 },
    ])
    expect(buildInsights({ income: 100, expense: 300, categories: [], weekdays: [], elapsedDayCount: 1 })).toEqual([
      { kind: 'overspent', amount: 200 },
    ])
  })
})
