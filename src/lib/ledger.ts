/**
 * Passbook view of one account: every money movement with the balance after it.
 * Pure function, unit tested in ledger.test.ts.
 */
import type { Account, Transaction, Transfer } from '../db/db'

const r2 = (n: number) => Math.round(n * 100) / 100

export type LedgerEntry =
  | { kind: 'tx'; id: number; date: string; createdAt: number; amount: number; balance: number; tx: Transaction }
  | { kind: 'tr'; id: number; date: string; createdAt: number; amount: number; balance: number; tr: Transfer; fee: number; direction: 'out' | 'in' }

/** An entry before its running balance is known (Omit applied to each union member). */
type Unbalanced = LedgerEntry extends infer E ? (E extends LedgerEntry ? Omit<E, 'balance'> : never) : never

export interface Ledger {
  /** Balance at the start of the month ("brought forward") */
  opening: number
  /** Balance at the end of the month, or today for the current month */
  closing: number
  totalIn: number
  totalOut: number
  /** Newest first, like banking-app statements */
  entries: LedgerEntry[]
}

/**
 * @param txs income/expense records of this account (transfer fees included)
 * @param transfers transfers where this account is the source or the destination
 * @param month YYYY-MM
 */
export function buildLedger(account: Account, txs: Transaction[], transfers: Transfer[], month: string): Ledger {
  const id = account.id!
  const feeByTransfer = new Map<number, number>()
  for (const t of txs) if (t.transferId != null) feeByTransfer.set(t.transferId, (feeByTransfer.get(t.transferId) ?? 0) + t.amount)

  // A transfer fee is shown inside its transfer line, not as a line of its own.
  const all: Unbalanced[] = [
    ...txs
      .filter((t) => t.transferId == null)
      .map((tx) => ({ kind: 'tx' as const, id: tx.id!, date: tx.date, createdAt: tx.createdAt, amount: tx.type === 'income' ? tx.amount : -tx.amount, tx })),
    ...transfers.map((tr) => {
      const out = tr.fromAccountId === id
      const fee = out ? (feeByTransfer.get(tr.id!) ?? 0) : 0
      return { kind: 'tr' as const, id: tr.id!, date: tr.date, createdAt: tr.createdAt, amount: out ? -(tr.amount + fee) : tr.amount, tr, fee, direction: out ? ('out' as const) : ('in' as const) }
    }),
  ]
  // Fees whose transfer is missing (should not happen) still count.
  for (const t of txs) {
    if (t.transferId != null && !transfers.some((tr) => tr.id === t.transferId)) {
      all.push({ kind: 'tx', id: t.id!, date: t.date, createdAt: t.createdAt, amount: -t.amount, tx: t })
    }
  }

  all.sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt || a.id - b.id)

  let balance = account.openingBalance
  let opening = balance
  let totalIn = 0
  let totalOut = 0
  const inMonth: LedgerEntry[] = []
  for (const e of all) {
    const m = e.date.slice(0, 7)
    if (m < month) {
      balance += e.amount
      opening = balance
      continue
    }
    if (m > month) break
    balance += e.amount
    if (e.amount >= 0) totalIn += e.amount
    else totalOut -= e.amount
    inMonth.push({ ...e, balance: r2(balance) } as LedgerEntry)
  }
  const closing = inMonth.length ? inMonth[inMonth.length - 1].balance : r2(opening)
  return { opening: r2(opening), closing, totalIn: r2(totalIn), totalOut: r2(totalOut), entries: inMonth.reverse() }
}
