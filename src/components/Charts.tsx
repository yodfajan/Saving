import { useState, type ReactNode } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useI18n, type Lang } from '../i18n/I18nProvider'
import { formatMonth, formatTHB, parseISODate } from '../lib/format'
import { linkCls } from './ui'

interface TrendRow {
  month: string
  income: number
  expense: number
}

const localeOf = (lang: Lang) => (lang === 'th' ? 'th-TH' : 'en-GB')

/** Same compact format for every axis tick (1.5K, 28K, 1.2M), never mixed with full numbers. */
function axisNumber(v: number, lang: Lang) {
  return new Intl.NumberFormat(localeOf(lang), { notation: 'compact', maximumFractionDigits: 1 }).format(v)
}

const tick = { fill: 'var(--muted)', fontSize: 12 }
const tooltipStyle = {
  contentStyle: { background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 12, fontSize: 13 },
  labelStyle: { color: 'var(--ink)', fontWeight: 600 },
  itemStyle: { color: 'var(--ink-2)' },
}
const margin = { top: 6, right: 4, bottom: 0, left: -12 }

function TableToggle({ asTable, onToggle }: { asTable: boolean; onToggle: () => void }) {
  const { t } = useI18n()
  return (
    <button type="button" className={linkCls} onClick={onToggle}>
      {asTable ? t('dash_chart') : t('dash_table')}
    </button>
  )
}

function ChartHeader({ legend, asTable, onToggle }: { legend?: ReactNode; asTable: boolean; onToggle: () => void }) {
  return (
    <div className="mb-1 flex flex-wrap items-center justify-between gap-x-3 text-caption text-ink-2">
      <div className="flex flex-wrap gap-x-4">{legend}</div>
      <TableToggle asTable={asTable} onToggle={onToggle} />
    </div>
  )
}

/** Income, expense and (optionally) saved per month. Saved is a line on the same baht axis. */
export function TrendChart({ data, saved = false }: { data: TrendRow[]; saved?: boolean }) {
  const { t, lang } = useI18n()
  const [asTable, setAsTable] = useState(false)
  const spansYears = new Set(data.map((d) => d.month.slice(0, 4))).size > 1 && data.length > 6
  const rows = data.map((d) => ({
    ...d,
    saved: Math.round((d.income - d.expense) * 100) / 100,
    label: spansYears && d.month.endsWith('-01') ? formatMonth(d.month, lang) : formatMonth(d.month, lang, 'short'),
  }))
  const names: Record<string, string> = { income: t('income'), expense: t('expense'), saved: t('net') }
  const hasNegative = saved && rows.some((r) => r.saved < 0)

  return (
    <div>
      <ChartHeader
        asTable={asTable}
        onToggle={() => setAsTable((v) => !v)}
        legend={
          <>
            <LegendKey color="var(--income)" label={t('income')} />
            <LegendKey color="var(--expense)" label={t('expense')} />
            {saved && <LegendKey color="var(--brand)" label={t('net')} line />}
          </>
        }
      />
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
                <td className={`py-2 text-right ${r.saved < 0 ? 'text-bad' : ''}`}>{formatTHB(r.saved, lang)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={rows} barGap={2} barCategoryGap="24%" margin={margin}>
              <CartesianGrid vertical={false} stroke="var(--grid)" />
              <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: 'var(--axis)' }} tick={tick} interval="preserveStartEnd" minTickGap={6} />
              <YAxis width={48} tickLine={false} axisLine={false} tick={tick} tickFormatter={(v: number) => axisNumber(v, lang)} />
              {hasNegative && <ReferenceLine y={0} stroke="var(--axis)" />}
              <Tooltip
                cursor={{ fill: 'var(--surface-2)' }}
                {...tooltipStyle}
                labelFormatter={(_l: string, p) => {
                  const m = (p?.[0]?.payload as { month?: string })?.month
                  return m ? formatMonth(m, lang) : _l
                }}
                formatter={(v: number, name: string) => [formatTHB(v, lang), names[name] ?? name]}
              />
              <Bar dataKey="income" fill="var(--income)" radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
              <Bar dataKey="expense" fill="var(--expense)" radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
              {saved && (
                <Line
                  dataKey="saved"
                  stroke="var(--brand)"
                  strokeWidth={2}
                  dot={{ r: 3, fill: 'var(--brand)', stroke: 'var(--surface)', strokeWidth: 2 }}
                  activeDot={{ r: 5 }}
                  isAnimationActive={false}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  )
}

/** Income and expense for every day of a month. The legend keys turn each series on and off. */
export function DailyChart({ data }: { data: { date: string; income: number; expense: number }[] }) {
  const { t, lang } = useI18n()
  const [asTable, setAsTable] = useState(false)
  const [show, setShow] = useState({ income: true, expense: true })
  const toggle = (k: 'income' | 'expense') =>
    setShow((s) => {
      const next = { ...s, [k]: !s[k] }
      return next.income || next.expense ? next : s
    })
  const dayFmt = new Intl.DateTimeFormat(localeOf(lang), { weekday: 'short', day: 'numeric', month: 'short' })
  const rows = data.map((d) => ({ ...d, label: String(Number(d.date.slice(8, 10))), full: dayFmt.format(parseISODate(d.date)) }))
  const tableRows = rows.filter((r) => r.income || r.expense)

  return (
    <div>
      <ChartHeader
        asTable={asTable}
        onToggle={() => setAsTable((v) => !v)}
        legend={
          <>
            <LegendKey color="var(--income)" label={t('income')} pressed={show.income} onClick={() => toggle('income')} />
            <LegendKey color="var(--expense)" label={t('expense')} pressed={show.expense} onClick={() => toggle('expense')} />
          </>
        }
      />
      {asTable ? (
        tableRows.length ? (
          <table className="tabular w-full text-label">
            <thead className="text-caption text-muted">
              <tr>
                <th className="py-1 text-left font-medium">{t('form_date')}</th>
                <th className="py-1 text-right font-medium">{t('income')}</th>
                <th className="py-1 text-right font-medium">{t('expense')}</th>
              </tr>
            </thead>
            <tbody>
              {tableRows.map((r) => (
                <tr key={r.date} className="border-t border-line">
                  <td className="py-2">{r.full}</td>
                  <td className="py-2 text-right">{r.income ? formatTHB(r.income, lang) : '-'}</td>
                  <td className="py-2 text-right">{r.expense ? formatTHB(r.expense, lang) : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="py-4 text-label text-muted">{t('an_empty')}</p>
        )
      ) : (
        <div className="h-48">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} barGap={1} barCategoryGap="18%" margin={margin}>
              <CartesianGrid vertical={false} stroke="var(--grid)" />
              <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: 'var(--axis)' }} tick={tick} interval="preserveStartEnd" minTickGap={10} />
              <YAxis width={48} tickLine={false} axisLine={false} tick={tick} tickFormatter={(v: number) => axisNumber(v, lang)} />
              <Tooltip
                cursor={{ fill: 'var(--surface-2)' }}
                {...tooltipStyle}
                labelFormatter={(l: string, p) => (p?.[0]?.payload as { full?: string })?.full ?? l}
                formatter={(v: number, name: string) => [formatTHB(v, lang), name === 'income' ? t('income') : t('expense')]}
              />
              {show.income && <Bar dataKey="income" fill="var(--income)" radius={[3, 3, 0, 0]} maxBarSize={12} isAnimationActive={false} />}
              {show.expense && <Bar dataKey="expense" fill="var(--expense)" radius={[3, 3, 0, 0]} maxBarSize={12} isAnimationActive={false} />}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  )
}

/** Running spending total by day of month: this month (solid) against the month before (dashed). */
export function CumulativeChart({
  data,
  labels,
}: {
  data: { day: number; current: number | null; previous: number | null }[]
  /** [this month, previous month] */
  labels: [string, string]
}) {
  const { t, lang } = useI18n()
  const [asTable, setAsTable] = useState(false)
  const money = (v: number | null) => (v == null ? '-' : formatTHB(v, lang))
  return (
    <div>
      <ChartHeader
        asTable={asTable}
        onToggle={() => setAsTable((v) => !v)}
        legend={
          <>
            <LegendKey color="var(--brand)" label={labels[0]} line />
            <LegendKey color="var(--axis)" label={labels[1]} line dashed />
          </>
        }
      />
      {asTable ? (
        <table className="tabular w-full text-label">
          <thead className="text-caption text-muted">
            <tr>
              <th className="py-1 text-left font-medium">{t('an_dayCol')}</th>
              <th className="py-1 text-right font-medium">{labels[0]}</th>
              <th className="py-1 text-right font-medium">{labels[1]}</th>
            </tr>
          </thead>
          <tbody>
            {data.map((r) => (
              <tr key={r.day} className="border-t border-line">
                <td className="py-2">{r.day}</td>
                <td className="py-2 text-right">{money(r.current)}</td>
                <td className="py-2 text-right text-ink-2">{money(r.previous)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="h-44">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={margin}>
              <CartesianGrid vertical={false} stroke="var(--grid)" />
              <XAxis dataKey="day" tickLine={false} axisLine={{ stroke: 'var(--axis)' }} tick={tick} interval="preserveStartEnd" minTickGap={10} />
              <YAxis width={48} tickLine={false} axisLine={false} tick={tick} tickFormatter={(v: number) => axisNumber(v, lang)} />
              <Tooltip
                cursor={{ stroke: 'var(--axis)', strokeWidth: 1 }}
                {...tooltipStyle}
                labelFormatter={(d: number) => t('an_dayN', { n: d })}
                formatter={(v: number, name: string) => [money(v ?? null), name === 'current' ? labels[0] : labels[1]]}
              />
              <Line dataKey="previous" stroke="var(--axis)" strokeWidth={2} strokeDasharray="5 4" dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
              <Line dataKey="current" stroke="var(--brand)" strokeWidth={2} dot={false} activeDot={{ r: 5 }} isAnimationActive={false} />
            </LineChart>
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
  const { lang } = useI18n()
  const [asTable, setAsTable] = useState(false)
  return (
    <div>
      <div className="-mt-1 mb-1 flex justify-end">
        <TableToggle asTable={asTable} onToggle={() => setAsTable((v) => !v)} />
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
        <BarChart data={data} margin={margin} barCategoryGap="20%">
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

/** Legend entry. With onClick it becomes a toggle that shows or hides its series. */
function LegendKey({
  color,
  label,
  line,
  dashed,
  pressed,
  onClick,
}: {
  color: string
  label: string
  line?: boolean
  dashed?: boolean
  pressed?: boolean
  onClick?: () => void
}) {
  const on = pressed ?? true
  const swatch = line ? (
    <span className="w-4" style={{ borderTop: `2px ${dashed ? 'dashed' : 'solid'} ${color}` }} aria-hidden />
  ) : (
    <span className="h-2.5 w-2.5 rounded-sm" style={{ background: on ? color : 'transparent', boxShadow: `inset 0 0 0 1.5px ${color}` }} aria-hidden />
  )
  if (!onClick)
    return (
      <span className="inline-flex min-h-11 items-center gap-1.5">
        {swatch}
        {label}
      </span>
    )
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`inline-flex min-h-11 items-center gap-1.5 ${on ? 'text-ink-2' : 'text-muted line-through'}`}
    >
      {swatch}
      {label}
    </button>
  )
}
