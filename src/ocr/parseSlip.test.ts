import { describe, expect, it } from 'vitest'
import { parseSlip } from './parseSlip'

const TODAY = new Date(2026, 10, 30)

describe('parseSlip', () => {
  it('reads a bank transfer slip without from/to labels', () => {
    const text = `
      โอนเงินสำเร็จ
      30 พ.ย. 69 14:32 น.
      นาย สมชาย ใจดี
      ธ.กสิกรไทย
      xxx-x-x1234-x
      นางสาว สมหญิง รักดี
      ธ.ไทยพาณิชย์
      xxx-x-x5678-x
      เลขที่รายการ:
      015334142532ATF09876
      จำนวน:
      500.00 บาท
      ค่าธรรมเนียม:
      0.00 บาท
    `
    const s = parseSlip(text, TODAY)
    expect(s.isSlip).toBe(true)
    expect(s.amount).toBe(500)
    expect(s.fee).toBeUndefined()
    expect(s.date).toBe('2026-11-30')
    expect(s.ref).toBe('015334142532ATF09876')
    expect(s.from).toMatchObject({ bank: 'กสิกรไทย', digits: '1234' })
    expect(s.from?.name).toContain('สมชาย')
    expect(s.to).toMatchObject({ bank: 'ไทยพาณิชย์', digits: '5678' })
    expect(s.topUp).toBe(false)
  })

  it('reads a labelled top-up slip with a fee', () => {
    const text = `
      เติมเงินสำเร็จ
      30 พ.ย. 2569 - 09:15
      รหัสอ้างอิง: 202511300915123456
      จาก
      นาย สมชาย ใจดี
      xxx-xxx123-4
      ไปยัง
      TrueMoney Wallet
      นาย สมชาย ใจดี
      xxx-xxx-5678
      จำนวนเงิน
      1,000.00
      ค่าธรรมเนียม 10.00 บาท
    `
    const s = parseSlip(text, TODAY)
    expect(s.isSlip).toBe(true)
    expect(s.amount).toBe(1000)
    expect(s.fee).toBe(10)
    expect(s.ref).toBe('202511300915123456')
    expect(s.from?.digits).toBe('1234')
    expect(s.to).toMatchObject({ bank: 'TrueMoney Wallet', digits: '5678' })
    expect(s.topUp).toBe(true)
  })

  it('reads an English incoming transfer slip', () => {
    const text = `
      Transfer Successful
      30 Nov 2026 18:05
      From
      MR. JOHN SMITH
      Bangkok Bank
      xxx-x-x9876-x
      To
      นาย สมชาย ใจดี
      KBank
      xxx-x-x1234-x
      Amount 2,500.00 THB
      Ref. No: 0123ABCD4567
    `
    const s = parseSlip(text, TODAY)
    expect(s.isSlip).toBe(true)
    expect(s.amount).toBe(2500)
    expect(s.ref).toBe('0123ABCD4567')
    expect(s.from).toMatchObject({ name: 'MR. JOHN SMITH', bank: 'กรุงเทพ', digits: '9876' })
    expect(s.to).toMatchObject({ bank: 'กสิกรไทย', digits: '1234' })
  })

  it('does not treat a shop receipt as a slip', () => {
    const text = `THE GOOD KITCHEN\nTel 02-123-4567\nPad Thai 120.00\nTOTAL 120.00\nCash 200.00`
    expect(parseSlip(text, TODAY).isSlip).toBe(false)
  })
})
