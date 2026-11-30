import { useId, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { ArrowDownRight, ArrowUpRight, CalendarDays, ChevronDown, Lightbulb, PiggyBank, Receipt, ScanLine, TrendingDown, TrendingUp } from 'lucide-react'
import { SimpleBarChart, TrendChart } from '../components/Charts'
import TransactionRow from '../components/TransactionRow'
import { Card, MonthPicker, Page, SectionTitle, Segmented, btnPrimary, btnSecondary } from '../components/ui'
import { db, type Category } from '../db/db'
import { CategoryIcon, catColor } from '../components/icons'
import { useI18n, type Lang } from '../i18n/I18nProvider'
import {
  biggestExpenses,
  buildInsights,
  categoryTotals,
  dailyExpense,
  elapsedDays,
  inPeriod,
  pctChange,
  periodFor,
  previousPeriod,
  topPayees,
  weekdayAverages,
  type CategoryTotal,
  type Insight,
} from '../lib/analysis'
import { categoryName, formatTHB, parseISODate, todayISO } from '../lib/format'
import { monthlySeries, summarize } from '../lib/summary'

type Span = '1' | '3' | '6' | '12'

const pct = (x: number) => `${Math.round(Math.abs(x) * 100)}%`
const locale = (lang: Lang) => (lang === 'th' ? 'th-TH' : 'en-GB')
// 2026-11-01 is a Sunday, so day w of that week is weekday w.
const weekdayName = (w: number, lang: Lang, style: 'short' | 'long') =>
  new Intl.DateTimeFormat(locale(lang), { weekday: style }).format(new Date(2026, 10, 1 + w))

export default function Analysis() {
  const { t, lang } = useI18n()
  const [endMonth, setEndMonth] = useState(todayISO().slice(0, 7))
  const [span, setSpan] = useState<Span>('1')
  const [moreOpen, setMoreOpen] = useState(false)
  const moreId = useId()
  const period = useMemo(() => periodFor(endMonth, Number(span)), [endMonth, span])
  const prev = useMemo(() => previousPeriod(period), [period])

  const all = useLiveQuery(
    () => db.transactions.where('date').between(prev.start, period.end, true, true).toArray(),
    [prev.start, period.end],
  )
  const categories = useLiveQuery(() => db.categories.toArray(), [])
  const catMap = useMemo(() => new Map((categories ?? []).map((c) => [c.id!, c])), [categories])

  const a = useMemo(() => {
    const txs = (all ?? []).filter((x) => inPeriod(x, period))
    const prevTxs = (all ?? []).filter((x) => inPeriod(x, prev))
    const cur = summarize(txs)
    const before = summarize(prevTxs)
    const days = elapsedDays(period)
    const prevDays = elapsedDays(prev)
    const expenseCats = categoryTotals(txs, prevTxs, 'expense')
    const weekdays = weekdayAverages(txs, period)
    return {
      txs,
      cur,
      before,
      avgDaily: days.length ? cur.expense / days.length : 0,
      prevAvgDaily: prevDays.length ? before.expense / prevDays.length : 0,
      expenseCats,
      incomeCats: categoryTotals(txs, prevTxs, 'income'),
      weekdays,
      daily: dailyExpense(txs, period),
      monthly: monthlySeries(txs, period.months),
      payees: topPayees(txs),
      biggest: biggestExpenses(txs),
      insights: buildInsights({
        income: cur.income,
        expense: cur.expense,
        categories: expenseCats,
        weekdays,
        elapsedDayCount: days.length,
        feeCategoryId: categories?.find((c) => c.key === 'fee')?.id,
      }),
    }
  }, [all, period, prev, categories])

  const empty = all !== undefined && a.txs.length === 0
  const hasPrev = a.before.income + a.before.expense > 0
  const maxWeekday = a.weekdays.reduce((m, w, i) => (w.avg > a.weekdays[m].avg ? i : m), 0)

  return (
    <Page title={t('an_title')} action={<MonthPicker month={endMonth} onChange={setEndMonth} />}>
      <div className="mb-5">
        <Segmented<Span>
          value={span}
          onChange={setSpan}
          label={t('an_period')}
          options={[
            { value: '1', label: t('an_1m') },
            { value: '3', label: t('an_3m') },
            { value: '6', label: t('an_6m') },
            { value: '12', label: t('an_12m') },
          ]}
        />
      </div>

      {/* Ledger-style summary: one headline figure, the rest as aligned rows */}
      <section className="mb-6" aria-label={t('an_summary')}>
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-label text-ink-2">{t('net')}</p>
            <p className={`tabular text-figure font-bold ${a.cur.net < 0 ? 'text-bad' : ''}`}>{formatTHB(a.cur.net, lang)}</p>
          </div>
          {hasPrev && (
            <div className="pb-2">
              <Delta change={a.before.net > 0 ? pctChange(a.cur.net, a.before.net) : null} upIsGood />
            </div>
          )}
        </div>
        <dl className="mt-3 divide-y divide-line rounded-2xl border border-line bg-surface px-4">
          <LedgerRow
            label={t('income')}
            value={formatTHB(a.cur.income, lang)}
            delta={hasPrev && <Delta change={pctChange(a.cur.income, a.before.income)} upIsGood />}
          />
          <LedgerRow
            label={t('expense')}
            value={formatTHB(a.cur.expense, lang)}
            delta={hasPrev && <Delta change={pctChange(a.cur.expense, a.before.expense)} upIsGood={false} />}
          />
          <LedgerRow
            label={t('savingRate')}
            value={a.cur.savingRate == null ? '-' : `${Math.round(a.cur.savingRate * 100)}%`}
            delta={
              hasPrev && (
                <Delta
                  points={a.cur.savingRate != null && a.before.savingRate != null ? a.cur.savingRate - a.before.savingRate : null}
                  upIsGood
                />
              )
            }
          />
          <LedgerRow
            label={t('an_avgDaily')}
            value={formatTHB(a.avgDaily, lang)}
            delta={hasPrev && <Delta change={pctChange(a.avgDaily, a.prevAvgDaily)} upIsGood={false} />}
          />
        </dl>
        <p className="mt-2 text-caption text-muted">{hasPrev ? t('an_vsPrev') : t('an_noCompareLong')}</p>
      </section>

      {empty && (
        <div className="rounded-2xl border border-dashed border-field p-6 text-center">
          <p className="mb-4 text-body text-ink-2">{t('an_empty')}</p>
          <Link to="/scan" className={btnPrimary}>
            <ScanLine size={18} aria-hidden /> {t('dash_scan')}
          </Link>
        </div>
      )}

      {!empty && all && (
        <div className="space-y-3">
          {a.insights.length > 0 && (
            <Card>
              <SectionTitle>{t('an_insights')}</SectionTitle>
              <ul className="space-y-2 text-label">
                {a.insights.map((ins, i) => (
                  <InsightRow key={i} insight={ins} catMap={catMap} />
                ))}
              </ul>
            </Card>
          )}

          {a.expenseCats.length > 0 && (
            <Card>
              <SectionTitle>{t('an_byCategory')}</SectionTitle>
              <CategoryBars rows={a.expenseCats} catMap={catMap} total={a.cur.expense} upIsGood={false} />
            </Card>
          )}

          <Card>
            {span === '1' ? (
              <>
                <SectionTitle>{t('an_daily')}</SectionTitle>
                <SimpleBarChart
                  columns={[t('form_date'), t('expense')]}
                  data={a.daily.map((d) => ({
                    label: String(parseISODate(d.date).getDate()),
                    tooltipLabel: new Intl.DateTimeFormat(locale(lang), { weekday: 'short', day: 'numeric', month: 'short' }).format(parseISODate(d.date)),
                    value: d.total,
                  }))}
                />
              </>
            ) : (
              <>
                <SectionTitle>{t('an_monthly')}</SectionTitle>
                <TrendChart data={a.monthly} />
              </>
            )}
          </Card>

          {a.incomeCats.length > 0 && (
            <Card>
              <SectionTitle>{t('an_incomeSources')}</SectionTitle>
              <CategoryBars rows={a.incomeCats} catMap={catMap} total={a.cur.income} upIsGood />
            </Card>
          )}

          {/* Less-used detail stays one tap away instead of lengthening the page. */}
          {(a.cur.expense > 0 || a.payees.length > 0 || a.biggest.length > 0) && (
            <button
              type="button"
              className={`${btnSecondary} w-full`}
              aria-expanded={moreOpen}
              aria-controls={moreId}
              onClick={() => setMoreOpen((v) => !v)}
            >
              {moreOpen ? t('an_lessDetail') : t('an_moreDetail')}
              <ChevronDown size={18} className={`transition-transform duration-150 ${moreOpen ? 'rotate-180' : ''}`} aria-hidden />
            </button>
          )}

          <div id={moreId} hidden={!moreOpen} className="space-y-3">
          {a.cur.expense > 0 && (
            <Card>
              <SectionTitle>{t('an_weekday')}</SectionTitle>
              <SimpleBarChart
                columns={[t('an_weekdayCol'), t('an_avgCol')]}
                height={140}
                highlight={maxWeekday}
                data={a.weekdays.map((w) => ({
                  label: weekdayName(w.weekday, lang, 'short'),
                  tooltipLabel: weekdayName(w.weekday, lang, 'long'),
                  value: w.avg,
                }))}
              />
            </Card>
          )}

          {a.payees.length > 0 && (
            <Card>
              <SectionTitle>{t('an_payees')}</SectionTitle>
              <ol className="divide-y divide-line text-label">
                {a.payees.map((p, i) => (
                  <li key={p.name} className="flex items-center gap-3 py-2">
                    <span className="tabular w-5 text-muted">{i + 1}</span>
                    <span className="min-w-0 flex-1 truncate">{p.name}</span>
                    <span className="text-caption text-muted">{t('an_times', { n: p.count })}</span>
                    <span className="tabular font-semibold">{formatTHB(p.total, lang)}</span>
                  </li>
                ))}
              </ol>
            </Card>
          )}

          {a.biggest.length > 0 && (
            <Card>
              <SectionTitle>{t('an_biggest')}</SectionTitle>
              <div className="divide-y divide-line">
                {a.biggest.map((x) => (
                  <TransactionRow key={x.id} tx={x} category={catMap.get(x.categoryId)} />
                ))}
              </div>
            </Card>
          )}
          </div>
        </div>
      )}
    </Page>
  )
}

function Delta({ change, points, upIsGood }: { change?: number | null; points?: number | null; upIsGood: boolean }) {
  const { t } = useI18n()
  const v = points ?? change
  if (v == null) return <span className="text-caption text-muted">-</span>
  if (Math.abs(v) < 0.005) return <span className="text-caption text-muted">0%</span>
  const up = v > 0
  const good = up === upIsGood
  const Icon = up ? ArrowUpRight : ArrowDownRight
  // Saving rate changes are shown in percentage points, written out in words.
  const text = points != null ? t('an_points', { n: Math.round(Math.abs(points) * 100) }) : pct(v)
  return (
    <span className={`tabular inline-flex items-center gap-0.5 text-caption font-medium ${good ? 'text-good' : 'text-bad'}`}>
      <Icon size={14} aria-hidden />
      <span className="sr-only">{up ? t('an_up', { pct: text }) : t('an_down', { pct: text })}</span>
      <span aria-hidden>{text}</span>
    </span>
  )
}

function LedgerRow({ label, value, delta }: { label: string; value: string; delta?: React.ReactNode }) {
  return (
    <div className="flex min-h-12 items-center gap-3">
      <dt className="min-w-0 flex-1 text-label text-ink-2">{label}</dt>
      {delta && <dd className="w-16 shrink-0 text-right">{delta}</dd>}
      <dd className="tabular w-32 text-right text-body font-semibold">{value}</dd>
    </div>
  )
}

function CategoryBars({
  rows,
  catMap,
  total,
  upIsGood,
}: {
  rows: CategoryTotal[]
  catMap: Map<number, Category>
  total: number
  upIsGood: boolean
}) {
  const { t, lang } = useI18n()
  const max = rows[0]?.total || 1
  return (
    <ul className="space-y-3">
      {rows.map((r) => {
        const c = catMap.get(r.categoryId)
        return (
          <li key={r.categoryId} className="text-label">
            <div className="mb-1 flex items-center gap-2">
              <CategoryIcon icon={c?.icon} size={17} className="text-ink-2" />
              <span className="min-w-0 flex-1 truncate">{categoryName(c, lang)}</span>
              {r.change === null ? (
                <span className="text-caption text-muted">{t('an_new')}</span>
              ) : (
                <Delta change={r.change} upIsGood={upIsGood} />
              )}
              <span className="tabular w-24 text-right font-semibold">{formatTHB(r.total, lang)}</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2">
                <div className="h-full rounded-full" style={{ width: `${(r.total / max) * 100}%`, background: catColor(c?.color) }} />
              </div>
              <span className="tabular w-9 text-right text-caption text-muted">{total ? pct(r.total / total) : '-'}</span>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

function InsightRow({ insight: ins, catMap }: { insight: Insight; catMap: Map<number, Category> }) {
  const { t, lang } = useI18n()
  const cat = (id: number) => {
    const c = catMap.get(id)
    return categoryName(c, lang)
  }
  let Icon = Lightbulb
  let text = ''
  switch (ins.kind) {
    case 'saved':
      Icon = PiggyBank
      text = t('ins_saved', { pct: pct(ins.rate), amount: formatTHB(ins.amount, lang) })
      break
    case 'overspent':
      Icon = TrendingDown
      text = t('ins_overspent', { amount: formatTHB(ins.amount, lang) })
      break
    case 'topCategory':
      text = t('ins_topCategory', { cat: cat(ins.categoryId), pct: pct(ins.share) })
      break
    case 'categoryChange':
      Icon = ins.change > 0 ? TrendingUp : TrendingDown
      text = t(ins.change > 0 ? 'ins_categoryUp' : 'ins_categoryDown', {
        cat: cat(ins.categoryId),
        pct: pct(ins.change),
        amount: formatTHB(Math.abs(ins.diff), lang),
      })
      break
    case 'weekday':
      Icon = CalendarDays
      text = t('ins_weekday', { day: weekdayName(ins.weekday, lang, 'long') })
      break
    case 'fees':
      Icon = Receipt
      text = t('ins_fees', { amount: formatTHB(ins.amount, lang) })
      break
  }
  return (
    <li className="flex gap-2">
      <Icon size={18} className="mt-0.5 shrink-0 text-brand" aria-hidden />
      <span>{text}</span>
    </li>
  )
}
