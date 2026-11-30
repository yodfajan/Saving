import type { Account, Transaction, Transfer } from '../db/db'

const r2 = (n: number) => Math.round(n * 100) / 100

/**
 * Balance per account = opening balance + income - expense + transfers in - transfers out.
 * Transfers only move money between accounts; they never touch income/expense totals.
 */
export function computeBalances(accounts: Account[], txs: Transaction[], transfers: Transfer[]) {
  const bal = new Map<number, number>(accounts.map((a) => [a.id!, a.openingBalance]))
  const add = (id: number | undefined, v: number) => {
    if (id != null && bal.has(id)) bal.set(id, bal.get(id)! + v)
  }
  for (const t of txs) add(t.accountId, t.type === 'income' ? t.amount : -t.amount)
  for (const t of transfers) {
    add(t.fromAccountId, -t.amount)
    add(t.toAccountId, t.amount)
  }
  for (const [k, v] of bal) bal.set(k, r2(v))
  return bal
}

export function totalBalance(balances: Map<number, number>) {
  return r2([...balances.values()].reduce((s, v) => s + v, 0))
}

/** A transfer into an e-wallet reads as a top-up, anything else as a transfer. */
export function isTopUp(t: Transfer, accounts: Map<number, Account>) {
  return accounts.get(t.toAccountId)?.kind === 'ewallet'
}
