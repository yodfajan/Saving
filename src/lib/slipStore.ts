import { db, type Transaction, type Transfer } from '../db/db'
import type { ScanPrefill } from '../pages/AddTransaction'
import { saveTransfer } from './transfers'
import type { ClassifyContext, Draft } from './slips'

export async function loadClassifyContext(): Promise<ClassifyContext> {
  const [accounts, categories, owner] = await Promise.all([
    db.accounts.orderBy('createdAt').toArray(),
    db.categories.toArray(),
    db.settings.get('ownerNames'),
  ])
  return { accounts, categories, ownerNames: (owner?.value as string[] | undefined) ?? [] }
}

export type SavedRef = { kind: 'tx' | 'transfer'; id: number }

/** Finds a record already saved from the same slip (same transaction reference). */
export async function findBySlipRef(ref?: string): Promise<SavedRef | undefined> {
  if (!ref) return undefined
  const tx = await db.transactions.filter((t) => t.slipRef === ref).first()
  if (tx) return { kind: 'tx', id: tx.id! }
  const tr = await db.transfers.filter((t) => t.slipRef === ref).first()
  return tr ? { kind: 'transfer', id: tr.id! } : undefined
}

export const savedRefPath = (r: SavedRef) => (r.kind === 'tx' ? `/edit/${r.id}` : `/transfer/${r.id}`)

/** Prefill for the Add page; both forms get the slip data so switching tabs keeps it. */
export function draftToScanState(d: Draft, image: Blob | undefined, hasOwner: boolean): ScanPrefill {
  const prefill: Partial<Transaction> = {
    type: d.mode === 'income' ? 'income' : 'expense',
    amount: d.amount,
    date: d.date,
    merchant: d.merchant,
    categoryId: d.categoryId,
    accountId: d.accountId ?? (d.mode === 'income' ? d.toAccountId : d.fromAccountId),
    paymentMethod: d.isSlip ? 'transfer' : undefined,
    receiptImage: image,
    ocrText: d.ocrText,
    slipRef: d.slipRef,
  }
  const transfer: Partial<Transfer> = {
    fromAccountId: d.fromAccountId ?? (d.mode === 'expense' ? d.accountId : undefined),
    toAccountId: d.toAccountId ?? (d.mode === 'income' ? d.accountId : undefined),
    amount: d.amount,
    fee: d.fee,
    date: d.date,
    receiptImage: image,
    ocrText: d.ocrText,
    slipRef: d.slipRef,
  }
  return {
    mode: d.mode,
    prefill,
    transfer,
    lowConfidence: { amount: !d.sure.amount, date: !d.sure.date, merchant: true },
    slip: d.isSlip ? { sureMode: d.sure.mode, hasOwner } : undefined,
  }
}

/** Saves a reviewed draft from the batch import. */
export async function saveDraft(d: Draft, image: Blob | undefined) {
  const createdAt = Date.now()
  if (d.mode === 'transfer') {
    return saveTransfer({
      fromAccountId: d.fromAccountId!,
      toAccountId: d.toAccountId!,
      amount: d.amount!,
      fee: d.fee,
      date: d.date!,
      receiptImage: image,
      ocrText: d.ocrText,
      slipRef: d.slipRef,
      createdAt,
    })
  }
  return db.transactions.add({
    type: d.mode,
    amount: d.amount!,
    categoryId: d.categoryId!,
    accountId: d.accountId,
    date: d.date!,
    merchant: d.merchant,
    paymentMethod: d.isSlip ? 'transfer' : undefined,
    receiptImage: image,
    ocrText: d.ocrText,
    slipRef: d.slipRef,
    createdAt,
  })
}
