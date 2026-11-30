/**
 * Turns raw OCR text from a Thai or English receipt into form fields.
 * Pure function: no DOM, unit tested in parseReceipt.test.ts.
 */

export type Confidence = 'high' | 'low' | 'none'

export interface ParsedReceipt {
  amount?: number
  /** YYYY-MM-DD */
  date?: string
  merchant?: string
  confidence: { amount: Confidence; date: Confidence; merchant: Confidence }
}

const THAI = '฀-๿'

/** Tesseract often puts spaces between Thai glyphs and around decimal points. */
export function normalizeLine(line: string) {
  return line
    // OCR often splits sara am (ำ) into nikhahit + sara aa (ํา)
    .replace(/ํ\s*า/g, 'ำ')
    .replace(new RegExp(`([${THAI}])\\s+(?=[${THAI}])`, 'g'), '$1')
    .replace(/(\d)\s*([.,])\s*(\d)/g, '$1$2$3')
    .replace(/[|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

// Lower index = stronger signal that the line holds the final total.
const TOTAL_PATTERNS: RegExp[][] = [
  [/รวมทั้งสิ้น/, /ยอดสุทธิ/, /ยอดชำระ/, /ยอดที่ต้องชำระ/, /grand\s*total/i, /net\s*total/i, /total\s*amount/i, /amount\s*due/i, /total\s*due/i, /total\s*payable/i],
  [/ยอดรวม/, /สุทธิ/, /\btotal\b/i, /\bnet\b/i],
  [/รวม/],
]

/** Lines that carry money but never the amount spent. */
const NOT_SPENT = [
  /เงินสด|cash|รับเงิน|รับมา|tender|received|paid/i,
  /เงินทอน|ทอน|change/i,
  /ส่วนลด|discount|ประหยัด|saving/i,
]

const NOT_TOTAL = [
  ...NOT_SPENT,
  /sub\s*-?\s*total/i,
  /ก่อน/, // ยอดรวมก่อนภาษี, ก่อนส่วนลด
  /before/i,
  /ราคาสินค้า|items?\b|qty|quantity/i,
]

const VAT = /vat|ภาษี/i
const VAT_INCLUDED = /incl|รวมภาษี|รวม\s*vat/i

const MONEY_RE = /\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?/g

interface Num {
  value: number
  hasDecimals: boolean
}

function numbersIn(line: string): Num[] {
  const out: Num[] = []
  for (const m of line.matchAll(MONEY_RE)) {
    const raw = m[0]
    const value = Number(raw.replace(/,/g, ''))
    if (Number.isFinite(value)) out.push({ value, hasDecimals: /\.\d{2}$/.test(raw) })
  }
  return out
}

/** Picks the money value on a total line: prefer the last value with 2 decimals. */
function amountOnLine(line: string): number | undefined {
  const nums = numbersIn(line)
  const withDec = nums.filter((n) => n.hasDecimals)
  if (withDec.length) return withDec[withDec.length - 1].value
  if (nums.length && !/ชิ้น|รายการ|pcs/i.test(line)) {
    const last = nums[nums.length - 1].value
    // A bare integer like "120.-" is plausible money; ignore huge IDs.
    if (last > 0 && last < 1_000_000) return last
  }
  return undefined
}

function findAmount(lines: string[]): { amount?: number; confidence: Confidence } {
  let best: { rank: number; amount: number } | undefined
  lines.forEach((line, i) => {
    const rank = TOTAL_PATTERNS.findIndex((group) => group.some((re) => re.test(line)))
    if (rank < 0) return
    if (rank > 0 && NOT_TOTAL.some((re) => re.test(line))) return
    if (rank > 0 && VAT.test(line) && !VAT_INCLUDED.test(line)) return
    // Amount may sit on the next line when the label stands alone.
    let amount = amountOnLine(line)
    if (amount === undefined && lines[i + 1] && !/[a-zA-Z฀-๿]{3,}/.test(lines[i + 1])) {
      amount = amountOnLine(lines[i + 1])
    }
    if (amount === undefined || amount <= 0) return
    if (!best || rank < best.rank || (rank === best.rank && amount > best.amount)) best = { rank, amount }
  })
  if (best) return { amount: best.amount, confidence: best.rank <= 1 ? 'high' : 'low' }

  // Fallback: largest 2-decimal value on a line that is not cash/change/phone.
  let max: number | undefined
  for (const line of lines) {
    if (NOT_SPENT.some((re) => re.test(line)) || /tel|โทร|tax|เลข/i.test(line)) continue
    for (const n of numbersIn(line)) {
      if (n.hasDecimals && n.value < 1_000_000 && (max === undefined || n.value > max)) max = n.value
    }
  }
  return max === undefined ? { confidence: 'none' } : { amount: max, confidence: 'low' }
}

const THAI_MONTHS: [RegExp, number][] = [
  [/มกรา|ม\.ค/, 1],
  [/กุมภา|ก\.พ/, 2],
  [/มีนา|มี\.ค/, 3],
  [/เมษา|เม\.ย/, 4],
  [/พฤษภา|พ\.ค/, 5],
  [/มิถุนา|มิ\.ย/, 6],
  [/กรกฎา|ก\.ค/, 7],
  [/สิงหา|ส\.ค/, 8],
  [/กันยา|ก\.ย/, 9],
  [/ตุลา|ต\.ค/, 10],
  [/พฤศจิกา|พ\.ย/, 11],
  [/ธันวา|ธ\.ค/, 12],
]
const EN_MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

/** Converts a 2 or 4 digit year (AD or Thai Buddhist Era) to AD. */
export function normalizeYear(y: number, currentYear: number) {
  if (y >= 2400) return y - 543
  if (y >= 1900) return y
  // 2-digit: decide between BE (25yy) and AD (20yy) by which is closer to now.
  const be = 2500 + y - 543
  const ad = 2000 + y
  return Math.abs(be - currentYear) < Math.abs(ad - currentYear) ? be : ad
}

function validDate(y: number, m: number, d: number) {
  if (m < 1 || m > 12 || d < 1 || d > 31) return false
  const dt = new Date(y, m - 1, d)
  return dt.getMonth() === m - 1 && dt.getDate() === d
}

const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`

export function findDate(lines: string[], today: Date): { date?: string; confidence: Confidence } {
  const cy = today.getFullYear()
  const candidates: string[] = []
  for (const line of lines) {
    // 2026-11-30
    for (const m of line.matchAll(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/g)) {
      const y = normalizeYear(+m[1], cy)
      if (validDate(y, +m[2], +m[3])) candidates.push(iso(y, +m[2], +m[3]))
    }
    // 30/11/2026, 30-11-69, 30.11.26
    for (const m of line.matchAll(/(?<!\d)(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?!\d)/g)) {
      let d = +m[1]
      let mo = +m[2]
      const y = normalizeYear(+m[3], cy)
      if (mo > 12 && d <= 12) [d, mo] = [mo, d] // US style
      if (validDate(y, mo, d)) candidates.push(iso(y, mo, d))
    }
    // 30 พ.ย. 2569 / 30 พฤศจิกายน 69
    for (const m of line.matchAll(new RegExp(`(\\d{1,2})\\s*([${THAI}.]+)\\s*(\\d{4}|\\d{2})(?!\\d)`, 'g'))) {
      const month = THAI_MONTHS.find(([re]) => re.test(m[2]))?.[1]
      const y = normalizeYear(+m[3], cy)
      if (month && validDate(y, month, +m[1])) candidates.push(iso(y, month, +m[1]))
    }
    // 30 Nov 2026 / Nov 30, 2026
    for (const m of line.matchAll(/(\d{1,2})\s*([a-z]{3})[a-z]*\.?,?\s*(\d{4}|\d{2})(?!\d)/gi)) {
      const mi = EN_MONTHS.indexOf(m[2].toLowerCase()) + 1
      const y = normalizeYear(+m[3], cy)
      if (mi && validDate(y, mi, +m[1])) candidates.push(iso(y, mi, +m[1]))
    }
    for (const m of line.matchAll(/([a-z]{3})[a-z]*\.?\s*(\d{1,2}),?\s*(\d{4})/gi)) {
      const mi = EN_MONTHS.indexOf(m[1].toLowerCase()) + 1
      const y = normalizeYear(+m[3], cy)
      if (mi && validDate(y, mi, +m[2])) candidates.push(iso(y, mi, +m[2]))
    }
  }
  // Prefer a date that is not in the future and not absurdly old.
  const todayIso = iso(cy, today.getMonth() + 1, today.getDate())
  const minIso = iso(cy - 5, 1, 1)
  const plausible = candidates.find((c) => c <= todayIso && c >= minIso)
  if (plausible) return { date: plausible, confidence: 'high' }
  if (candidates.length) return { date: candidates[0], confidence: 'low' }
  return { confidence: 'none' }
}

const NOT_MERCHANT =
  /tax|เลขประจำตัว|ผู้เสียภาษี|ใบเสร็จ|ใบกำกับ|receipt|invoice|tel|โทร|fax|pos|เลขที่|สาขา\s*\d|branch\s*\d|www\.|http|@|วันที่|date|time|เวลา|cashier|พนักงาน/i

function findMerchant(lines: string[]): { merchant?: string; confidence: Confidence } {
  for (const raw of lines.slice(0, 8)) {
    const line = raw.replace(/[*=_~#<>{}[\]]+/g, ' ').replace(/\s+/g, ' ').trim()
    if (line.length < 3 || NOT_MERCHANT.test(line)) continue
    const letters = (line.match(new RegExp(`[A-Za-z${THAI}]`, 'g')) ?? []).length
    if (letters < 3 || letters / line.replace(/\s/g, '').length < 0.6) continue
    return { merchant: line.slice(0, 60), confidence: 'low' }
  }
  return { confidence: 'none' }
}

export function parseReceipt(text: string, today = new Date()): ParsedReceipt {
  const lines = text
    .split(/\r?\n/)
    .map(normalizeLine)
    .filter(Boolean)
  const a = findAmount(lines)
  const d = findDate(lines, today)
  const m = findMerchant(lines)
  return {
    amount: a.amount,
    date: d.date,
    merchant: m.merchant,
    confidence: { amount: a.confidence, date: d.confidence, merchant: m.confidence },
  }
}
