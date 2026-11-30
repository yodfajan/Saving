import { describe, expect, it } from 'vitest'
import { normalizeYear, parseReceipt } from './parseReceipt'

const TODAY = new Date(2026, 10, 30) // 30 Nov 2026

describe('parseReceipt', () => {
  it('reads a Thai convenience store receipt (spaced Thai glyphs, BE date)', () => {
    const text = `
      เซเว่น อีเลฟเว่น
      สาขา 01234
      TAX#0107542000011 (VAT Included)
      ใบเสร็จรับเงิน/ใบกำกับภาษีอย่างย่อ
      นมสด 1 2 . 0 0
      ขนมปัง 25.00
      น้ำดื่ม 10.00
      ย อ ด สุ ท ธิ 3 ชิ้น 47.00
      เงินสด 100.00
      เงินทอน 53.00
      28/11/69 14:32 POS#12
    `
    const r = parseReceipt(text, TODAY)
    expect(r.amount).toBe(47)
    expect(r.confidence.amount).toBe('high')
    expect(r.date).toBe('2026-11-28')
    expect(r.merchant).toBe('เซเว่นอีเลฟเว่น')
  })

  it('reads an English restaurant bill and skips subtotal, VAT, cash and change', () => {
    const text = `
      THE GOOD KITCHEN
      123 Sukhumvit Rd, Bangkok
      Tel 02-123-4567
      Date: 15 Nov 2026
      Pad Thai          120.00
      Green Curry       150.00
      Subtotal          270.00
      Service 10%        27.00
      VAT 7%             20.79
      GRAND TOTAL     1,317.79
      Cash            1,500.00
      Change            182.21
    `
    const r = parseReceipt(text, TODAY)
    expect(r.amount).toBe(1317.79)
    expect(r.date).toBe('2026-11-15')
    expect(r.merchant).toBe('THE GOOD KITCHEN')
  })

  it('handles Thai month names and the Buddhist year', () => {
    const text = `ร้านกาแฟดี\nวันที่ 3 พ.ย. 2569\nรวมทั้งสิ้น 85.00`
    const r = parseReceipt(text, TODAY)
    expect(r.amount).toBe(85)
    expect(r.date).toBe('2026-11-03')
  })

  it('takes the amount from the next line when the label stands alone', () => {
    const text = `Shop\nTOTAL\n250.50\n2026-10-01`
    const r = parseReceipt(text, TODAY)
    expect(r.amount).toBe(250.5)
    expect(r.date).toBe('2026-10-01')
  })

  it('falls back to the largest decimal amount with low confidence', () => {
    const r = parseReceipt(`Some Store\nitem a 30.00\nitem b 99.50`, TODAY)
    expect(r.amount).toBe(99.5)
    expect(r.confidence.amount).toBe('low')
  })

  it('does not treat a VAT-only line as the total', () => {
    const r = parseReceipt(`Shop\nยอดรวม 107.00\nภาษีมูลค่าเพิ่ม 7.00`, TODAY)
    expect(r.amount).toBe(107)
  })

  it('returns nothing for empty text', () => {
    const r = parseReceipt('', TODAY)
    expect(r.amount).toBeUndefined()
    expect(r.confidence).toEqual({ amount: 'none', date: 'none', merchant: 'none' })
  })
})

describe('normalizeYear', () => {
  it('converts BE and 2-digit years', () => {
    expect(normalizeYear(2569, 2026)).toBe(2026)
    expect(normalizeYear(69, 2026)).toBe(2026)
    expect(normalizeYear(26, 2026)).toBe(2026)
    expect(normalizeYear(2025, 2026)).toBe(2025)
  })
})
