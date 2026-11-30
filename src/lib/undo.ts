/**
 * Deletes that can be undone: each returns a restore function for the "Undo" toast.
 * Restoring puts the same records back with their original ids.
 */
import { db, type Goal, type GoalContribution, type Transaction, type Transfer } from '../db/db'

export async function deleteTransactionUndoable(id: number) {
  const tx = await db.transactions.get(id)
  await db.transactions.delete(id)
  return async () => {
    if (tx) await db.transactions.put(tx)
  }
}

export async function deleteTransferUndoable(id: number) {
  let transfer: Transfer | undefined
  let fees: Transaction[] = []
  await db.transaction('rw', db.transfers, db.transactions, async () => {
    transfer = await db.transfers.get(id)
    fees = await db.transactions.where('transferId').equals(id).toArray()
    await db.transactions.where('transferId').equals(id).delete()
    await db.transfers.delete(id)
  })
  return async () => {
    await db.transaction('rw', db.transfers, db.transactions, async () => {
      if (transfer) await db.transfers.put(transfer)
      if (fees.length) await db.transactions.bulkPut(fees)
    })
  }
}

export async function deleteContributionUndoable(id: number) {
  const c = await db.goalContributions.get(id)
  await db.goalContributions.delete(id)
  return async () => {
    if (c) await db.goalContributions.put(c)
  }
}

export async function deleteGoalUndoable(id: number) {
  let goal: Goal | undefined
  let contributions: GoalContribution[] = []
  await db.transaction('rw', db.goals, db.goalContributions, async () => {
    goal = await db.goals.get(id)
    contributions = await db.goalContributions.where('goalId').equals(id).toArray()
    await db.goalContributions.where('goalId').equals(id).delete()
    await db.goals.delete(id)
  })
  return async () => {
    await db.transaction('rw', db.goals, db.goalContributions, async () => {
      if (goal) await db.goals.put(goal)
      if (contributions.length) await db.goalContributions.bulkPut(contributions)
    })
  }
}

export async function deleteCategoryUndoable(id: number) {
  const c = await db.categories.get(id)
  await db.categories.delete(id)
  return async () => {
    if (c) await db.categories.put(c)
  }
}

export async function deleteAccountUndoable(id: number) {
  const a = await db.accounts.get(id)
  await db.accounts.delete(id)
  return async () => {
    if (a) await db.accounts.put(a)
  }
}
