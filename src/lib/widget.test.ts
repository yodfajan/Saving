import { describe, expect, it } from 'vitest'
import type { Category, Transaction } from '../db/db'
import { buildWidgetData } from './widget'

const cats: Category[] = [
  { id: 1, type: 'expense', nameTh: 'อาหาร', nameEn: 'Food', icon: '🍜', color: '#2a78d6' },
  { id: 2, type: 'income', nameTh: 'เงินเดือน', nameEn: 'Salary', icon: '💼', color: '#2a78d6' },
  { id: 3, type: 'saving', nameTh: 'ลงทุน', nameEn: 'Investment', icon: '📊', color: '#2a78d6' },
]
const tx = (type: Transaction['type'], amount: number, date: string, categoryId: number): Transaction => ({ type, amount, date, categoryId, createdAt: 0 })
const labels = { saved: 'Saved', overspent: 'Over', income: 'In', expense: 'Out', saving: 'Saving', today: 'Today', budgetLeft: 'left', budgetOver: 'over', updated: 'Updated' }

describe('buildWidgetData', () => {
  it('summarises the month for the widget, keeping saving out of expenses', () => {
    const d = buildWidgetData({
      txs: [tx('income', 30000, '2026-11-01', 2), tx('expense', 120, '2026-11-30', 1), tx('expense', 80, '2026-11-29', 1), tx('saving', 5000, '2026-11-25', 3)],
      categories: cats,
      month: '2026-11',
      lang: 'en',
      labels,
      budget: 10000,
      now: new Date(2026, 10, 30, 9, 0),
    })
    expect(d).toMatchObject({ month: '2026-11', income: 30000, expense: 200, saving: 5000, net: 29800, spentToday: 120, budget: 10000 })
    expect(d.top).toEqual([{ name: 'Food', amount: 200, color: '#2a78d6' }])
    expect(d.labels.saved).toBe('Saved')
  })
})
