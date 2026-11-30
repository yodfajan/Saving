import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDownCircle, ArrowLeftRight, ArrowUpCircle, ScanLine, Settings as SettingsIcon } from 'lucide-react'
import { KIND_ICON } from '../db/seed'
import { useAccounts } from '../lib/useAccounts'
import { CategoryDonut, TrendChart } from '../components/Charts'
import TransactionRow from '../components/TransactionRow'
import { Card, MonthPicker, ProgressBar, SectionTitle } from '../components/ui'
import { db } from '../db/db'
import { useI18n } from '../i18n/I18nProvider'
import { formatTHB, todayISO } from '../lib/format'
import { goalProgress } from '../lib/goals'
import { expenseByCategory, lastNMonths, monthlySeries, summarize } from '../lib/summary'

export default function Dashboard() {
  const { t, lang } = useI18n()
  const [month, setMonth] = useState(todayISO().slice(0, 7))
  const months = lastNMonths(month, 6)
  const acc = useAccounts()

  const txs = useLiveQuery(
    () => db.transactions.where('date').between(`${months[0]}-01`, `${month}-31`, true, true).toArray(),
    [month],
  )
  const recent = useLiveQuery(() => db.transactions.orderBy('date').reverse().limit(5).toArray(), [])
  const categories = useLiveQuery(() => db.categories.toArray(), [])
  const budget = useLiveQuery(async () => (await db.settings.get('monthlyBudget'))?.value as number | undefined, [])
  const goals = useLiveQuery(async () => {
    const [gs, cs] = await Promise.all([db.goals.toArray(), db.goalContributions.toArray()])
    return gs.map((g) => ({ goal: g, progress: goalProgress(g, cs.filter((c) => c.goalId === g.id)) }))
  }, [])

  const catMap = useMemo(() => new Map((categories ?? []).map((c) => [c.id!, c])), [categories])
  const all = txs ?? []
  const sum = summarize(all, month)
  const series = monthlySeries(all, months)
  const byCat = expenseByCategory(all, month)
  const hasAny = (recent?.length ?? 0) > 0

  return (
    <main className="px-4 pt-5">
      <header className="mb-4">
        <div className="flex items-center justify-between">
          <p className="text-xs text-muted">{t('appName')}</p>
          <Link to="/settings" className="-mr-2 rounded-full p-2 text-ink-2" aria-label={t('nav_settings')}>
            <SettingsIcon size={20} />
          </Link>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-bold">{t('dash_greeting')}</h1>
          <MonthPicker month={month} onChange={setMonth} />
        </div>
      </header>

      <Card className="mb-3 bg-brand-soft">
        <p className="text-sm text-ink-2">{t('net')}</p>
        <p className={`tabular text-3xl font-bold ${sum.net < 0 ? 'text-bad' : 'text-ink'}`}>{formatTHB(sum.net, lang)}</p>
        <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
          <div>
            <p className="text-xs text-ink-2">{t('income')}</p>
            <p className="tabular font-semibold">{formatTHB(sum.income, lang)}</p>
          </div>
          <div>
            <p className="text-xs text-ink-2">{t('expense')}</p>
            <p className="tabular font-semibold">{formatTHB(sum.expense, lang)}</p>
          </div>
          <div>
            <p className="text-xs text-ink-2">{t('savingRate')}</p>
            <p className="tabular font-semibold">{sum.savingRate == null ? '-' : `${Math.round(sum.savingRate * 100)}%`}</p>
          </div>
        </div>
        {budget ? (
          <div className="mt-3">
            <div className="mb-1 flex justify-between text-xs text-ink-2">
              <span>{t('dash_budget')}</span>
              <span className={`tabular ${sum.expense > budget ? 'font-semibold text-bad' : ''}`}>
                {sum.expense > budget
                  ? t('dash_budgetOver', { amount: formatTHB(sum.expense - budget, lang) })
                  : t('dash_budgetLeft', { amount: formatTHB(budget - sum.expense, lang) })}
              </span>
            </div>
            <ProgressBar value={sum.expense / budget} color={sum.expense > budget ? 'var(--bad)' : 'var(--brand)'} />
          </div>
        ) : null}
      </Card>

      <div className="mb-3 grid grid-cols-4 gap-2">
        <QuickAction to="/add?type=income" icon={<ArrowDownCircle size={22} />} label={t('dash_addIncome')} />
        <QuickAction to="/add?type=expense" icon={<ArrowUpCircle size={22} />} label={t('dash_addExpense')} />
        <QuickAction to="/add?type=transfer" icon={<ArrowLeftRight size={22} />} label={t('transfer')} />
        <QuickAction to="/scan" icon={<ScanLine size={22} />} label={t('dash_scan')} />
      </div>

      {acc.accounts.length > 0 && (
        <Link to="/accounts" className="mb-4 block rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between">
            <span className="text-sm text-ink-2">{t('acc_total')}</span>
            <span className={`tabular text-lg font-bold ${acc.total < 0 ? 'text-bad' : ''}`}>{formatTHB(acc.total, lang)}</span>
          </div>
          <div className="-mx-4 mt-2 flex gap-2 overflow-x-auto px-4">
            {acc.accounts.map((a) => (
              <span key={a.id} className="shrink-0 rounded-xl bg-surface-2 px-3 py-1.5 text-xs">
                <span aria-hidden>{KIND_ICON[a.kind]}</span> <span className="text-ink-2">{a.name}</span>{' '}
                <span className="tabular font-semibold">{formatTHB(acc.balances.get(a.id!) ?? 0, lang, { compact: true })}</span>
              </span>
            ))}
          </div>
        </Link>
      )}

      {txs && !hasAny && <p className="mb-4 rounded-2xl border border-dashed border-line p-6 text-center text-muted">{t('dash_noData')}</p>}

      {hasAny && (
        <>
          <Card className="mb-3">
            <SectionTitle>{t('dash_trend')}</SectionTitle>
            <TrendChart data={series} />
          </Card>

          <Card className="mb-3">
            <SectionTitle>{t('dash_byCategory')}</SectionTitle>
            {byCat.length ? <CategoryDonut data={byCat} categories={catMap} /> : <p className="text-sm text-muted">{t('dash_noExpense')}</p>}
          </Card>
        </>
      )}

      {goals && goals.length > 0 && (
        <Card className="mb-3">
          <SectionTitle action={<Link to="/goals" className="text-xs text-brand">{t('dash_seeAll')}</Link>}>{t('dash_goals')}</SectionTitle>
          <div className="space-y-3">
            {goals.slice(0, 3).map(({ goal, progress }) => (
              <div key={goal.id}>
                <div className="mb-1 flex justify-between gap-2 text-sm">
                  <span className="truncate font-medium">{goal.name}</span>
                  <span className="tabular text-ink-2">{Math.min(100, Math.round(progress.ratio * 100))}%</span>
                </div>
                <ProgressBar value={progress.ratio} color={goal.color} />
              </div>
            ))}
          </div>
        </Card>
      )}

      {hasAny && (
        <Card className="mb-3">
          <SectionTitle action={<Link to="/transactions" className="text-xs text-brand">{t('dash_seeAll')}</Link>}>{t('dash_recent')}</SectionTitle>
          <div className="divide-y divide-line">
            {recent!.map((x) => (
              <TransactionRow key={x.id} tx={x} category={catMap.get(x.categoryId)} account={acc.accounts.length > 1 ? acc.byId.get(x.accountId!) : undefined} />
            ))}
          </div>
        </Card>
      )}
    </main>
  )
}

function QuickAction({ to, icon, label }: { to: string; icon: React.ReactNode; label: string }) {
  return (
    <Link to={to} className="flex flex-col items-center gap-1 rounded-2xl border border-line bg-surface px-2 py-3 text-center text-xs font-medium">
      <span className="text-brand" aria-hidden>
        {icon}
      </span>
      {label}
    </Link>
  )
}
