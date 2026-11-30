import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, ArrowLeftRight, Check, ChevronRight, Minus, PiggyBank, Plus, ScanLine, Settings as SettingsIcon, Target } from 'lucide-react'
import { AccountIcon, CategoryIcon, IconBadge, catColor } from '../components/icons'
import DueRecurring from '../components/DueRecurring'
import SafetyBanners from '../components/SafetyBanners'
import TransactionRow from '../components/TransactionRow'
import { MonthPicker, ProgressBar, SectionTitle, btnPrimary, linkCls } from '../components/ui'
import { db, setSetting } from '../db/db'
import { useI18n } from '../i18n/I18nProvider'
import { categoryName, formatTHB, todayISO } from '../lib/format'
import { goalProgress } from '../lib/goals'
import { expenseByCategory, summarize } from '../lib/summary'
import { useAccounts } from '../lib/useAccounts'
import { useAccountsEnabled } from '../lib/features'

const pct = (x: number) => `${Math.round(x * 100)}%`

export default function Dashboard() {
  const { t, lang } = useI18n()
  const [month, setMonth] = useState(todayISO().slice(0, 7))
  const acc = useAccounts()
  const accountsOn = useAccountsEnabled()

  const txs = useLiveQuery(() => db.transactions.where('date').between(`${month}-01`, `${month}-31`, true, true).toArray(), [month])
  // Newest date first; within a day, the most recently saved first.
  const recent = useLiveQuery(async () => {
    const latest = await db.transactions.orderBy('date').reverse().limit(30).toArray()
    return latest.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt).slice(0, 5)
  }, [])
  const hasAny = useLiveQuery(async () => (await db.transactions.count()) > 0, [])
  const categories = useLiveQuery(() => db.categories.toArray(), [])
  const settings = useLiveQuery(async () => {
    const [budget, owner, dismissed, lastBackup] = await Promise.all([
      db.settings.get('monthlyBudget'),
      db.settings.get('ownerNames'),
      db.settings.get('onboardingDismissed'),
      db.settings.get('lastBackupAt'),
    ])
    return {
      budget: budget?.value as number | undefined,
      hasOwner: ((owner?.value as string[] | undefined) ?? []).length > 0,
      dismissed: !!dismissed?.value,
      backedUp: !!lastBackup?.value,
    }
  }, [])
  const goals = useLiveQuery(async () => {
    const [gs, cs] = await Promise.all([db.goals.toArray(), db.goalContributions.toArray()])
    return gs.map((g) => ({ goal: g, progress: goalProgress(g, cs.filter((c) => c.goalId === g.id)) }))
  }, [])

  const catMap = useMemo(() => new Map((categories ?? []).map((c) => [c.id!, c])), [categories])
  const sum = summarize(txs ?? [])
  const topSpend = expenseByCategory(txs ?? [], month).slice(0, 3)
  const budget = settings?.budget

  const steps = [
    ...(accountsOn ? [{ done: acc.accounts.length > 1, to: '/accounts?new=1', title: t('ob_accounts'), hint: t('ob_accountsHint') }] : []),
    { done: !!settings?.hasOwner, to: '/settings#owner', title: t('ob_name'), hint: t('ob_nameHint') },
    { done: !!hasAny, to: '/scan', title: t('ob_first'), hint: t('ob_firstHint') },
    { done: !!settings?.backedUp, to: '/settings#backup', title: t('ob_backup'), hint: t('ob_backupHint') },
  ]
  const showSetup = settings && acc.loaded && hasAny !== undefined && !settings.dismissed && steps.some((s) => !s.done)

  return (
    <main className="px-4 pt-3">
      <header className="mb-2 flex min-h-12 items-center justify-between gap-1">
        <MonthPicker month={month} onChange={setMonth} as="title" />
        <Link
          to="/settings"
          className="-mr-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-2 hover:bg-surface-2"
          aria-label={t('nav_settings')}
          title={t('nav_settings')}
        >
          <SettingsIcon size={21} />
        </Link>
      </header>

      <SafetyBanners hideBackup={!!showSetup} />

      {showSetup && (
        <section className="mb-6 rounded-2xl border border-line bg-surface p-4" aria-labelledby="setup-title">
          <div className="mb-1 flex items-center justify-between">
            <h2 id="setup-title" className="text-body font-semibold">
              {t('ob_title')}
            </h2>
            <span className="text-caption text-muted">{t('ob_progress', { n: steps.filter((s) => s.done).length, total: steps.length })}</span>
          </div>
          <ol className="divide-y divide-line">
            {steps.map((s, i) => (
              <li key={i}>
                <Link to={s.to} className="flex min-h-14 items-center gap-3 py-2">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-caption font-semibold ${
                      s.done ? 'bg-good text-surface' : 'border border-field text-ink-2'
                    }`}
                    aria-hidden
                  >
                    {s.done ? <Check size={16} /> : i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block text-body ${s.done ? 'text-muted line-through' : 'font-medium'}`}>{s.title}</span>
                    {!s.done && <span className="block text-caption text-muted">{s.hint}</span>}
                    {s.done && <span className="sr-only">{t('ob_done')}</span>}
                  </span>
                  {!s.done && <ChevronRight size={18} className="text-muted" aria-hidden />}
                </Link>
              </li>
            ))}
          </ol>
          <button type="button" className={`${linkCls} text-ink-2`} onClick={() => void setSetting('onboardingDismissed', true)}>
            {t('ob_hide')}
          </button>
        </section>
      )}

      {/* This month at a glance */}
      <section className="mb-6" aria-label={t('home_summary')}>
        <p className="flex items-center gap-1.5 text-label text-ink-2">
          {sum.net >= 0 && sum.income > 0 && <span className="h-2.5 w-2.5 rounded-sm" style={{ background: 'var(--kept)' }} aria-hidden />}
          {sum.net < 0 ? t('home_overspentLabel') : t('home_saved')}
        </p>
        <p className={`tabular text-figure font-bold ${sum.net < 0 ? 'text-bad' : ''}`}>{formatTHB(Math.abs(sum.net), lang)}</p>
        <SpendBar income={sum.income} expense={sum.expense} saving={sum.saving} />
        <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-label">
          <div className="flex items-center gap-1.5">
            <dt className="text-ink-2">{t('income')}</dt>
            <dd className="tabular font-semibold">{formatTHB(sum.income, lang)}</dd>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: 'var(--expense)' }} aria-hidden />
            <dt className="text-ink-2">{t('expense')}</dt>
            <dd className="tabular font-semibold">
              {formatTHB(sum.expense, lang)}
              {sum.income > 0 && <span className="font-normal text-muted"> ({pct(sum.expense / sum.income)})</span>}
            </dd>
          </div>
          {sum.saving > 0 && (
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: 'var(--brand)' }} aria-hidden />
              <dt className="text-ink-2">{t('savingType')}</dt>
              <dd className="tabular font-semibold">{formatTHB(sum.saving, lang)}</dd>
            </div>
          )}
        </dl>
        {budget ? (
          <div className="mt-4">
            <div className="mb-1.5 flex justify-between text-caption text-ink-2">
              <span>{t('dash_budget')}</span>
              <span className={`tabular ${sum.expense > budget ? 'flex items-center gap-1 font-semibold text-bad' : ''}`}>
                {sum.expense > budget && <AlertTriangle size={13} aria-hidden />}
                {sum.expense > budget
                  ? t('dash_budgetOver', { amount: formatTHB(sum.expense - budget, lang) })
                  : t('dash_budgetLeft', { amount: formatTHB(budget - sum.expense, lang) })}
              </span>
            </div>
            <ProgressBar value={sum.expense / budget} color={sum.expense > budget ? 'var(--bad)' : 'var(--ink-2)'} label={t('dash_budget')} />
          </div>
        ) : null}
      </section>

      {/* One main action, three smaller ones */}
      <div className="mb-8">
        <Link to="/scan" className={`${btnPrimary} w-full`}>
          <ScanLine size={20} aria-hidden /> {t('home_scan')}
        </Link>
        <div className={`mt-2 grid gap-2 ${accountsOn ? 'grid-cols-2' : 'grid-cols-3'}`}>
          <QuickLink to="/add?type=expense" icon={<Minus size={16} />} label={t('expense')} />
          <QuickLink to="/add?type=income" icon={<Plus size={16} />} label={t('income')} />
          <QuickLink to="/add?type=saving" icon={<PiggyBank size={16} />} label={t('savingType')} />
          {accountsOn && <QuickLink to="/add?type=transfer" icon={<ArrowLeftRight size={16} />} label={t('transfer_tab')} />}
        </div>
      </div>

      <DueRecurring />

      {accountsOn && acc.accounts.length > 0 && (
        <section className="mb-8">
          <SectionTitle action={<Link to="/accounts" className={linkCls}>{t('dash_seeAll')}</Link>}>
            {t('home_accounts')} <span className="tabular font-normal text-ink-2">· {formatTHB(acc.total, lang)}</span>
          </SectionTitle>
          <ul className="divide-y divide-line rounded-2xl border border-line bg-surface px-4">
            {acc.accounts.slice(0, 4).map((a) => {
              const b = acc.balances.get(a.id!) ?? 0
              return (
                <li key={a.id}>
                  <Link to={`/accounts/${a.id}`} className="flex min-h-14 items-center gap-3">
                    <IconBadge color={catColor(a.color)} size={34}>
                      <AccountIcon kind={a.kind} size={17} />
                    </IconBadge>
                    <span className="min-w-0 flex-1 truncate text-body">{a.name}</span>
                    <span className={`tabular text-body font-semibold ${b < 0 ? 'text-bad' : ''}`}>{formatTHB(b, lang)}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {topSpend.length > 0 && (
        <section className="mb-8">
          <SectionTitle action={<Link to="/analysis" className={linkCls}>{t('dash_analysis')}</Link>}>{t('home_topSpend')}</SectionTitle>
          <ul className="space-y-3">
            {topSpend.map((r) => {
              const c = catMap.get(r.categoryId)
              return (
                <li key={r.categoryId}>
                  <div className="mb-1 flex items-center gap-2 text-label">
                    <CategoryIcon icon={c?.icon} size={16} className="text-ink-2" />
                    <span className="min-w-0 flex-1 truncate">{categoryName(c, lang)}</span>
                    <span className="tabular font-semibold">{formatTHB(r.total, lang)}</span>
                  </div>
                  <ProgressBar value={sum.expense ? r.total / sum.expense : 0} color={catColor(c?.color)} label={categoryName(c, lang)} />
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {goals && (
        <section className="mb-8">
          <SectionTitle action={goals.length > 0 && <Link to="/goals" className={linkCls}>{t('dash_seeAll')}</Link>}>{t('dash_goals')}</SectionTitle>
          {goals.length === 0 ? (
            <Link to="/goals" className="flex min-h-14 items-center gap-3 rounded-2xl border border-dashed border-field px-4 text-body">
              <Target size={20} className="text-brand" aria-hidden />
              <span className="flex-1">{t('goal_start')}</span>
              <ChevronRight size={18} className="text-muted" aria-hidden />
            </Link>
          ) : (
            <ul className="space-y-3">
              {goals.slice(0, 2).map(({ goal, progress }) => (
                <li key={goal.id}>
                  <Link to="/goals" className="block min-h-11 py-1">
                    <div className="mb-1 flex justify-between gap-2 text-label">
                      <span className="truncate">{goal.name}</span>
                      <span className="tabular text-ink-2">{pct(Math.min(1, progress.ratio))}</span>
                    </div>
                    <ProgressBar value={progress.ratio} color={catColor(goal.color)} label={goal.name} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {recent && recent.length > 0 && (
        <section className="mb-6">
          <SectionTitle action={<Link to="/transactions" className={linkCls}>{t('dash_seeAll')}</Link>}>{t('dash_recent')}</SectionTitle>
          <div className="divide-y divide-line rounded-2xl border border-line bg-surface px-4">
            {recent.map((x) => (
              <TransactionRow
                key={x.id}
                tx={x}
                category={catMap.get(x.categoryId)}
                account={accountsOn && acc.accounts.length > 1 ? acc.byId.get(x.accountId!) : undefined}
              />
            ))}
          </div>
        </section>
      )}
    </main>
  )
}

/** Where this month's income went: spent, put aside (saving / investment), and kept, in one bar. */
function SpendBar({ income, expense, saving }: { income: number; expense: number; saving: number }) {
  const { t } = useI18n()
  if (income <= 0 && expense <= 0) return null
  const spent = income > 0 ? Math.min(1, expense / income) : 1
  const aside = income > 0 ? Math.min(1 - spent, saving / income) : 0
  return (
    <div className="mt-3 flex h-3 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={t('home_barLabel', { pct: pct(spent) })}>
      {spent > 0 && <div className="h-full" style={{ width: `${spent * 100}%`, background: 'var(--expense)' }} />}
      {aside > 0 && <div className="h-full" style={{ width: `${aside * 100}%`, background: 'var(--brand)' }} />}
      {spent + aside < 1 && <div className="h-full flex-1" style={{ background: 'var(--kept)' }} />}
    </div>
  )
}

function QuickLink({ to, icon, label }: { to: string; icon: React.ReactNode; label: string }) {
  return (
    <Link
      to={to}
      className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-field bg-surface px-2 text-label font-medium text-ink"
    >
      <span aria-hidden className="text-ink-2">
        {icon}
      </span>
      <span className="truncate">{label}</span>
    </Link>
  )
}
