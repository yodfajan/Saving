import { useLiveQuery } from 'dexie-react-hooks'
import { db, getSetting } from '../db/db'

/**
 * Saving is an income/expense tracker. Bank and e-wallet accounts, transfers and the
 * passbook are optional and hidden unless turned on in Settings (off by default).
 */
export function useAccountsEnabled() {
  return useLiveQuery(async () => (await db.settings.get('accountsEnabled'))?.value === true, []) ?? false
}

export function accountsEnabled() {
  return getSetting<boolean>('accountsEnabled', false)
}
