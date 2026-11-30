import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Plus, Trash2 } from 'lucide-react'
import { Card, Field, Page, ProgressBar, Segmented, btnPrimary, btnSecondary, inputCls } from '../components/ui'
import { db, type Goal, type GoalContribution } from '../db/db'
import { PALETTE } from '../db/seed'
import { useI18n } from '../i18n/I18nProvider'
import { formatDate, formatMonth, formatTHB, round2, todayISO } from '../lib/format'
import { goalProgress } from '../lib/goals'

export default function Goals() {
  const { t } = useI18n()
  const [creating, setCreating] = useState(false)
  const data = useLiveQuery(async () => {
    const [goals, contributions] = await Promise.all([db.goals.orderBy('createdAt').toArray(), db.goalContributions.toArray()])
    return goals.map((g) => ({ goal: g, contributions: contributions.filter((c) => c.goalId === g.id) }))
  }, [])

  return (
    <Page
      title={t('goal_title')}
      action={
        !creating && (
          <button type="button" className="flex items-center gap-1 rounded-full bg-brand-soft px-3 py-1.5 text-sm font-medium text-brand" onClick={() => setCreating(true)}>
            <Plus size={16} aria-hidden /> {t('goal_new')}
          </button>
        )
      }
    >
      {creating && <NewGoal colorIndex={data?.length ?? 0} onDone={() => setCreating(false)} />}
      {data && data.length === 0 && !creating && <p className="rounded-2xl border border-dashed border-line p-6 text-center text-muted">{t('goal_empty')}</p>}
      <div className="space-y-3">
        {data?.map(({ goal, contributions }) => <GoalCard key={goal.id} goal={goal} contributions={contributions} />)}
      </div>
    </Page>
  )
}

function NewGoal({ colorIndex, onDone }: { colorIndex: number; onDone: () => void }) {
  const { t } = useI18n()
  const [name, setName] = useState('')
  const [target, setTarget] = useState('')
  const [targetDate, setTargetDate] = useState('')
  const valid = name.trim() && Number(target) > 0

  async function create(e: React.FormEvent) {
    e.preventDefault()
    if (!valid) return
    await db.goals.add({
      name: name.trim(),
      targetAmount: round2(Number(target)),
      targetDate: targetDate || undefined,
      color: PALETTE[colorIndex % PALETTE.length],
      createdAt: Date.now(),
    })
    onDone()
  }

  return (
    <Card className="mb-3">
      <form onSubmit={create} className="space-y-3">
        <Field label={t('goal_name')}>
          <input className={inputCls} placeholder={t('goal_namePh')} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('goal_target')}>
            <input className={`${inputCls} tabular`} inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value.replace(/[^\d.]/g, ''))} />
          </Field>
          <Field label={t('goal_targetDate')}>
            <input type="date" className={inputCls} value={targetDate} min={todayISO()} onChange={(e) => setTargetDate(e.target.value)} />
          </Field>
        </div>
        <div className="flex gap-3">
          <button type="button" className={`${btnSecondary} flex-1`} onClick={onDone}>
            {t('goal_cancel')}
          </button>
          <button type="submit" className={`${btnPrimary} flex-1`} disabled={!valid}>
            {t('goal_create')}
          </button>
        </div>
      </form>
    </Card>
  )
}

function GoalCard({ goal, contributions }: { goal: Goal; contributions: GoalContribution[] }) {
  const { t, lang } = useI18n()
  const [mode, setMode] = useState<'deposit' | 'withdraw'>('deposit')
  const [amount, setAmount] = useState('')
  const p = goalProgress(goal, contributions)
  const sorted = [...contributions].sort((a, b) => b.date.localeCompare(a.date) || (b.id ?? 0) - (a.id ?? 0))

  async function add(e: React.FormEvent) {
    e.preventDefault()
    const v = round2(Number(amount))
    if (!(v > 0)) return
    await db.goalContributions.add({ goalId: goal.id!, amount: mode === 'deposit' ? v : -v, date: todayISO() })
    setAmount('')
  }

  async function remove() {
    if (!confirm(t('goal_confirmDelete'))) return
    await db.transaction('rw', db.goals, db.goalContributions, async () => {
      await db.goalContributions.where('goalId').equals(goal.id!).delete()
      await db.goals.delete(goal.id!)
    })
  }

  return (
    <Card>
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="truncate font-semibold">{goal.name}</h2>
          <p className="tabular text-sm text-ink-2">
            {t('goal_saved', { saved: formatTHB(p.saved, lang), target: formatTHB(goal.targetAmount, lang) })}
          </p>
        </div>
        <span className="tabular text-lg font-bold">{Math.min(100, Math.round(p.ratio * 100))}%</span>
      </div>
      <ProgressBar value={p.ratio} color={goal.color} />
      <div className="mt-2 space-y-0.5 text-xs text-ink-2">
        {p.remaining <= 0 && <p className="font-semibold text-good">{t('goal_done')}</p>}
        {p.neededPerMonth != null && goal.targetDate && (
          <p>{t('goal_needPerMonth', { amount: formatTHB(p.neededPerMonth, lang), date: formatDate(goal.targetDate, lang, 'long') })}</p>
        )}
        {p.eta && <p>{t('goal_eta', { date: formatMonth(p.eta.slice(0, 7), lang) })}</p>}
      </div>

      <form onSubmit={add} className="mt-3 flex gap-2">
        <div className="shrink-0">
          <Segmented
            value={mode}
            onChange={setMode}
            options={[
              { value: 'deposit', label: t('goal_deposit') },
              { value: 'withdraw', label: t('goal_withdraw') },
            ]}
          />
        </div>
        <input
          className={`${inputCls} tabular min-w-0`}
          inputMode="decimal"
          placeholder="0.00"
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))}
          aria-label={mode === 'deposit' ? t('goal_deposit') : t('goal_withdraw')}
        />
        <button type="submit" className={`${btnPrimary} shrink-0 px-3 py-2`} disabled={!(Number(amount) > 0)}>
          {t('goal_add')}
        </button>
      </form>

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-ink-2">
          {t('goal_history')} ({contributions.length})
        </summary>
        <ul className="mt-2 divide-y divide-line">
          {sorted.map((c) => (
            <li key={c.id} className="flex items-center justify-between py-1.5">
              <span className="text-ink-2">{formatDate(c.date, lang)}</span>
              <span className="flex items-center gap-2">
                <span className={`tabular ${c.amount < 0 ? 'text-bad' : 'text-good'}`}>{formatTHB(c.amount, lang, { sign: true })}</span>
                <button type="button" className="p-1 text-muted" onClick={() => db.goalContributions.delete(c.id!)} aria-label={t('form_delete')}>
                  <Trash2 size={14} />
                </button>
              </span>
            </li>
          ))}
        </ul>
        <button type="button" className="mt-2 flex items-center gap-1 text-xs text-bad" onClick={remove}>
          <Trash2 size={13} aria-hidden /> {t('form_delete')}
        </button>
      </details>
    </Card>
  )
}
