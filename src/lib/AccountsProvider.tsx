import { createContext, useMemo, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import type { Account } from '../db/db'
import { totalBalance } from './accounts'
import { loadBalances } from './balanceCache'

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
 * One live query for accounts and balances, shared by every screen and form.
 * Older months come from a cache (see balanceCache), so a save only re-reads recent records.
 */
export function AccountsProvider({ children }: { children: ReactNode }) {
  const data = useLiveQuery(() => loadBalances(), [])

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
