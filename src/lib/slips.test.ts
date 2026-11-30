import { describe, expect, it } from 'vitest'
import type { Account, Category } from '../db/db'
import { buildDraft, nameMatches, samePerson } from './slips'

const TODAY = new Date(2026, 10, 30)
const acc = (id: number, name: string, kind: Account['kind'], slipDigits?: string): Account => ({
  id,
  name,
  kind,
  slipDigits,
  openingBalance: 0,
  color: '#000',
  createdAt: id,
})
const accounts = [acc(1, 'เงินสด / Cash', 'cash'), acc(2, 'กสิกรไทย', 'bank', '1234'), acc(3, 'TrueMoney Wallet', 'ewallet')]
const categories: Category[] = [
  { id: 10, type: 'expense', nameTh: 'อาหาร', nameEn: 'Food', icon: '', color: '' },
  { id: 11, type: 'expense', nameTh: 'อื่นๆ', nameEn: 'Other', icon: '', color: '' },
  { id: 20, type: 'income', nameTh: 'อื่นๆ', nameEn: 'Other', icon: '', color: '' },
]
const ctx = (ownerNames: string[] = []) => ({ accounts, categories, ownerNames, today: TODAY })

const outgoing = `โอนเงินสำเร็จ
30 พ.ย. 69 14:32 น.
นาย สมชาย ใจดี
ธ.กสิกรไทย
xxx-x-x1234-x
นางสาว สมหญิง รักดี
ธ.ไทยพาณิชย์
xxx-x-x5678-x
เลขที่รายการ: 015334142532ATF09876
จำนวน: 500.00 บาท`

const incoming = `Transfer Successful
30 Nov 2026 18:05
From
MR. JOHN SMITH
Bangkok Bank
xxx-x-x9876-x
To
นาย สมชาย ใ
KBank
xxx-x-x1234-x
Amount 2,500.00 THB
Ref. No: 0123ABCD4567`

const topUp = `เติมเงินสำเร็จ
30 พ.ย. 2569 09:15
รหัสอ้างอิง: 202511300915123456
จาก
นาย สมชาย ใจดี
ธ.กสิกรไทย xxx-x-x1234-x
ไปยัง
TrueMoney Wallet
จำนวนเงิน 1,000.00
ค่าธรรมเนียม 10.00 บาท`

describe('nameMatches', () => {
  it('ignores titles and a cut-off surname', () => {
    expect(nameMatches('นาย สมชาย ใ', 'สมชาย ใจดี')).toBe(true)
    expect(nameMatches('MR. SOMCHAI JAIDEE', 'somchai jaidee')).toBe(true)
    expect(nameMatches('นางสาว สมหญิง รักดี', 'สมชาย ใจดี')).toBe(false)
  })
})

describe('buildDraft', () => {
  it('outgoing slip from my account becomes an expense', () => {
    const d = buildDraft(outgoing, ctx(['สมชาย ใจดี']))
    expect(d).toMatchObject({ mode: 'expense', amount: 500, accountId: 2, categoryId: 11, date: '2026-11-30', slipRef: '015334142532ATF09876' })
    expect(d.merchant).toContain('สมหญิง')
    expect(d.sure.mode).toBe(true)
  })

  it('works without my name by using the slip digits', () => {
    expect(buildDraft(outgoing, ctx())).toMatchObject({ mode: 'expense', accountId: 2 })
  })

  it('incoming slip to my account becomes income', () => {
    const d = buildDraft(incoming, ctx(['สมชาย ใจดี']))
    expect(d).toMatchObject({ mode: 'income', amount: 2500, accountId: 2, categoryId: 20, merchant: 'MR. JOHN SMITH' })
    expect(d.sure.mode).toBe(true)
  })

  it('top-up into my e-wallet becomes a transfer with its fee', () => {
    const d = buildDraft(topUp, ctx(['สมชาย ใจดี']))
    expect(d).toMatchObject({ mode: 'transfer', amount: 1000, fee: 10, fromAccountId: 2, toAccountId: 3 })
    expect(d.sure.mode).toBe(true)
  })

  it('handles real OCR noise: split sara am, ก read as ค, x read as % and ๐', () => {
    const ocr =
      'เติมเงินสําเร็จ\n\n29 พ.ย. 2569 09:15\n\nรหัสอ้างอิง: 202511290915123456\nจาก\n\nนาย สมชาย ใจดี\n\n' +
      'ธ.คสิกรไทย 0๐-%-%1234-%\nไปยัง\n\nTrueMoney Wallet\n\nจํานวนเงิน\n\n200.00\n\nค่าธรรมเนียม 5.00 บาท'
    for (const owners of [[], ['สมชาย ใจดี']]) {
      const d = buildDraft(ocr, ctx(owners))
      expect(d).toMatchObject({ mode: 'transfer', amount: 200, fee: 5, fromAccountId: 2, toAccountId: 3, date: '2026-11-29' })
      expect(d.sure.mode).toBe(true)
    }
  })

  it('a top-up from an unknown account is a transfer but asks to check', () => {
    const d = buildDraft('เติมเงินสำเร็จ\nรหัสอ้างอิง: 99887766554433\nไปยัง\nTrueMoney Wallet\nจำนวนเงิน 100.00', ctx())
    expect(d).toMatchObject({ mode: 'transfer', toAccountId: 3 })
    expect(d.sure.mode).toBe(false)
  })

  it('recognises own transfers without any accounts set up', () => {
    const none = { accounts: [], categories, ownerNames: ['สมชาย ใจดี'], today: TODAY }
    // Top-up into an e-wallet from my own bank
    expect(buildDraft(topUp, none)).toMatchObject({ mode: 'transfer', fee: 10 })
    expect(buildDraft(topUp, none).sure.mode).toBe(true)
    // My name on both sides, same bank
    const own = `โอนเงินสำเร็จ\nนาย สมชาย ใจดี\nธ.กสิกรไทย xxx-x-x1234-x\nนาย สมชาย ใจดี\nธ.กสิกรไทย xxx-x-x9999-x\nเลขที่รายการ: 1234567890AB\nจำนวน: 2,000.00 บาท`
    expect(buildDraft(own, none)).toMatchObject({ mode: 'transfer', amount: 2000 })
    // Paying someone else is still an expense
    expect(buildDraft(outgoing, none)).toMatchObject({ mode: 'expense', amount: 500 })
  })

  it('a transfer to my other bank is not income or expense, even before my name is set', () => {
    const none = { accounts: [], categories, ownerNames: [], today: TODAY }
    const otherBank = `โอนเงินสำเร็จ\n30 พ.ย. 69 10:00 น.\nนาย สมชาย ใจดี\nธ.กสิกรไทย\nxxx-x-x1234-x\nนาย สมชาย ใ\nธ.ไทยพาณิชย์\nxxx-x-x7777-x\nเลขที่รายการ: 015334999999ATF01111\nจำนวน: 3,000.00 บาท`
    const d = buildDraft(otherBank, none)
    expect(d).toMatchObject({ mode: 'transfer', amount: 3000 })
    // Surname cut short on one side: treated as own, but flagged to check
    expect(d.sure.mode).toBe(false)
    const exact = otherBank.replace('นาย สมชาย ใ\n', 'นาย สมชาย ใจดี\n')
    expect(buildDraft(exact, none).sure.mode).toBe(true)
    // When my name is set and the sender is someone else, it is not my own transfer
    expect(buildDraft(otherBank, { ...none, ownerNames: ['สมหญิง รักดี'] }).mode).not.toBe('transfer')
    // Paying a different person is still an expense
    expect(buildDraft(outgoing, none).mode).toBe('expense')
  })

  it('compares names for the same person', () => {
    expect(samePerson('นาย สมชาย ใจดี', 'สมชาย ใจดี')).toBe('exact')
    expect(samePerson('นาย สมชาย ใจดี', 'นาย สมชาย ใ')).toBe('likely')
    expect(samePerson('นาย สมชาย ใจดี', 'นางสาว สมหญิง รักดี')).toBe('no')
    // A first name alone is not enough
    expect(samePerson('สมชาย', 'สมชาย')).toBe('no')
  })

  it('falls back to a receipt draft for shop receipts', () => {
    const d = buildDraft('Coffee Shop\nTOTAL 85.00\n2026-11-29', ctx())
    expect(d).toMatchObject({ mode: 'expense', isSlip: false, amount: 85, date: '2026-11-29' })
  })
})
