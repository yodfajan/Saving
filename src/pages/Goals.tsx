import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { catColor } from '../components/icons'
import { useToast } from '../components/Toast'
import { Card, Field, IconButton, Page, ProgressBar, Segmented, btnPrimary, btnSecondary, inputCls } from '../components/ui'
import { db, type Goal, type GoalContribution } from '../db/db'
import { PALETTE } from '../db/seed'
import { useI18n } from '../i18n/I18nProvider'
import { formatDate, formatMonth, formatTHB, round2, todayISO } from '../lib/format'
import { goalProgress } from '../lib/goals'
import { deleteContributionUndoable, deleteGoalUndoable } from '../lib/undo'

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
      back="/"
      action={
        !creating && (
          <button
            type="button"
            className="flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-full bg-brand-soft px-3 text-label font-medium text-brand min-[360px]:px-4"
            onClick={() => setCreating(true)}
            aria-label={t('goal_new')}
          >
            <Plus size={18} aria-hidden /> <span className="hidden min-[360px]:inline">{t('goal_new')}</span>
          </button>
        )
      }
    >
      {creating && <NewGoal colorIndex={data?.length ?? 0} onDone={() => setCreating(false)} />}
      {data && data.length === 0 && !creating && (
        <div className="rounded-2xl border border-dashed border-field p-6 text-center">
          <p className="mb-4 text-body text-ink-2">{t('goal_empty')}</p>
          <button type="button" className={btnPrimary} onClick={() => setCreating(true)}>
            <Plus size={18} aria-hidden /> {t('goal_new')}
          </button>
        </div>
      )}
      <div className="space-y-3">
        {data?.map(({ goal, contributions }) => <GoalCard key={goal.id} goal={goal} contributions={contributions} />)}
      </div>
    </Page>
  )
}

/** Create a goal, or edit one in place (history is kept). */
function NewGoal({ colorIndex = 0, initial, onDone }: { colorIndex?: number; initial?: Goal; onDone: () => void }) {
  const { t } = useI18n()
  const toast = useToast()
  const [name, setName] = useState(initial?.name ?? '')
  const [target, setTarget] = useState(initial ? String(initial.targetAmount) : '')
  const [targetDate, setTargetDate] = useState(initial?.targetDate ?? '')
  const valid = name.trim() && Number(target) > 0

  async function create(e: React.FormEvent) {
    e.preventDefault()
    if (!valid) return
    const fields = { name: name.trim(), targetAmount: round2(Number(target)), targetDate: targetDate || undefined }
    if (initial?.id != null) {
      const before = initial
      await db.goals.update(initial.id, fields)
      toast(t('toast_updated'), { undo: () => db.goals.put(before) })
    } else {
      await db.goals.add({ ...fields, color: PALETTE[colorIndex % PALETTE.length], createdAt: Date.now() })
    }
    onDone()
  }

  return (
    <Card className={initial ? '' : 'mb-3'}>
      <form onSubmit={create} className="space-y-4">
        <Field label={t('goal_name')}>
          <input className={inputCls} placeholder={t('goal_namePh')} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('goal_target')}>
            <input
              className={`${inputCls} tabular`}
              inputMode="decimal"
              value={target}
              onChange={(e) => setTarget(e.target.value.replace(/[^\d.]/g, ''))}
            />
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
            {initial ? t('form_save') : t('goal_create')}
          </button>
        </div>
      </form>
    </Card>
  )
}

function GoalCard({ goal, contributions }: { goal: Goal; contributions: GoalContribution[] }) {
  const { t, lang } = useI18n()
  const toast = useToast()
  const [mode, setMode] = useState<'deposit' | 'withdraw'>('deposit')
  const [amount, setAmount] = useState('')
  const [editing, setEditing] = useState(false)
  const p = goalProgress(goal, contributions)
  const sorted = [...contributions].sort((a, b) => b.date.localeCompare(a.date) || (b.id ?? 0) - (a.id ?? 0))
  const pct = Math.min(100, Math.round(p.ratio * 100))

  async function add(e: React.FormEvent) {
    e.preventDefault()
    const v = round2(Number(amount))
    if (!(v > 0)) return
    const id = (await db.goalContributions.add({ goalId: goal.id!, amount: mode === 'deposit' ? v : -v, date: todayISO() })) as number
    setAmount('')
    toast(t(mode === 'deposit' ? 'toast_deposited' : 'toast_withdrawn', { amount: formatTHB(v, lang) }), {
      undo: () => db.goalContributions.delete(id),
    })
  }

  if (editing) return <NewGoal initial={goal} onDone={() => setEditing(false)} />

  return (
    <Card>
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="truncate text-title font-semibold">{goal.name}</h2>
          <p className="tabular text-label text-ink-2">
            {t('goal_saved', { saved: formatTHB(p.saved, lang), target: formatTHB(goal.targetAmount, lang) })}
          </p>
        </div>
        <span className="tabular text-title font-bold">{pct}%</span>
        <IconButton label={t('goal_edit')} onClick={() => setEditing(true)} className="-mt-2 -mr-2">
          <Pencil size={18} />
        </IconButton>
      </div>
      <ProgressBar value={p.ratio} color={catColor(goal.color)} label={`${goal.name} ${pct}%`} />
      <div className="mt-2 space-y-0.5 text-caption text-ink-2">
        {p.remaining <= 0 && <p className="font-semibold text-good">{t('goal_done')}</p>}
        {p.neededPerMonth != null && goal.targetDate && (
          <p>{t('goal_needPerMonth', { amount: formatTHB(p.neededPerMonth, lang), date: formatDate(goal.targetDate, lang, 'long') })}</p>
        )}
        {p.eta && <p>{t('goal_eta', { date: formatMonth(p.eta.slice(0, 7), lang) })}</p>}
      </div>

      <form onSubmit={add} className="mt-4 space-y-2">
        <Segmented
          value={mode}
          onChange={setMode}
          label={t('goal_title')}
          options={[
            { value: 'deposit', label: t('goal_deposit') },
            { value: 'withdraw', label: t('goal_withdraw') },
          ]}
        />
        <div className="flex gap-2">
          <input
            className={`${inputCls} tabular min-w-0`}
            inputMode="decimal"
            placeholder="0.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))}
            aria-label={mode === 'deposit' ? t('goal_deposit') : t('goal_withdraw')}
          />
          <button type="submit" className={`${btnPrimary} shrink-0`} disabled={!(Number(amount) > 0)}>
            {t('goal_add')}
          </button>
        </div>
      </form>

      <details className="mt-3 text-label">
        <summary className="min-h-11 cursor-pointer content-center text-ink-2">
          {t('goal_history')} ({contributions.length})
        </summary>
        <ul className="divide-y divide-line">
          {sorted.map((c) => (
            <li key={c.id} className="flex items-center justify-between">
              <span className="text-ink-2">{formatDate(c.date, lang)}</span>
              <span className="flex items-center gap-1">
                <span className={`tabular ${c.amount < 0 ? 'text-bad' : 'text-good'}`}>{formatTHB(c.amount, lang, { sign: true })}</span>
                <IconButton
                  label={t('form_delete')}
                  onClick={async () => toast(t('toast_deleted'), { undo: await deleteContributionUndoable(c.id!) })}
                >
                  <Trash2 size={17} />
                </IconButton>
              </span>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="mt-2 flex min-h-11 items-center gap-1.5 text-label font-medium text-bad"
          onClick={async () => toast(t('toast_goalDeleted', { name: goal.name }), { undo: await deleteGoalUndoable(goal.id!) })}
        >
          <Trash2 size={16} aria-hidden /> {t('goal_delete')}
        </button>
      </details>
    </Card>
  )
}
