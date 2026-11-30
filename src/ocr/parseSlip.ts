/**
 * Reads a Thai bank / e-wallet transfer slip (e-slip) from OCR text:
 * amount, fee, date, transaction reference, sender and receiver.
 * Pure function, unit tested in parseSlip.test.ts.
 */
import { findDate, normalizeLine } from './parseReceipt'

export interface SlipParty {
  name?: string
  /** Canonical bank / wallet name, see BANKS */
  bank?: string
  /** Visible digits of the masked account or phone number, e.g. "1234" from "xxx-x-x1234-x" */
  digits?: string
}

export interface ParsedSlip {
  isSlip: boolean
  amount?: number
  fee?: number
  date?: string
  ref?: string
  from?: SlipParty
  to?: SlipParty
  /** Text says "top up" (e.g. into TrueMoney) */
  topUp: boolean
}

export const BANKS: { name: string; re: RegExp; wallet?: boolean }[] = [
  // [กค]: OCR often confuses ก and ค
  { name: 'กสิกรไทย', re: /[กค]สิกร|kbank|k\s*plus|kasikorn/i },
  { name: 'ไทยพาณิชย์', re: /ไทยพาณิชย์|\bscb\b|siam\s*commercial/i },
  { name: 'กรุงเทพ', re: /ธ(?:นาคาร|\.)\s*กรุงเทพ|bangkok\s*bank|\bbbl\b|bualuang/i },
  { name: 'กรุงไทย', re: /กรุงไทย|krungthai|\bktb\b/i },
  { name: 'กรุงศรี', re: /กรุงศรี|krungsri/i },
  { name: 'ทีทีบี', re: /ทหารไทย|ธนชาต|ทีทีบี|\bttb\b/i },
  { name: 'ออมสิน', re: /ออมสิน|\bgsb\b|mymo/i },
  { name: 'ธ.ก.ส.', re: /ธ\.\s*ก\.\s*ส|\bbaac\b/i },
  { name: 'ยูโอบี', re: /ยูโอบี|\buob\b/i },
  { name: 'ซีไอเอ็มบี', re: /ซีไอเอ็มบี|\bcimb\b/i },
  { name: 'เกียรตินาคินภัทร', re: /เกียรตินาคิน|\bkkp\b/i },
  { name: 'แลนด์ แอนด์ เฮ้าส์', re: /แลนด์\s*แอนด์\s*เฮ้าส์|lh\s*bank/i },
  { name: 'TrueMoney Wallet', re: /true\s*money|ทรูมันนี/i, wallet: true },
  { name: 'ShopeePay', re: /shopee\s*pay|ช้อปปี้เพย์/i, wallet: true },
  { name: 'Rabbit LINE Pay', re: /line\s*pay|แรบบิท/i, wallet: true },
  { name: 'เป๋าตัง', re: /เป๋าตัง|paotang|g-?wallet/i, wallet: true },
]

export function detectBank(text: string) {
  return BANKS.find((b) => b.re.test(text))?.name
}

const TITLE = /^(?:นางสาว|นาง|นาย|น\.\s*ส\.?|ด\.\s*ช\.|ด\.\s*ญ\.|mr\.?\s|mrs\.?\s|ms\.?\s|miss\s|บจก\.?|บมจ\.?|หจก\.?|บริษัท|ร้าน|company\b)/i
const FROM_LABEL = /^(?:จากบัญชี|จาก|ผู้โอน|from\b|sender\b)\s*:?\s*/i
const TO_LABEL = /^(?:ไปยังบัญชี|ไปยัง|ไปที่|ถึง|ผู้รับเงิน|ผู้รับ|to\b|receiver\b|recipient\b|payee\b)\s*:?\s*/i
const AMOUNT_LABEL = /จำนวนเงิน|จำนวน|ยอดเงิน|ยอดชำระ|ยอดโอน|amount/i
const FEE_LABEL = /ค่าธรรมเนียม|\bfee\b/i
const REF_LABEL =
  /เลขที่รายการ|รหัสอ้างอิง|รหัสรายการ|เลขที่อ้างอิง|หมายเลขอ้างอิง|เลขอ้างอิง|transaction\s*(?:id|no\.?|ref)|ref(?:erence)?\.?\s*(?:no\.?|id|number|code)?\s*:/i
const SUCCESS = /สำเร็จ|successful|completed/i
const NOT_PARTY = new RegExp(`${AMOUNT_LABEL.source}|${FEE_LABEL.source}|${REF_LABEL.source}|วันที่|เวลา|บันทึกช่วยจำ|หมายเหตุ|memo|note|สแกน|scan|ตรวจสอบ|verify`, 'i')

const MONEY_RE = /\d{1,3}(?:,\d{3})+(?:\.\d{2})?|\d+(?:\.\d{2})?/g

function moneyIn(line: string): number | undefined {
  const nums = [...line.matchAll(MONEY_RE)].map((m) => m[0])
  const dec = nums.filter((n) => /\.\d{2}$/.test(n))
  const pick = dec.length ? dec[dec.length - 1] : /บาท|thb|฿/i.test(line) ? nums[nums.length - 1] : undefined
  if (!pick) return undefined
  const v = Number(pick.replace(/,/g, ''))
  return Number.isFinite(v) && v < 100_000_000 ? v : undefined
}

/** Value on a label line, or on one of the next two lines. */
function valueAfterLabel(lines: string[], label: RegExp, exclude?: RegExp): number | undefined {
  for (let i = 0; i < lines.length; i++) {
    if (!label.test(lines[i]) || (exclude && exclude.test(lines[i]))) continue
    const rest = lines[i].replace(label, ' ')
    const same = moneyIn(rest)
    if (same !== undefined) return same
    for (const next of lines.slice(i + 1, i + 3)) {
      if (exclude?.test(next) || REF_LABEL.test(next)) break
      const v = moneyIn(next)
      if (v !== undefined) return v
    }
  }
  return undefined
}

// Mask characters as printed (x, *, •) and as OCR misreads them (%, #, ๐).
const MASK = 'xX*•%#๐'
const MASKED_RE = new RegExp(`[\\d${MASK}][\\d${MASK}\\-\\s]{5,}[\\d${MASK}]`)

function maskedDigits(line: string): string | undefined {
  const m = line.match(MASKED_RE)
  if (!m || !new RegExp(`[${MASK}]`).test(m[0])) return undefined
  const digits = m[0].replace(/\D/g, '')
  return digits.length >= 3 ? digits : undefined
}

function findRef(lines: string[]): string | undefined {
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(REF_LABEL)
    if (!m) continue
    const candidates = [lines[i].slice((m.index ?? 0) + m[0].length), lines[i + 1] ?? '']
    for (const c of candidates) {
      const token = c
        .replace(/[\s:]/g, '')
        .match(/[A-Za-z0-9]{8,}/g)
        ?.filter((t) => /\d/.test(t))
        .sort((a, b) => b.length - a.length)[0]
      if (token) return token
    }
  }
  return undefined
}

function cleanName(raw: string) {
  return raw
    .replace(FROM_LABEL, '')
    .replace(TO_LABEL, '')
    .replace(/[|*_=~<>{}[\]]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60)
}

function findParties(rows: { raw: string; norm: string }[]) {
  const parties: SlipParty[] = []
  let cur: SlipParty | undefined
  let expectName = false
  let fromIdx: number | undefined
  let toIdx: number | undefined

  const start = () => {
    cur = {}
    parties.push(cur)
    return parties.length - 1
  }

  for (const { raw, norm } of rows) {
    let text = raw
    let textNorm = norm
    if (FROM_LABEL.test(norm) && !AMOUNT_LABEL.test(norm)) {
      fromIdx = start()
      expectName = true
      text = raw.replace(FROM_LABEL, '')
      textNorm = norm.replace(FROM_LABEL, '')
      if (!textNorm) continue
    } else if (TO_LABEL.test(norm) && !AMOUNT_LABEL.test(norm)) {
      toIdx = start()
      expectName = true
      text = raw.replace(TO_LABEL, '')
      textNorm = norm.replace(TO_LABEL, '')
      if (!textNorm) continue
    }
    if (NOT_PARTY.test(textNorm) || SUCCESS.test(textNorm)) continue

    const bank = detectBank(textNorm)
    const digits = maskedDigits(textNorm)
    const letters = (textNorm.match(/[A-Za-z฀-๿]/g) ?? []).length
    const isName = TITLE.test(textNorm) || (expectName && !bank && !digits && letters >= 2)

    if (isName) {
      if (cur && !cur.name) cur.name = cleanName(text)
      else {
        start()
        cur!.name = cleanName(text)
      }
      expectName = false
    } else if (bank) {
      if (cur && !cur.bank) cur.bank = bank
      else {
        start()
        cur!.bank = bank
      }
    }
    if (digits) {
      if (!cur) start()
      if (!cur!.digits) cur!.digits = digits
    }
  }

  const fi = fromIdx ?? (toIdx === 0 ? undefined : 0)
  const from = fi !== undefined ? parties[fi] : undefined
  const to = toIdx !== undefined ? parties[toIdx] : fi !== undefined ? parties[fi + 1] : parties[1]
  return { from, to, count: parties.length }
}

export function parseSlip(text: string, today = new Date()): ParsedSlip {
  const rows = text
    .split(/\r?\n/)
    .map((raw) => ({ raw: raw.replace(/\s+/g, ' ').trim(), norm: normalizeLine(raw) }))
    .filter((r) => r.norm)
  const lines = rows.map((r) => r.norm)
  const joined = lines.join('\n')

  const ref = findRef(lines)
  const { from, to, count } = findParties(rows)
  const success = SUCCESS.test(joined)
  const isSlip = (success && (!!ref || count >= 2)) || (!!ref && count >= 2)

  let amount = valueAfterLabel(lines, AMOUNT_LABEL, FEE_LABEL)
  if (amount === undefined && isSlip) {
    // Fallback: largest amount written with "บาท"/THB or two decimals, not on a fee line.
    for (const line of lines) {
      if (FEE_LABEL.test(line) || REF_LABEL.test(line)) continue
      const v = moneyIn(line)
      if (v !== undefined && (amount === undefined || v > amount)) amount = v
    }
  }
  const fee = valueAfterLabel(lines, FEE_LABEL)

  return {
    isSlip,
    amount,
    fee: fee && fee > 0 ? fee : undefined,
    date: findDate(lines, today).date,
    ref,
    from,
    to,
    topUp: /เติมเงิน|top\s*-?\s*up/i.test(joined),
  }
}
