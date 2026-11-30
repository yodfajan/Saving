/**
 * Account balances without re-reading every record on each change.
 *
 * Records older than a cutoff (start of last month) are summed once and cached in memory;
 * each refresh then reads only recent records. Dexie hooks drop the cache whenever an
 * older record is created, changed or deleted, and import/clear call invalidateBalances().
 * The live query still watches the old range through cheap index counts, so a change to
 * an old record re-runs it and rebuilds the cache.
 */
import { db, type Transaction, type Transfer } from '../db/db'
import { todayISO } from './format'
import { addMonths } from './summary'

type Sums = Map<number, number>
let cache: { cutoff: string; sums: Sums } | null = null

export function invalidateBalances() {
  cache = null
}

const dropIfOld = (date?: string) => {
  if (cache && date !== undefined && date < cache.cutoff) cache = null
}

let hooksInstalled = false
function installHooks() {
  if (hooksInstalled) return
  hooksInstalled = true
  for (const table of [db.transactions, db.transfers] as const) {
    const t = table as unknown as import('dexie').Table<Transaction | Transfer, number>
    t.hook('creating', (_pk, obj) => dropIfOld(obj.date))
    t.hook('updating', (mods, _pk, obj) => {
      dropIfOld(obj.date)
      dropIfOld((mods as { date?: string }).date)
    })
    t.hook('deleting', (_pk, obj) => dropIfOld(obj?.date))
  }
}
installHooks()

/** Net effect of records on each account (income +, expense -, transfers move money). */
export function sumsOf(txs: Transaction[], transfers: Transfer[], into: Sums = new Map()) {
  const add = (id: number | undefined, v: number) => {
    if (id != null) into.set(id, (into.get(id) ?? 0) + v)
  }
  for (const t of txs) add(t.accountId, t.type === 'income' ? t.amount : -t.amount)
  for (const t of transfers) {
    add(t.fromAccountId, -t.amount)
    add(t.toAccountId, t.amount)
  }
  return into
}

/** Start of last month: everything before this is cached. */
export function balanceCutoff(today = todayISO()) {
  return `${addMonths(today.slice(0, 7), -1)}-01`
}

export async function loadBalances(today = todayISO()) {
  const cutoff = balanceCutoff(today)
  // Watch the old range cheaply (index keys only) so edits there re-run the live query.
  await Promise.all([db.transactions.where('date').below(cutoff).count(), db.transfers.where('date').below(cutoff).count()])

  if (!cache || cache.cutoff !== cutoff) {
    const [oldTx, oldTr] = await Promise.all([db.transactions.where('date').below(cutoff).toArray(), db.transfers.where('date').below(cutoff).toArray()])
    cache = { cutoff, sums: sumsOf(oldTx, oldTr) }
  }
  const [accounts, recentTx, recentTr] = await Promise.all([
    db.accounts.orderBy('createdAt').toArray(),
    db.transactions.where('date').aboveOrEqual(cutoff).toArray(),
    db.transfers.where('date').aboveOrEqual(cutoff).toArray(),
  ])
  const recent = sumsOf(recentTx, recentTr)
  const balances = new Map<number, number>(
    accounts.map((a) => [a.id!, Math.round((a.openingBalance + (cache!.sums.get(a.id!) ?? 0) + (recent.get(a.id!) ?? 0)) * 100) / 100]),
  )
  return { accounts, balances }
}
