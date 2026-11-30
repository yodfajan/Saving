import { describe, expect, it } from 'vitest'
import type { Category } from '../db/db'
import type { ClassifyContext } from '../lib/slips'
import { draftFromReading } from './aiRead'

const cat = (id: number, type: 'income' | 'expense', nameEn: string, key?: string): Category => ({
  id,
  type,
  nameEn,
  nameTh: nameEn,
  icon: 'other',
  color: 'cat-1',
  key,
})
const categories = [cat(1, 'expense', 'Food'), cat(2, 'expense', 'Other'), cat(3, 'expense', 'Fees', 'fee'), cat(10, 'income', 'Other')]
const ctx: ClassifyContext = { accounts: [], ownerNames: ['สมชาย ใจดี'], categories }

const base = {
  kind: 'transfer_slip' as const,
  amount: 500,
  fee: null,
  date: '2026-11-20',
  reference: '0153 3061 4320 9832',
  sender: { name: 'นาย สมชาย ใ', bank: 'กสิกรไทย', account_digits: 'xxx-x-x1234-x' },
  receiver: { name: 'ร้านข้าวแกง ป้าแดง', bank: 'กรุงไทย', account_digits: null },
  top_up: false,
  merchant: null,
  category_id: null,
  text: 'โอนเงินสำเร็จ',
}

describe('draftFromReading', () => {
  it('turns a slip I sent into an expense, keeping the reference for duplicate checks', () => {
    const d = draftFromReading(base, ctx)
    expect(d).toMatchObject({ mode: 'expense', isSlip: true, amount: 500, date: '2026-11-20', merchant: 'ร้านข้าวแกง ป้าแดง' })
    expect(d.slipRef).toBe('0153306143209832')
    expect(d.sure.mode).toBe(true)
  })

  it('treats money sent to me as income', () => {
    const d = draftFromReading({ ...base, sender: { name: 'Jane Doe', bank: 'ไทยพาณิชย์', account_digits: null }, receiver: { name: 'นาย สมชาย ใจดี', bank: 'กสิกรไทย', account_digits: null } }, ctx)
    expect(d.mode).toBe('income')
    expect(d.merchant).toBe('Jane Doe')
  })

  it('treats my own name on both sides as an own transfer', () => {
    const d = draftFromReading({ ...base, receiver: { name: 'สมชาย ใจดี', bank: 'TrueMoney Wallet', account_digits: null }, top_up: true }, ctx)
    expect(d.mode).toBe('transfer')
  })

  it('reads a receipt with the category AI picked, ignoring ids that are not expense categories', () => {
    const receipt = { ...base, kind: 'receipt' as const, reference: null, sender: null, receiver: null, merchant: ' 7-Eleven ', category_id: 1 }
    expect(draftFromReading(receipt, ctx)).toMatchObject({ mode: 'expense', isSlip: false, merchant: '7-Eleven', categoryId: 1, amount: 500 })
    expect(draftFromReading({ ...receipt, category_id: 10 }, ctx).categoryId).toBeUndefined()
  })

  it('drops values it cannot trust', () => {
    const d = draftFromReading({ ...base, kind: 'receipt', amount: -3, date: '20/11/2569', sender: null, receiver: null }, ctx)
    expect(d.amount).toBeUndefined()
    expect(d.date).toBeUndefined()
    expect(d.sure).toEqual({ mode: true, amount: false, date: false })
  })
})
