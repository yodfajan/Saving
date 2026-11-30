import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { computeBalances, totalBalance } from './accounts'

/** Live list of accounts with their current balances. */
export function useAccounts() {
  const data = useLiveQuery(async () => {
    const [accounts, txs, transfers] = await Promise.all([
      db.accounts.orderBy('createdAt').toArray(),
      db.transactions.toArray(),
      db.transfers.toArray(),
    ])
    return { accounts, balances: computeBalances(accounts, txs, transfers) }
  }, [])
  return useMemo(() => {
    const accounts = data?.accounts ?? []
    const balances = data?.balances ?? new Map<number, number>()
    return {
      loaded: data !== undefined,
      accounts,
      byId: new Map(accounts.map((a) => [a.id!, a])),
      balances,
      total: totalBalance(balances),
    }
  }, [data])
}
