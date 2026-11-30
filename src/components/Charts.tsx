import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Category } from '../db/db'
import { OTHER_COLOR } from '../db/seed'
import { useI18n } from '../i18n/I18nProvider'
import { categoryName, formatMonth, formatTHB } from '../lib/format'

interface TrendRow {
  month: string
  income: number
  expense: number
}

export function TrendChart({ data }: { data: TrendRow[] }) {
  const { t, lang } = useI18n()
  const [asTable, setAsTable] = useState(false)
  const rows = data.map((d) => ({ ...d, label: formatMonth(d.month, lang, 'short') }))

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2 text-xs text-ink-2">
        <div className="flex gap-3">
          <LegendDot color="var(--income)" label={t('income')} />
          <LegendDot color="var(--expense)" label={t('expense')} />
        </div>
        <button type="button" className="text-brand underline-offset-2 hover:underline" onClick={() => setAsTable((v) => !v)}>
          {asTable ? t('dash_chart') : t('dash_table')}
        </button>
      </div>
      {asTable ? (
        <table className="tabular w-full text-sm">
          <thead className="text-xs text-muted">
            <tr>
              <th className="py-1 text-left font-medium">{t('month')}</th>
              <th className="py-1 text-right font-medium">{t('income')}</th>
              <th className="py-1 text-right font-medium">{t('expense')}</th>
              <th className="py-1 text-right font-medium">{t('net')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.month} className="border-t border-line">
                <td className="py-1.5">{formatMonth(r.month, lang)}</td>
                <td className="py-1.5 text-right">{formatTHB(r.income, lang)}</td>
                <td className="py-1.5 text-right">{formatTHB(r.expense, lang)}</td>
                <td className="py-1.5 text-right">{formatTHB(r.income - r.expense, lang)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="h-52">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} barGap={2} barCategoryGap="28%" margin={{ top: 4, right: 0, bottom: 0, left: -8 }}>
              <CartesianGrid vertical={false} stroke="var(--grid)" />
              <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: 'var(--axis)' }} tick={{ fill: 'var(--muted)', fontSize: 11 }} />
              <YAxis
                width={48}
                tickLine={false}
                axisLine={false}
                tick={{ fill: 'var(--muted)', fontSize: 11 }}
                tickFormatter={(v: number) => formatTHB(v, lang, { compact: true }).replace('฿', '')}
              />
              <Tooltip
                cursor={{ fill: 'var(--surface-2)' }}
                contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 12, fontSize: 12 }}
                labelStyle={{ color: 'var(--ink)', fontWeight: 600 }}
                itemStyle={{ color: 'var(--ink-2)' }}
                formatter={(v: number, name: string) => [formatTHB(v, lang), name === 'income' ? t('income') : t('expense')]}
              />
              <Bar dataKey="income" fill="var(--income)" radius={[4, 4, 0, 0]} maxBarSize={22} />
              <Bar dataKey="expense" fill="var(--expense)" radius={[4, 4, 0, 0]} maxBarSize={22} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  )
}

const MAX_SLICES = 7

export function CategoryDonut({ data, categories }: { data: { categoryId: number; total: number }[]; categories: Map<number, Category> }) {
  const { lang } = useI18n()
  const total = data.reduce((s, d) => s + d.total, 0)
  let slices = data.map((d) => {
    const c = categories.get(d.categoryId)
    return { key: String(d.categoryId), name: `${c?.icon ?? ''} ${categoryName(c, lang)}`, value: d.total, color: c?.color ?? OTHER_COLOR }
  })
  if (slices.length > MAX_SLICES) {
    const rest = slices.slice(MAX_SLICES - 1)
    slices = [
      ...slices.slice(0, MAX_SLICES - 1),
      { key: 'rest', name: lang === 'th' ? 'อื่นๆ (รวม)' : 'Other (combined)', value: rest.reduce((s, r) => s + r.value, 0), color: OTHER_COLOR },
    ]
  }

  return (
    <div className="flex items-center gap-4">
      <div className="h-36 w-36 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={slices} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="100%" stroke="var(--surface)" strokeWidth={slices.length > 1 ? 2 : 0} isAnimationActive={false}>
              {slices.map((s) => (
                <Cell key={s.key} fill={s.color} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 12, fontSize: 12 }}
              itemStyle={{ color: 'var(--ink)' }}
              formatter={(v: number) => formatTHB(v, lang)}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="min-w-0 flex-1 space-y-1.5 text-sm">
        {slices.map((s) => (
          <li key={s.key} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color }} aria-hidden />
            <span className="min-w-0 flex-1 truncate text-ink-2">{s.name}</span>
            <span className="tabular text-ink">{Math.round((s.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="h-2.5 w-2.5 rounded-sm" style={{ background: color }} aria-hidden />
      {label}
    </span>
  )
}
