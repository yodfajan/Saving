import Dexie, { type EntityTable } from 'dexie'
import { CREDIT_CARD_CATEGORY, SAVING_CATEGORIES, defaultAccount, defaultCategories } from './seed'

/** 'saving' is money put aside (investment, emergency fund): not income, not expense. */
export type TxType = 'income' | 'expense' | 'saving'
export type AccountKind = 'bank' | 'ewallet' | 'cash' | 'other'

export interface Account {
  id?: number
  name: string
  kind: AccountKind
  /** Balance before any record in this app */
  openingBalance: number
  /** Digits of this account as printed (masked) on transfer slips, e.g. "1234" */
  slipDigits?: string
  color: string
  createdAt: number
}

/** Money moved between own accounts. Never counted as income or expense. */
export interface Transfer {
  id?: number
  fromAccountId: number
  toAccountId: number
  amount: number
  /** Transfer fee, paid from the source account. Recorded as a linked expense. */
  fee?: number
  date: string
  note?: string
  receiptImage?: Blob
  ocrText?: string
  /** Transaction reference printed on the slip, used to skip duplicates */
  slipRef?: string
  /** Fingerprint of the original photo, used to skip duplicates */
  imageHash?: string
  createdAt: number
}

export interface Transaction {
  id?: number
  type: TxType
  amount: number
  categoryId: number
  accountId?: number
  /** Local date as YYYY-MM-DD */
  date: string
  note?: string
  merchant?: string
  paymentMethod?: string
  receiptImage?: Blob
  ocrText?: string
  /** Set when this expense is the fee of a transfer; edited through that transfer. */
  transferId?: number
  /** Transaction reference printed on the slip, used to skip duplicates */
  slipRef?: string
  /** Fingerprint of the original photo, used to skip duplicates */
  imageHash?: string
  /** Set when this record belongs to a monthly recurring entry */
  recurringId?: number
  createdAt: number
}

/** A monthly repeating income or expense (salary, rent, bills). Never saved automatically. */
export interface Recurring {
  id?: number
  type: TxType
  amount: number
  categoryId: number
  accountId?: number
  merchant?: string
  note?: string
  /** Day of month it is due (clamped to the month's last day) */
  day: number
  active: boolean
  /** Last month (YYYY-MM) that was saved or skipped */
  lastMonth?: string
  createdAt: number
}

export interface Category {
  id?: number
  /** Built-in category identifier, e.g. 'fee' */
  key?: string
  type: TxType
  nameTh: string
  nameEn: string
  icon: string
  color: string
}

export interface Goal {
  id?: number
  name: string
  targetAmount: number
  targetDate?: string
  color: string
  createdAt: number
}

export interface GoalContribution {
  id?: number
  goalId: number
  /** Positive = deposit, negative = withdrawal */
  amount: number
  date: string
  note?: string
}

export interface Setting {
  key: string
  value: unknown
}

export class SavingDB extends Dexie {
  transactions!: EntityTable<Transaction, 'id'>
  categories!: EntityTable<Category, 'id'>
  goals!: EntityTable<Goal, 'id'>
  goalContributions!: EntityTable<GoalContribution, 'id'>
  settings!: EntityTable<Setting, 'key'>
  accounts!: EntityTable<Account, 'id'>
  transfers!: EntityTable<Transfer, 'id'>
  recurring!: EntityTable<Recurring, 'id'>

  constructor() {
    super('saving-app')
    this.version(1).stores({
      transactions: '++id, type, date, categoryId, createdAt',
      categories: '++id, type',
      goals: '++id, createdAt',
      goalContributions: '++id, goalId, date',
      settings: 'key',
    })
    this.version(2)
      .stores({
        transactions: '++id, type, date, categoryId, accountId, createdAt',
        accounts: '++id, kind, createdAt',
        transfers: '++id, date, fromAccountId, toAccountId, createdAt',
      })
      .upgrade(async (tx) => {
        // Existing records move into a default Cash account.
        const cashId = await tx.table('accounts').add({ ...defaultAccount, createdAt: Date.now() })
        await tx
          .table('transactions')
          .toCollection()
          .modify((t: Transaction) => {
            t.accountId = cashId as number
          })
      })
    this.version(3).stores({
      transactions: '++id, type, date, categoryId, accountId, transferId, createdAt',
    })
    this.version(4).stores({
      transactions: '++id, type, date, categoryId, accountId, transferId, recurringId, createdAt',
      recurring: '++id, createdAt',
    })
    this.version(5)
      .stores({})
      .upgrade(async (tx) => {
        // Existing phones get the credit card and saving categories (skipped if a same-named one exists).
        const cats = tx.table('categories')
        const existing = (await cats.toArray()) as Category[]
        const has = (c: Omit<Category, 'id'>) =>
          existing.some((e) => (c.key && e.key === c.key) || (e.type === c.type && (e.nameEn === c.nameEn || e.nameTh === c.nameTh)))
        const missing = [{ type: 'expense' as const, key: 'creditCard', ...CREDIT_CARD_CATEGORY }, ...SAVING_CATEGORIES].filter((c) => !has(c))
        if (missing.length) await cats.bulkAdd(missing)
      })
    this.on('populate', (tx) => {
      tx.table('categories').bulkAdd(defaultCategories)
      tx.table('accounts').add({ ...defaultAccount, createdAt: Date.now() })
    })
  }
}

export const db = new SavingDB()

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const row = await db.settings.get(key)
  return row === undefined ? fallback : (row.value as T)
}

export function setSetting(key: string, value: unknown) {
  return db.settings.put({ key, value })
}
