import type { Lang } from '../i18n/I18nProvider'
import type { Category } from '../db/db'

const locale = (lang: Lang) => (lang === 'th' ? 'th-TH' : 'en-GB')

export function formatTHB(n: number, lang: Lang, opts: { sign?: boolean; compact?: boolean } = {}) {
  const abs = Math.abs(n)
  const body = new Intl.NumberFormat(locale(lang), {
    minimumFractionDigits: opts.compact ? 0 : 2,
    maximumFractionDigits: opts.compact ? 1 : 2,
    notation: opts.compact && abs >= 10000 ? 'compact' : 'standard',
  }).format(abs)
  const sign = n < 0 ? '-' : opts.sign && n > 0 ? '+' : ''
  return `${sign}฿${body}`
}

/** Local date as YYYY-MM-DD */
export function todayISO(d = new Date()) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function parseISODate(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

export function formatDate(iso: string, lang: Lang, style: 'short' | 'long' = 'short') {
  return new Intl.DateTimeFormat(locale(lang), {
    day: 'numeric',
    month: style === 'long' ? 'long' : 'short',
    year: style === 'long' ? 'numeric' : '2-digit',
  }).format(parseISODate(iso))
}

export function formatDayHeader(iso: string, lang: Lang) {
  return new Intl.DateTimeFormat(locale(lang), { weekday: 'short', day: 'numeric', month: 'short' }).format(
    parseISODate(iso),
  )
}

/** month = YYYY-MM */
export function formatMonth(month: string, lang: Lang, style: 'long' | 'short' = 'long') {
  return new Intl.DateTimeFormat(locale(lang), {
    month: style,
    year: style === 'long' ? 'numeric' : undefined,
  }).format(parseISODate(`${month}-01`))
}

export function categoryName(c: Category | undefined, lang: Lang) {
  if (!c) return '-'
  return lang === 'th' ? c.nameTh : c.nameEn
}

export function round2(n: number) {
  return Math.round(n * 100) / 100
}
