import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db/db'
import { computeBalances } from './accounts'
import { invalidateBalances, loadBalances } from './balanceCache'

const TODAY = '2026-11-30' // cutoff = 2026-10-01

async function full() {
  const [accounts, txs, transfers] = await Promise.all([db.accounts.toArray(), db.transactions.toArray(), db.transfers.toArray()])
  return computeBalances(accounts, txs, transfers)
}

let bank: number
let wallet: number
beforeEach(async () => {
  invalidateBalances()
  await db.delete()
  await db.open()
  bank = (await db.accounts.add({ name: 'KBank', kind: 'bank', openingBalance: 10000, color: '', createdAt: 1 })) as number
  wallet = (await db.accounts.add({ name: 'TrueMoney', kind: 'ewallet', openingBalance: 0, color: '', createdAt: 2 })) as number
  await db.transactions.bulkAdd([
    { type: 'income', amount: 30000, categoryId: 1, accountId: bank, date: '2026-08-01', createdAt: 1 },
    { type: 'expense', amount: 1200, categoryId: 1, accountId: bank, date: '2026-09-15', createdAt: 2 },
    { type: 'expense', amount: 99.5, categoryId: 1, accountId: wallet, date: '2026-11-20', createdAt: 3 },
  ])
  await db.transfers.add({ fromAccountId: bank, toAccountId: wallet, amount: 500, date: '2026-09-20', createdAt: 4 })
})

describe('cached balances', () => {
  it('match the full calculation', async () => {
    const { balances } = await loadBalances(TODAY)
    expect(balances).toEqual(await full())
    expect(balances.get(bank)).toBe(10000 + 30000 - 1200 - 500)
    expect(balances.get(wallet)).toBe(500 - 99.5)
  })

  it('stay correct after recent and old records change', async () => {
    await loadBalances(TODAY) // warm the cache
    await db.transactions.add({ type: 'expense', amount: 50, categoryId: 1, accountId: bank, date: '2026-11-29', createdAt: 5 })
    expect((await loadBalances(TODAY)).balances).toEqual(await full())

    // Edit an old (cached) record: the hook must drop the cache.
    const old = await db.transactions.where('date').equals('2026-09-15').first()
    await db.transactions.update(old!.id!, { amount: 2000 })
    expect((await loadBalances(TODAY)).balances).toEqual(await full())

    // Move a recent record into the old range, then delete an old transfer.
    const recent = await db.transactions.where('date').equals('2026-11-29').first()
    await db.transactions.update(recent!.id!, { date: '2026-07-01' })
    const tr = await db.transfers.toCollection().first()
    await db.transfers.delete(tr!.id!)
    expect((await loadBalances(TODAY)).balances).toEqual(await full())
  })

  it('stays correct after a bulk clear when invalidated', async () => {
    await loadBalances(TODAY)
    await db.transactions.clear()
    invalidateBalances()
    expect((await loadBalances(TODAY)).balances).toEqual(await full())
  })
})
