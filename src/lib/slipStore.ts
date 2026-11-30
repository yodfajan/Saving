import { db, type Transaction, type Transfer } from '../db/db'
import type { ScanPrefill } from '../pages/AddTransaction'
import { saveTransfer } from './transfers'
import type { ClassifyContext, Draft } from './slips'

export async function loadClassifyContext(): Promise<ClassifyContext & { accountsEnabled: boolean }> {
  const [accounts, categories, owner, enabled] = await Promise.all([
    db.accounts.orderBy('createdAt').toArray(),
    db.categories.toArray(),
    db.settings.get('ownerNames'),
    db.settings.get('accountsEnabled'),
  ])
  return { accounts, categories, ownerNames: (owner?.value as string[] | undefined) ?? [], accountsEnabled: enabled?.value === true }
}

/**
 * Without accounts, a transfer between my own money is not income or expense.
 * Only its fee (if any) can be recorded, as an expense in the Fees category.
 */
export function feeOnlyDraft(d: Draft, feeCategoryId: number | undefined, merchant: string): Draft | null {
  if (!d.fee || feeCategoryId == null) return null
  return { ...d, mode: 'expense', amount: d.fee, fee: undefined, categoryId: feeCategoryId, merchant, accountId: undefined, fromAccountId: undefined, toAccountId: undefined }
}

export type SavedRef = { kind: 'tx' | 'transfer'; id: number }

/**
 * exact: the same photo, or a slip with the same transaction reference, is already saved.
 * similar: a record with the same type, amount and date exists (maybe the same payment).
 */
export type Duplicate = { level: 'exact' | 'similar'; existing: SavedRef }

export async function findDuplicate(d: Pick<Draft, 'mode' | 'amount' | 'date' | 'slipRef' | 'imageHash'>): Promise<Duplicate | undefined> {
  const same = (x: { slipRef?: string; imageHash?: string }) =>
    (!!d.imageHash && x.imageHash === d.imageHash) || (!!d.slipRef && x.slipRef === d.slipRef)
  const tx = await db.transactions.filter(same).first()
  if (tx) return { level: 'exact', existing: { kind: 'tx', id: tx.id! } }
  const tr = await db.transfers.filter(same).first()
  if (tr) return { level: 'exact', existing: { kind: 'transfer', id: tr.id! } }

  if (d.amount == null || !d.date) return undefined
  if (d.mode === 'transfer') {
    const t = await db.transfers.where('date').equals(d.date).filter((x) => x.amount === d.amount).first()
    return t ? { level: 'similar', existing: { kind: 'transfer', id: t.id! } } : undefined
  }
  const t = await db.transactions
    .where('date')
    .equals(d.date)
    .filter((x) => x.type === d.mode && x.amount === d.amount && x.transferId == null)
    .first()
  return t ? { level: 'similar', existing: { kind: 'tx', id: t.id! } } : undefined
}

export const savedRefPath = (r: SavedRef) => (r.kind === 'tx' ? `/edit/${r.id}` : `/transfer/${r.id}`)

/** Prefill for the Add page; both forms get the slip data so switching tabs keeps it. */
export function draftToScanState(d: Draft, image: Blob | undefined, hasOwner: boolean): ScanPrefill {
  const prefill: Partial<Transaction> = {
    type: d.mode === 'transfer' ? 'expense' : d.mode,
    amount: d.amount,
    date: d.date,
    merchant: d.merchant,
    categoryId: d.categoryId,
    accountId: d.accountId ?? (d.mode === 'income' ? d.toAccountId : d.fromAccountId),
    paymentMethod: d.isSlip ? 'transfer' : undefined,
    receiptImage: image,
    ocrText: d.ocrText,
    slipRef: d.slipRef,
    imageHash: d.imageHash,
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
    imageHash: d.imageHash,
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
      imageHash: d.imageHash,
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
    imageHash: d.imageHash,
    createdAt,
  })
}
