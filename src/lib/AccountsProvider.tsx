import { createContext, useMemo, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Account } from '../db/db'
import { computeBalances, totalBalance } from './accounts'

export interface AccountsValue {
  loaded: boolean
  accounts: Account[]
  byId: Map<number, Account>
  balances: Map<number, number>
  total: number
}

const empty: AccountsValue = { loaded: false, accounts: [], byId: new Map(), balances: new Map(), total: 0 }
export const AccountsContext = createContext<AccountsValue>(empty)

/**
 * One live query for accounts and balances, shared by every screen and form
 * (instead of each component re-reading all transactions on its own).
 */
export function AccountsProvider({ children }: { children: ReactNode }) {
  const data = useLiveQuery(async () => {
    const [accounts, txs, transfers] = await Promise.all([
      db.accounts.orderBy('createdAt').toArray(),
      db.transactions.toArray(),
      db.transfers.toArray(),
    ])
    return { accounts, balances: computeBalances(accounts, txs, transfers) }
  }, [])

  const value = useMemo<AccountsValue>(() => {
    if (!data) return empty
    return {
      loaded: true,
      accounts: data.accounts,
      byId: new Map(data.accounts.map((a) => [a.id!, a])),
      balances: data.balances,
      total: totalBalance(data.balances),
    }
  }, [data])

  return <AccountsContext.Provider value={value}>{children}</AccountsContext.Provider>
}
