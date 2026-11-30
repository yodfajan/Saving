import { describe, expect, it } from 'vitest'
import type { Account, Transaction, Transfer } from '../db/db'
import { buildLedger } from './ledger'

const kbank: Account = { id: 2, name: 'KBank', kind: 'bank', openingBalance: 10000, color: '', createdAt: 0 }
const tx = (id: number, type: 'income' | 'expense', amount: number, date: string, createdAt = id, transferId?: number): Transaction => ({
  id,
  type,
  amount,
  date,
  createdAt,
  categoryId: 1,
  accountId: 2,
  transferId,
})

const txs = [
  tx(1, 'expense', 500, '2026-10-15'),
  tx(2, 'income', 30000, '2026-11-01'),
  tx(3, 'expense', 1250.5, '2026-11-30', 10),
  tx(4, 'expense', 10, '2026-11-29', 9, 100), // fee of transfer 100
  tx(5, 'expense', 99, '2026-12-01'),
]
const transfers: Transfer[] = [
  { id: 100, fromAccountId: 2, toAccountId: 3, amount: 300, fee: 10, date: '2026-11-29', createdAt: 9 },
  { id: 101, fromAccountId: 1, toAccountId: 2, amount: 1000, date: '2026-11-30', createdAt: 11 },
]

describe('buildLedger', () => {
  const l = buildLedger(kbank, txs, transfers, '2026-11')

  it('brings forward the balance from earlier months', () => {
    expect(l.opening).toBe(10000 - 500)
  })

  it('lists the month newest first with the balance after each line', () => {
    expect(l.entries.map((e) => [e.kind, e.id, e.amount, e.balance])).toEqual([
      ['tr', 101, 1000, 9500 + 30000 - 310 - 1250.5 + 1000],
      ['tx', 3, -1250.5, 9500 + 30000 - 310 - 1250.5],
      ['tr', 100, -310, 9500 + 30000 - 310],
      ['tx', 2, 30000, 9500 + 30000],
    ])
    expect(l.closing).toBe(l.entries[0].balance)
  })

  it('folds a transfer fee into its transfer line', () => {
    const tr = l.entries.find((e) => e.kind === 'tr' && e.id === 100)
    expect(tr).toMatchObject({ fee: 10, direction: 'out', amount: -310 })
    expect(l.entries.some((e) => e.kind === 'tx' && e.id === 4)).toBe(false)
  })

  it('totals money in and out for the month', () => {
    expect(l.totalIn).toBe(31000)
    expect(l.totalOut).toBe(1560.5)
  })

  it('shows only the brought-forward balance for an empty month', () => {
    const empty = buildLedger(kbank, txs, transfers, '2026-09')
    expect(empty).toEqual({ opening: 10000, closing: 10000, totalIn: 0, totalOut: 0, entries: [] })
  })
})
