import { describe, expect, it } from 'vitest'
import type { Account, Transaction, Transfer } from '../db/db'
import { computeBalances, isTopUp, totalBalance } from './accounts'
import { summarize } from './summary'

const acc = (id: number, kind: Account['kind'], openingBalance = 0): Account => ({
  id,
  name: `a${id}`,
  kind,
  openingBalance,
  color: '#000',
  createdAt: 0,
})
const accounts = [acc(1, 'cash', 500), acc(2, 'bank', 10000), acc(3, 'ewallet')]

const txs: Transaction[] = [
  { type: 'income', amount: 30000, categoryId: 1, accountId: 2, date: '2026-11-01', createdAt: 0 },
  { type: 'expense', amount: 120.5, categoryId: 2, accountId: 1, date: '2026-11-02', createdAt: 0 },
  { type: 'expense', amount: 99, categoryId: 2, accountId: 3, date: '2026-11-03', createdAt: 0 },
]
const transfers: Transfer[] = [
  { fromAccountId: 2, toAccountId: 3, amount: 500, date: '2026-11-02', createdAt: 0 }, // top up TrueMoney
  { fromAccountId: 2, toAccountId: 1, amount: 1000, date: '2026-11-04', createdAt: 0 }, // ATM withdrawal
]

describe('accounts', () => {
  it('computes balances from opening balance, income, expense and transfers', () => {
    const b = computeBalances(accounts, txs, transfers)
    expect(b.get(1)).toBe(500 - 120.5 + 1000)
    expect(b.get(2)).toBe(10000 + 30000 - 500 - 1000)
    expect(b.get(3)).toBe(500 - 99)
  })

  it('transfers do not change the total balance or income/expense', () => {
    const without = totalBalance(computeBalances(accounts, txs, []))
    const withT = totalBalance(computeBalances(accounts, txs, transfers))
    expect(withT).toBe(without)
    expect(summarize(txs, '2026-11')).toMatchObject({ income: 30000, expense: 219.5 })
  })

  it('labels a transfer into an e-wallet as a top-up', () => {
    const map = new Map(accounts.map((a) => [a.id!, a]))
    expect(isTopUp(transfers[0], map)).toBe(true)
    expect(isTopUp(transfers[1], map)).toBe(false)
  })
})
