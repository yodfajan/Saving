import { describe, expect, it } from 'vitest'
import type { Category, Transaction } from '../db/db'
import { buildWidgetData, inboxToTransactions } from './widget'

const cats: Category[] = [
  { id: 1, type: 'expense', nameTh: 'อาหาร', nameEn: 'Food', icon: '🍜', color: '#2a78d6' },
  { id: 2, type: 'income', nameTh: 'เงินเดือน', nameEn: 'Salary', icon: '💼', color: '#2a78d6' },
  { id: 3, type: 'saving', nameTh: 'ลงทุน', nameEn: 'Investment', icon: '📊', color: '#2a78d6' },
  { id: 4, type: 'expense', nameTh: 'อื่นๆ', nameEn: 'Other', icon: '📦', color: '#898781' },
]
const tx = (type: Transaction['type'], amount: number, date: string, categoryId: number): Transaction => ({ type, amount, date, categoryId, createdAt: 0 })
// Fake translator: returns the key and its variables, enough to check what was asked for.
const t = ((key: string, vars?: Record<string, string | number>) => (vars ? `${key}:${Object.values(vars).join(',')}` : key)) as never

describe('buildWidgetData', () => {
  it('summarises the month and its analysis for the widget', () => {
    const d = buildWidgetData({
      txs: [
        tx('expense', 400, '2026-10-10', 1),
        tx('income', 30000, '2026-11-01', 2),
        tx('expense', 120, '2026-11-30', 1),
        tx('expense', 80, '2026-11-29', 1),
        tx('saving', 5000, '2026-11-25', 3),
      ],
      categories: cats,
      month: '2026-11',
      lang: 'en',
      t,
      budget: 10000,
      importedIds: ['a1'],
      now: new Date(2026, 10, 30, 9, 0),
    })
    expect(d).toMatchObject({ month: '2026-11', income: 30000, expense: 200, saving: 5000, net: 29800, spentToday: 120, budget: 10000, prevExpense: 400 })
    expect(d.expenseChange).toBe(-0.5)
    expect(d.avgDaily).toBeCloseTo(200 / 30)
    expect(d.daily).toHaveLength(30)
    expect(d.top[0]).toMatchObject({ name: 'Food', amount: 200, share: 1 })
    expect(d.insights[0]).toMatch(/^ins_saved/)
    expect(d.categories.find((c) => c.id === 3)).toEqual({ id: 3, type: 'saving', name: 'Investment' })
    expect(d.importedIds).toEqual(['a1'])
    expect(d.labels.add).toBe('wg_add')
  })
})

describe('inboxToTransactions', () => {
  const inbox = [
    { id: 'a1', type: 'expense', amount: 50, categoryId: 1, date: '2026-11-30', note: 'coffee' },
    { id: 'b2', type: 'expense', amount: '85.456', categoryId: 99, date: '2026-11-30' },
    { id: 'c3', type: 'saving', amount: 1000, categoryId: 3, date: '2026-11-30' },
    { id: 'd4', type: 'expense', amount: -5, categoryId: 1, date: '2026-11-30' },
    { id: 'e5', type: 'gift', amount: 5, categoryId: 1, date: '2026-11-30' },
  ]

  it('adds new entries once, with a fallback category, and skips bad ones', () => {
    const out = inboxToTransactions(inbox, cats, ['a1'])
    expect(out.map((o) => o.id)).toEqual(['b2', 'c3'])
    expect(out[0].tx).toMatchObject({ type: 'expense', amount: 85.46, categoryId: 4 })
    expect(out[1].tx).toMatchObject({ type: 'saving', amount: 1000, categoryId: 3 })
  })

  it('accepts { items: [...] } and ignores junk', () => {
    expect(inboxToTransactions({ items: inbox.slice(0, 1) }, cats, [])).toHaveLength(1)
    expect(inboxToTransactions('nope', cats, [])).toEqual([])
  })
})
