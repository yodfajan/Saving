import { db, type Transaction } from '../db/db'
import { defaultAccount, defaultCategories } from '../db/seed'
import type { Lang } from '../i18n/I18nProvider'
import { shareOrDownload } from './backup'
import { invalidateBalances } from './balanceCache'
import { categoryName, todayISO } from './format'

const BACKUP_FORMAT = 'saving-app-backup'
const ALL_TABLES = () => [db.transactions, db.categories, db.goals, db.goalContributions, db.settings, db.accounts, db.transfers, db.recurring]

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result as string)
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })
}

async function dataUrlToBlob(url: string) {
  return (await fetch(url)).blob()
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function exportCSV(lang: Lang) {
  const [txs, cats, accounts, transfers] = await Promise.all([
    db.transactions.toArray(),
    db.categories.toArray(),
    db.accounts.toArray(),
    db.transfers.toArray(),
  ])
  const catMap = new Map(cats.map((c) => [c.id, c]))
  const accName = (id?: number) => accounts.find((a) => a.id === id)?.name ?? ''
  const esc = (v: unknown) => {
    const s = v == null ? '' : String(v)
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const header = ['date', 'type', 'amount', 'category', 'account', 'to_account', 'merchant', 'note', 'payment_method', 'has_receipt']
  const rows: { date: string; cells: unknown[] }[] = [
    ...txs.map((t) => ({
      date: t.date,
      cells: [t.date, t.type, t.amount.toFixed(2), categoryName(catMap.get(t.categoryId), lang), accName(t.accountId), '', t.merchant, t.note, t.paymentMethod, t.receiptImage ? 'yes' : 'no'],
    })),
    ...transfers.map((t) => ({
      date: t.date,
      cells: [t.date, 'transfer', t.amount.toFixed(2), '', accName(t.fromAccountId), accName(t.toAccountId), '', t.note, '', 'no'],
    })),
  ].sort((a, b) => a.date.localeCompare(b.date))
  // BOM so Excel opens Thai text correctly.
  const csv = '﻿' + [header.join(','), ...rows.map((r) => r.cells.map(esc).join(','))].join('\r\n')
  downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `saving-${todayISO()}.csv`)
}

/** Backs everything up to one JSON file. Returns false if the user cancelled sharing. */
export async function exportJSON(): Promise<boolean> {
  const [transactions, categories, goals, goalContributions, allSettings, accounts, transfers, recurring] = await Promise.all(
    ALL_TABLES().map((t) => t.toArray()),
  )
  // Backup bookkeeping is about this device, not part of the data.
  const settings = (allSettings as { key: string }[]).filter((s) => !BACKUP_KEYS.includes(s.key))
  const txOut = await Promise.all(
    (transactions as Transaction[]).map(async (t) => ({
      ...t,
      receiptImage: t.receiptImage ? await blobToDataUrl(t.receiptImage) : undefined,
    })),
  )
  const backup = {
    format: BACKUP_FORMAT,
    version: 2,
    exportedAt: new Date().toISOString(),
    data: { transactions: txOut, categories, goals, goalContributions, settings, accounts, transfers, recurring },
  }
  const done = await shareOrDownload(
    new Blob([JSON.stringify(backup)], { type: 'application/json' }),
    `saving-backup-${todayISO()}.json`,
    downloadBlob,
  )
  if (done) {
    await db.settings.bulkPut([
      { key: 'lastBackupAt', value: Date.now() },
      { key: 'backupRecordCount', value: transactions.length + transfers.length },
      { key: 'backupSnoozeUntil', value: undefined },
    ])
  }
  return done
}

export const BACKUP_KEYS = ['lastBackupAt', 'backupRecordCount', 'backupSnoozeUntil', 'iosTipDismissed']

/** Replaces all data with the backup. Throws if the file is not a valid backup. */
export async function importJSON(file: File) {
  const parsed = JSON.parse(await file.text())
  if (parsed?.format !== BACKUP_FORMAT || !parsed.data || !Array.isArray(parsed.data.transactions)) {
    throw new Error('invalid backup')
  }
  const d = parsed.data
  let transactions: Transaction[] = await Promise.all(
    d.transactions.map(async (t: Transaction & { receiptImage?: string }) => ({
      ...t,
      receiptImage: typeof t.receiptImage === 'string' ? await dataUrlToBlob(t.receiptImage) : undefined,
    })),
  )
  let accounts = Array.isArray(d.accounts) ? d.accounts : []
  if (!accounts.length) {
    // Backup from before accounts existed: put everything in Cash.
    accounts = [{ ...defaultAccount, id: 1, createdAt: Date.now() }]
    transactions = transactions.map((t) => ({ ...t, accountId: 1 }))
  }
  // clear() skips Dexie hooks, so reset the cached balances explicitly.
  invalidateBalances()
  await db.transaction('rw', ALL_TABLES(), async () => {
    await Promise.all(ALL_TABLES().map((t) => t.clear()))
    await db.transactions.bulkPut(transactions)
    await db.categories.bulkPut(d.categories ?? [])
    await db.goals.bulkPut(d.goals ?? [])
    await db.goalContributions.bulkPut(d.goalContributions ?? [])
    await db.settings.bulkPut(d.settings ?? [])
    await db.accounts.bulkPut(accounts)
    await db.transfers.bulkPut(d.transfers ?? [])
    await db.recurring.bulkPut(d.recurring ?? [])
    // The file just restored is itself a backup of exactly this data.
    await db.settings.bulkPut([
      { key: 'lastBackupAt', value: Date.now() },
      { key: 'backupRecordCount', value: transactions.length + (d.transfers?.length ?? 0) },
    ])
  })
  invalidateBalances()
}

export async function clearAll() {
  invalidateBalances()
  await db.transaction('rw', ALL_TABLES(), async () => {
    await Promise.all(ALL_TABLES().map((t) => t.clear()))
    await db.categories.bulkAdd(defaultCategories)
    await db.accounts.add({ ...defaultAccount, createdAt: Date.now() })
  })
  invalidateBalances()
}
