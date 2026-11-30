import type { Goal, GoalContribution } from '../db/db'
import { addMonths } from './summary'
import { parseISODate, todayISO } from './format'

export interface GoalProgress {
  saved: number
  remaining: number
  ratio: number
  /** Amount per month needed to hit targetDate, if set and not reached */
  neededPerMonth?: number
  /** Projected YYYY-MM-DD at the current average pace */
  eta?: string
}

const r2 = (n: number) => Math.round(n * 100) / 100

function monthsBetween(fromISO: string, toISO: string) {
  const a = parseISODate(fromISO)
  const b = parseISODate(toISO)
  return (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()) + (b.getDate() - a.getDate()) / 30
}

export function goalProgress(goal: Goal, contributions: GoalContribution[], today = todayISO()): GoalProgress {
  const saved = r2(contributions.reduce((s, c) => s + c.amount, 0))
  const remaining = r2(Math.max(0, goal.targetAmount - saved))
  const ratio = goal.targetAmount > 0 ? saved / goal.targetAmount : 0
  const out: GoalProgress = { saved, remaining, ratio }
  if (remaining <= 0) return out

  if (goal.targetDate && goal.targetDate > today) {
    const months = Math.max(1, monthsBetween(today, goal.targetDate))
    out.neededPerMonth = r2(remaining / months)
  }

  if (contributions.length && saved > 0) {
    const first = contributions.reduce((m, c) => (c.date < m ? c.date : m), contributions[0].date)
    const elapsed = Math.max(1, monthsBetween(first, today))
    const pace = saved / elapsed
    if (pace > 0) {
      const monthsLeft = Math.ceil(remaining / pace)
      if (monthsLeft <= 600) out.eta = `${addMonths(today.slice(0, 7), monthsLeft)}-01`
    }
  }
  return out
}
