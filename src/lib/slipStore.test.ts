import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db/db'
import { fingerprintBytes } from './fingerprint'
import { findDuplicate } from './slipStore'
import { saveTransfer } from './transfers'

beforeEach(async () => {
  await db.delete()
  await db.open()
  await db.transactions.add({
    type: 'expense',
    amount: 450,
    categoryId: 1,
    date: '2026-11-30',
    slipRef: 'REF123456789',
    imageHash: 'abc-123',
    createdAt: 1,
  })
  await saveTransfer({ fromAccountId: 1, toAccountId: 2, amount: 200, fee: 5, date: '2026-11-29', imageHash: 'img-tr', createdAt: 2 })
})

describe('findDuplicate', () => {
  it('finds the same photo or the same slip reference', async () => {
    expect(await findDuplicate({ mode: 'income', imageHash: 'abc-123' })).toMatchObject({ level: 'exact', existing: { kind: 'tx' } })
    expect(await findDuplicate({ mode: 'expense', slipRef: 'REF123456789', amount: 1 })).toMatchObject({ level: 'exact' })
    expect(await findDuplicate({ mode: 'transfer', imageHash: 'img-tr' })).toMatchObject({ level: 'exact', existing: { kind: 'transfer' } })
  })

  it('flags a record with the same type, amount and date as maybe the same', async () => {
    expect(await findDuplicate({ mode: 'expense', amount: 450, date: '2026-11-30' })).toMatchObject({ level: 'similar' })
    expect(await findDuplicate({ mode: 'transfer', amount: 200, date: '2026-11-29' })).toMatchObject({ level: 'similar' })
  })

  it('does not flag different payments or the transfer fee itself', async () => {
    expect(await findDuplicate({ mode: 'expense', amount: 451, date: '2026-11-30' })).toBeUndefined()
    expect(await findDuplicate({ mode: 'income', amount: 450, date: '2026-11-30' })).toBeUndefined()
    // The ฿5 fee expense is linked to the transfer and must not count as a look-alike.
    expect(await findDuplicate({ mode: 'expense', amount: 5, date: '2026-11-29' })).toBeUndefined()
  })
})

describe('fingerprint', () => {
  it('is stable and changes with the content', () => {
    const a = fingerprintBytes(new Uint8Array([1, 2, 3, 4]))
    expect(fingerprintBytes(new Uint8Array([1, 2, 3, 4]))).toBe(a)
    expect(fingerprintBytes(new Uint8Array([1, 2, 3, 5]))).not.toBe(a)
  })
})
