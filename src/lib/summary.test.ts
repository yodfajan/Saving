import { describe, expect, it } from 'vitest'
import type { Transaction } from '../db/db'
import { addMonths, expenseByCategory, lastNMonths, monthlySeries, summarize } from './summary'

const tx = (type: 'income' | 'expense', amount: number, date: string, categoryId = 1): Transaction => ({
  type,
  amount,
  date,
  categoryId,
  createdAt: 0,
})

const data = [
  tx('income', 30000, '2026-11-01'),
  tx('expense', 0.1, '2026-11-02', 2),
  tx('expense', 0.2, '2026-11-03', 2),
  tx('expense', 5000, '2026-11-10', 3),
  tx('expense', 999, '2026-10-31', 3),
]

describe('summary', () => {
  it('sums a month and rounds to 2 decimals', () => {
    const s = summarize(data, '2026-11')
    expect(s).toEqual({ income: 30000, expense: 5000.3, saving: 0, net: 24999.7, savingRate: 24999.7 / 30000 })
  })

  it('counts investment and emergency fund as saving, not expense', () => {
    const withSaving = [
      ...data,
      { type: 'saving' as const, amount: 5000, date: '2026-11-25', categoryId: 30, createdAt: 0 },
    ]
    const s = summarize(withSaving, '2026-11')
    expect(s.expense).toBe(5000.3)
    expect(s.saving).toBe(5000)
    expect(s.net).toBe(24999.7)
  })

  it('has no saving rate without income', () => {
    expect(summarize(data, '2026-10').savingRate).toBeNull()
  })

  it('shifts months across years', () => {
    expect(addMonths('2026-01', -1)).toBe('2025-12')
    expect(addMonths('2026-11', 2)).toBe('2027-01')
    expect(lastNMonths('2026-02', 3)).toEqual(['2025-12', '2026-01', '2026-02'])
  })

  it('builds a monthly series and category breakdown', () => {
    expect(monthlySeries(data, ['2026-10', '2026-11'])).toEqual([
      { month: '2026-10', income: 0, expense: 999, saving: 0 },
      { month: '2026-11', income: 30000, expense: 5000.3, saving: 0 },
    ])
    expect(expenseByCategory(data, '2026-11')).toEqual([
      { categoryId: 3, total: 5000 },
      { categoryId: 2, total: 0.3 },
    ])
  })
})
