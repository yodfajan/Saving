/**
 * Turns OCR text (slip or shop receipt) into a draft record, deciding whether a slip is
 * money out (expense), money in (income) or a move between your own accounts (transfer).
 * Pure functions, unit tested in slips.test.ts.
 */
import type { Account, Category, TxType } from '../db/db'
import { parseReceipt } from '../ocr/parseReceipt'
import { BANKS, parseSlip, type ParsedSlip, type SlipParty } from '../ocr/parseSlip'

export type DraftMode = TxType | 'transfer'

export interface Draft {
  mode: DraftMode
  isSlip: boolean
  amount?: number
  fee?: number
  date?: string
  merchant?: string
  categoryId?: number
  accountId?: number
  fromAccountId?: number
  toAccountId?: number
  slipRef?: string
  /** Fingerprint of the photo this draft was read from */
  imageHash?: string
  ocrText: string
  sure: { mode: boolean; amount: boolean; date: boolean }
}

const TITLE_STRIP = /^(?:นางสาว|นาง|นาย|น\.\s*ส\.?|mr\.?|mrs\.?|ms\.?|miss)\s*/i

export function normalizeName(s: string) {
  return s.trim().replace(TITLE_STRIP, '').toLowerCase().replace(/[\s.]/g, '')
}

/** Slips often cut the surname short ("สมชาย ใ"), so compare by prefix. */
export function nameMatches(slipName: string | undefined, owner: string) {
  if (!slipName) return false
  const a = normalizeName(slipName)
  const b = normalizeName(owner)
  if (a.length < 3 || b.length < 3) return false
  return b.startsWith(a) || a.startsWith(b)
}

/**
 * Are sender and receiver the same person? 'exact' when the names match fully,
 * 'likely' when one is the other cut short (slips often shorten the surname), else 'no'.
 * Needs a first name plus at least one letter of the surname on both sides.
 */
export function samePerson(a?: string, b?: string): 'exact' | 'likely' | 'no' {
  if (!a || !b) return 'no'
  const words = (s: string) => s.trim().replace(TITLE_STRIP, '').split(/\s+/).filter(Boolean)
  if (words(a).length < 2 || words(b).length < 2) return 'no'
  const x = normalizeName(a)
  const y = normalizeName(b)
  if (x.length < 4 || y.length < 4) return 'no'
  if (x === y) return 'exact'
  return x.startsWith(y) || y.startsWith(x) ? 'likely' : 'no'
}

function bankMatches(account: Account, bank?: string) {
  if (!bank) return false
  const re = BANKS.find((b) => b.name === bank)?.re
  return (re?.test(account.name) ?? false) || account.name.replace(/\s/g, '').includes(bank.replace(/\s/g, ''))
}

function digitsMatch(account: Account, party?: SlipParty) {
  const mine = account.slipDigits?.replace(/\D/g, '')
  return !!mine && mine.length >= 3 && !!party?.digits && (party.digits.includes(mine) || mine.includes(party.digits))
}

function bestAccount(party: SlipParty | undefined, accounts: Account[]) {
  let best: { account?: Account; score: number } = { score: 0 }
  if (!party) return best
  for (const a of accounts) {
    const score = (digitsMatch(a, party) ? 3 : 0) + (bankMatches(a, party.bank) ? 1 : 0)
    if (score > best.score) best = { account: a, score }
  }
  return best
}

export interface ClassifyContext {
  accounts: Account[]
  ownerNames: string[]
  categories: Category[]
  today?: Date
}

function otherCategory(categories: Category[], type: TxType) {
  const ofType = categories.filter((c) => c.type === type && c.key !== 'fee')
  return (ofType.find((c) => c.nameEn === 'Other') ?? ofType[0])?.id
}

export function buildDraft(text: string, ctx: ClassifyContext): Draft {
  const slip = parseSlip(text, ctx.today)
  if (!slip.isSlip) {
    const r = parseReceipt(text, ctx.today)
    return {
      mode: 'expense',
      isSlip: false,
      amount: r.amount,
      date: r.date,
      merchant: r.merchant,
      ocrText: text.trim(),
      sure: { mode: true, amount: r.confidence.amount === 'high', date: r.confidence.date === 'high' },
    }
  }
  return draftFromSlip(slip, text, ctx)
}

/** Classify an already-read slip (from on-device OCR or from AI) as expense, income or own transfer. */
export function draftFromSlip(slip: ParsedSlip, text: string, ctx: ClassifyContext): Draft {
  const { accounts, ownerNames } = ctx
  const isOwner = (p?: SlipParty) => ownerNames.some((n) => nameMatches(p?.name, n))
  const from = bestAccount(slip.from, accounts)
  const to = bestAccount(slip.to, accounts)
  const fromOwner = isOwner(slip.from)
  const toOwner = isOwner(slip.to)

  // Sender: my name, my slip digits, or (if the sender is not clearly someone else) my bank.
  const senderIsOther = ownerNames.length > 0 && !!slip.from?.name && !fromOwner
  const fromMine = fromOwner || from.score >= 3 || (!toOwner && !senderIsOther && from.score >= 1)
  // A top-up into an e-wallet is almost always paid from one of my own accounts.
  // Works without any accounts set up: the slip's receiver bank tells us it is a wallet.
  const toWallet = !!BANKS.find((b) => b.name === slip.to?.bank)?.wallet
  const topUpMine = slip.topUp && !senderIsOther && (to.account?.kind === 'ewallet' || toWallet)
  // My name on both sides, or the same person on both sides (works before any name is
  // set in Settings): money moved between my own accounts, e.g. to another bank.
  const same = samePerson(slip.from?.name, slip.to?.name)
  const ownByName = (fromOwner && toOwner) || (same !== 'no' && !senderIsOther)
  // Receiver: my name or slip digits; for a top-up, the e-wallet is enough.
  let toMine = toOwner || to.score >= 3 || topUpMine
  if (!ownByName && fromMine && toMine && from.account && from.account.id === to.account?.id) toMine = false

  const mode: DraftMode = ownByName || ((fromMine || topUpMine) && toMine) ? 'transfer' : toMine ? 'income' : 'expense'
  const strongFrom = fromOwner || from.score >= 3
  const strongTo = toOwner || to.score >= 3 || topUpMine
  const sureMode =
    mode === 'transfer'
      ? (fromOwner && toOwner) ||
        same === 'exact' || (topUpMine && strongFrom) || (!!from.account && !!to.account && from.account.id !== to.account.id && (strongFrom || strongTo))
      : mode === 'income'
        ? strongTo
        : strongFrom

  const party = mode === 'income' ? slip.from : slip.to
  return {
    mode,
    isSlip: true,
    amount: slip.amount,
    fee: slip.fee,
    date: slip.date,
    merchant: party?.name ?? party?.bank,
    categoryId: mode === 'transfer' ? undefined : otherCategory(ctx.categories, mode),
    accountId: mode === 'income' ? to.account?.id : mode === 'expense' ? from.account?.id : undefined,
    fromAccountId: mode === 'transfer' ? from.account?.id : undefined,
    toAccountId: mode === 'transfer' ? to.account?.id : undefined,
    slipRef: slip.ref,
    ocrText: text.trim(),
    sure: { mode: sureMode, amount: slip.amount !== undefined, date: slip.date !== undefined },
  }
}
