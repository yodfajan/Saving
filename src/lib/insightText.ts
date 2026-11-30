/** Insight sentences, shared by the Analysis page and the iPhone widget summary. */
import type { Category } from '../db/db'
import type { Lang, useI18n } from '../i18n/I18nProvider'
import type { Insight } from './analysis'
import { categoryName, formatTHB } from './format'

export type TFn = ReturnType<typeof useI18n>['t']

export const pctText = (x: number) => `${Math.round(Math.abs(x) * 100)}%`
const locale = (lang: Lang) => (lang === 'th' ? 'th-TH' : 'en-GB')

// 2026-11-01 is a Sunday, so day w of that week is weekday w.
export const weekdayName = (w: number, lang: Lang, style: 'short' | 'long') =>
  new Intl.DateTimeFormat(locale(lang), { weekday: style }).format(new Date(2026, 10, 1 + w))

export function insightText(ins: Insight, t: TFn, lang: Lang, catMap: Map<number, Category>): string {
  const cat = (id: number) => categoryName(catMap.get(id), lang)
  switch (ins.kind) {
    case 'saved':
      return t('ins_saved', { pct: pctText(ins.rate), amount: formatTHB(ins.amount, lang) })
    case 'overspent':
      return t('ins_overspent', { amount: formatTHB(ins.amount, lang) })
    case 'topCategory':
      return t('ins_topCategory', { cat: cat(ins.categoryId), pct: pctText(ins.share) })
    case 'categoryChange':
      return t(ins.change > 0 ? 'ins_categoryUp' : 'ins_categoryDown', {
        cat: cat(ins.categoryId),
        pct: pctText(ins.change),
        amount: formatTHB(Math.abs(ins.diff), lang),
      })
    case 'weekday':
      return t('ins_weekday', { day: weekdayName(ins.weekday, lang, 'long') })
    case 'fees':
      return t('ins_fees', { amount: formatTHB(ins.amount, lang) })
  }
}
