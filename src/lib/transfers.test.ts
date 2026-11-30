import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db/db'
import { computeBalances, totalBalance } from './accounts'
import { summarize } from './summary'
import { deleteTransfer, getFeeCategoryId, saveTransfer } from './transfers'

let bank: number
let wallet: number

async function state() {
  const [accounts, txs, transfers] = await Promise.all([db.accounts.toArray(), db.transactions.toArray(), db.transfers.toArray()])
  return { txs, balances: computeBalances(accounts, txs, transfers) }
}

beforeEach(async () => {
  await db.delete()
  await db.open()
  bank = (await db.accounts.add({ name: 'KBank', kind: 'bank', openingBalance: 10000, color: '#000', createdAt: 1 })) as number
  wallet = (await db.accounts.add({ name: 'TrueMoney', kind: 'ewallet', openingBalance: 0, color: '#000', createdAt: 2 })) as number
})

describe('transfers with fees', () => {
  it('seeds a built-in fee category', async () => {
    const id = await getFeeCategoryId()
    expect((await db.categories.get(id))?.nameEn).toBe('Fees')
  })

  it('deducts amount + fee from the source and counts only the fee as expense', async () => {
    await saveTransfer({ fromAccountId: bank, toAccountId: wallet, amount: 1000, fee: 10, date: '2026-11-30', createdAt: 0 })
    const { txs, balances } = await state()
    expect(balances.get(bank)).toBe(10000 - 1000 - 10)
    expect(balances.get(wallet)).toBe(1000)
    expect(summarize(txs, '2026-11')).toMatchObject({ income: 0, expense: 10 })
    expect(totalBalance(balances)).toBe(10000 - 10)
  })

  it('keeps the fee expense in sync when the transfer is edited', async () => {
    const id = await saveTransfer({ fromAccountId: bank, toAccountId: wallet, amount: 500, fee: 10, date: '2026-11-30', createdAt: 0 })
    const tr = (await db.transfers.get(id))!

    await saveTransfer({ ...tr, fee: 25, date: '2026-11-29' })
    let fees = await db.transactions.where('transferId').equals(id).toArray()
    expect(fees).toHaveLength(1)
    expect(fees[0]).toMatchObject({ amount: 25, date: '2026-11-29', accountId: bank })

    // Swap direction: fee moves to the new source account.
    await saveTransfer({ ...tr, fromAccountId: wallet, toAccountId: bank, fee: 25 })
    fees = await db.transactions.where('transferId').equals(id).toArray()
    expect(fees[0].accountId).toBe(wallet)

    // Fee removed: the linked expense is deleted.
    await saveTransfer({ ...tr, fee: 0 })
    expect(await db.transactions.where('transferId').equals(id).count()).toBe(0)
  })

  it('deletes the fee together with the transfer', async () => {
    const id = await saveTransfer({ fromAccountId: bank, toAccountId: wallet, amount: 500, fee: 15, date: '2026-11-30', createdAt: 0 })
    await deleteTransfer(id)
    expect(await db.transfers.count()).toBe(0)
    expect(await db.transactions.count()).toBe(0)
  })
})
