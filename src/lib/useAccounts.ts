import { useContext } from 'react'
import { AccountsContext } from './AccountsProvider'

/** Accounts with their current balances (shared live query, see AccountsProvider). */
export function useAccounts() {
  return useContext(AccountsContext)
}
