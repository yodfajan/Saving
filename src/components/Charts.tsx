import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useI18n, type Lang } from '../i18n/I18nProvider'
import { formatMonth, formatTHB } from '../lib/format'
import { linkCls } from './ui'

interface TrendRow {
  month: string
  income: number
  expense: number
}

/** Same compact format for every axis tick (1.5K, 28K, 1.2M), never mixed with full numbers. */
function axisNumber(v: number, lang: Lang) {
  return new Intl.NumberFormat(lang === 'th' ? 'th-TH' : 'en-GB', { notation: 'compact', maximumFractionDigits: 1 }).format(v)
}

const tick = { fill: 'var(--muted)', fontSize: 12 }
const tooltipStyle = {
  contentStyle: { background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 12, fontSize: 13 },
  labelStyle: { color: 'var(--ink)', fontWeight: 600 },
  itemStyle: { color: 'var(--ink-2)' },
}

export function TrendChart({ data }: { data: TrendRow[] }) {
  const { t, lang } = useI18n()
  const [asTable, setAsTable] = useState(false)
  const spansYears = new Set(data.map((d) => d.month.slice(0, 4))).size > 1 && data.length > 6
  const rows = data.map((d) => ({
    ...d,
    label: spansYears && d.month.endsWith('-01') ? formatMonth(d.month, lang) : formatMonth(d.month, lang, 'short'),
  }))

  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2 text-caption text-ink-2">
        <div className="flex gap-3">
          <LegendDot color="var(--income)" label={t('income')} />
          <LegendDot color="var(--expense)" label={t('expense')} />
        </div>
        <button type="button" className={linkCls} onClick={() => setAsTable((v) => !v)}>
          {asTable ? t('dash_chart') : t('dash_table')}
        </button>
      </div>
      {asTable ? (
        <table className="tabular w-full text-label">
          <thead className="text-caption text-muted">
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
                <td className="py-2">{formatMonth(r.month, lang)}</td>
                <td className="py-2 text-right">{formatTHB(r.income, lang)}</td>
                <td className="py-2 text-right">{formatTHB(r.expense, lang)}</td>
                <td className="py-2 text-right">{formatTHB(r.income - r.expense, lang)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="h-52">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} barGap={2} barCategoryGap="28%" margin={{ top: 4, right: 0, bottom: 0, left: -12 }}>
              <CartesianGrid vertical={false} stroke="var(--grid)" />
              <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: 'var(--axis)' }} tick={tick} />
              <YAxis width={48} tickLine={false} axisLine={false} tick={tick} tickFormatter={(v: number) => axisNumber(v, lang)} />
              <Tooltip
                cursor={{ fill: 'var(--surface-2)' }}
                {...tooltipStyle}
                formatter={(v: number, name: string) => [formatTHB(v, lang), name === 'income' ? t('income') : t('expense')]}
              />
              <Bar dataKey="income" fill="var(--income)" radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
              <Bar dataKey="expense" fill="var(--expense)" radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  )
}

/** One series of bars (title outside names it, so no legend). */
export function SimpleBarChart({
  data,
  color = 'var(--expense)',
  height = 160,
  highlight,
  columns,
}: {
  data: { label: string; value: number; tooltipLabel?: string }[]
  color?: string
  height?: number
  /** Index of a bar to emphasise (others are drawn lighter) */
  highlight?: number
  /** Header labels for the table view: [row label, value] */
  columns: [string, string]
}) {
  const { t, lang } = useI18n()
  const [asTable, setAsTable] = useState(false)
  return (
    <div>
      <div className="-mt-1 mb-1 flex justify-end">
        <button type="button" className={linkCls} onClick={() => setAsTable((v) => !v)}>
          {asTable ? t('dash_chart') : t('dash_table')}
        </button>
      </div>
      {asTable ? (
        <table className="tabular w-full text-label">
          <thead className="text-caption text-muted">
            <tr>
              <th className="py-1 text-left font-medium">{columns[0]}</th>
              <th className="py-1 text-right font-medium">{columns[1]}</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d, i) => (
              <tr key={i} className={`border-t border-line ${highlight === i ? 'font-semibold' : ''}`}>
                <td className="py-2">{d.tooltipLabel ?? d.label}</td>
                <td className="py-2 text-right">{formatTHB(d.value, lang)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <BarArea data={data} color={color} height={height} highlight={highlight} />
      )}
    </div>
  )
}

function BarArea({
  data,
  color,
  height,
  highlight,
}: {
  data: { label: string; value: number; tooltipLabel?: string }[]
  color: string
  height: number
  highlight?: number
}) {
  const { lang } = useI18n()
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 4, right: 0, bottom: 0, left: -12 }} barCategoryGap="20%">
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: 'var(--axis)' }} tick={tick} interval="preserveStartEnd" minTickGap={8} />
          <YAxis width={48} tickLine={false} axisLine={false} tick={tick} tickFormatter={(v: number) => axisNumber(v, lang)} />
          <Tooltip
            cursor={{ fill: 'var(--surface-2)' }}
            {...tooltipStyle}
            labelFormatter={(l: string, p) => (p?.[0]?.payload as { tooltipLabel?: string })?.tooltipLabel ?? l}
            formatter={(v: number) => [formatTHB(v, lang), '']}
            separator=""
          />
          <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false}>
            {data.map((_, i) => (
              <Cell key={i} fill={color} fillOpacity={highlight === undefined || highlight === i ? 1 : 0.45} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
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
