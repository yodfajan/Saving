import { db, type Transaction, type Transfer } from '../db/db'
import { FEE_CATEGORY } from '../db/seed'

/** The built-in "Fees" expense category, recreated if the user deleted it. */
export async function getFeeCategoryId() {
  const existing = await db.categories.filter((c) => c.key === 'fee').first()
  if (existing) return existing.id!
  return (await db.categories.add({ type: 'expense', key: 'fee', ...FEE_CATEGORY })) as number
}

/**
 * Saves a transfer. Its fee (if any) is kept as one linked expense on the source account,
 * so it shows up in expense totals and the account balance, while the transfer itself does not.
 */
export async function saveTransfer(t: Transfer): Promise<number> {
  return db.transaction('rw', db.transfers, db.transactions, db.categories, db.accounts, async () => {
    const fee = t.fee && t.fee > 0 ? Math.round(t.fee * 100) / 100 : undefined
    const id = (await db.transfers.put({ ...t, fee })) as number
    const linked = await db.transactions.where('transferId').equals(id).first()

    if (fee) {
      const [from, to] = await Promise.all([db.accounts.get(t.fromAccountId), db.accounts.get(t.toAccountId)])
      const feeTx: Transaction = {
        ...(linked?.id != null ? { id: linked.id } : {}),
        type: 'expense',
        amount: fee,
        categoryId: linked?.categoryId ?? (await getFeeCategoryId()),
        accountId: t.fromAccountId,
        date: t.date,
        note: `${from?.name ?? ''} → ${to?.name ?? ''}`,
        transferId: id,
        createdAt: linked?.createdAt ?? Date.now(),
      }
      await db.transactions.put(feeTx)
    } else if (linked) {
      await db.transactions.delete(linked.id!)
    }
    return id
  })
}

/** Deletes a transfer together with its fee expense. */
export async function deleteTransfer(id: number) {
  await db.transaction('rw', db.transfers, db.transactions, async () => {
    await db.transactions.where('transferId').equals(id).delete()
    await db.transfers.delete(id)
  })
}
