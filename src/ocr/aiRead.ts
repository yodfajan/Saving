/**
 * Reads a receipt or transfer slip photo with Claude (vision + structured output).
 * Used only when the user has saved their own Anthropic API key in Settings.
 * Only the photo and the category list are sent; owner names and accounts stay on the
 * device, and classification (expense / income / own transfer) still happens locally.
 */
import { z } from 'zod'
import type { Category } from '../db/db'
import { draftFromSlip, type ClassifyContext, type Draft } from '../lib/slips'
import { BANKS, type ParsedSlip } from './parseSlip'

export const AI_MODEL = 'claude-opus-5-5'

const BANK_NAMES = BANKS.map((b) => b.name) as [string, ...string[]]

const Party = z.object({
  name: z.string().nullable(),
  bank: z.enum(BANK_NAMES).nullable(),
  account_digits: z.string().nullable(),
})

const Reading = z.object({
  kind: z.enum(['transfer_slip', 'receipt', 'other']),
  amount: z.number().nullable(),
  fee: z.number().nullable(),
  date: z.string().nullable(),
  reference: z.string().nullable(),
  sender: Party.nullable(),
  receiver: Party.nullable(),
  top_up: z.boolean(),
  merchant: z.string().nullable(),
  category_id: z.number().int().nullable(),
  text: z.string(),
})
type Reading = z.infer<typeof Reading>

const SYSTEM = `You read photos of Thai shop receipts and bank or e-wallet transfer slips for a personal income and expense tracker. Return only what is printed on the photo; use null for anything you cannot read with confidence rather than guessing.

- kind: "transfer_slip" for a bank, PromptPay or e-wallet transfer or top-up confirmation; "receipt" for a shop, restaurant or bill receipt; "other" if the photo is neither.
- amount: the amount actually paid or transferred, in baht, as a number. For a receipt, the grand total after discounts and VAT.
- fee: a transfer fee if one is shown and above zero, else null.
- date: the transaction date as YYYY-MM-DD in the Gregorian calendar. Thai slips often use Buddhist Era years (2569 = 2026) and Thai month abbreviations; convert them.
- reference: the transaction reference / เลขที่รายการ, exactly as printed, for slips; null for receipts.
- sender / receiver (slips only): the printed name (keep Thai titles and any shortened surname as shown), the bank or wallet chosen from the allowed list, and the visible digits of the masked account or phone number (for "xxx-x-x1234-x" give "1234").
- top_up: true when the slip says it is a top-up (เติมเงิน), for example into TrueMoney.
- merchant: for a receipt, the shop name; for a slip, null.
- category_id: for a receipt, the id of the best matching expense category from the list in the message, or null if none fits well. For a slip, null.
- text: the key lines of the document as plain text (shop or bank, items or parties, total, date, reference), at most about 20 lines.`

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '')
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })
}

const isoDate = (s: string | null) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) && s >= '2000-01-01' ? s : undefined)
const money = (n: number | null) => (n != null && Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : undefined)
const clean = (s: string | null | undefined) => s?.trim() || undefined

/** Map the AI reading into the same Draft the on-device reader produces. Pure; unit tested. */
export function draftFromReading(r: Reading, ctx: ClassifyContext): Draft {
  const text = r.text.trim()
  if (r.kind === 'transfer_slip') {
    const party = (p: Reading['sender']) =>
      p ? { name: clean(p.name), bank: p.bank ?? undefined, digits: clean(p.account_digits)?.replace(/\D/g, '') || undefined } : undefined
    const slip: ParsedSlip = {
      isSlip: true,
      amount: money(r.amount),
      fee: money(r.fee),
      date: isoDate(r.date),
      ref: clean(r.reference)?.replace(/\s+/g, ''),
      from: party(r.sender),
      to: party(r.receiver),
      topUp: r.top_up,
    }
    return draftFromSlip(slip, text, ctx)
  }
  const cat = ctx.categories.find((c: Category) => c.id === r.category_id && c.type === 'expense')
  const amount = money(r.amount)
  const date = isoDate(r.date)
  return {
    mode: 'expense',
    isSlip: false,
    amount,
    date,
    merchant: clean(r.merchant),
    categoryId: cat?.id,
    ocrText: text,
    sure: { mode: r.kind === 'receipt', amount: amount !== undefined, date: date !== undefined },
  }
}

export class AiReadError extends Error {
  constructor(public reason: 'key' | 'limit' | 'network' | 'refused' | 'other', message?: string) {
    super(message ?? reason)
  }
}

/** Ask Claude to read the photo. Throws AiReadError; the caller falls back to on-device OCR. */
export async function readWithAi(image: Blob, apiKey: string, ctx: ClassifyContext, today: string): Promise<Draft> {
  // Loaded on first use so people without a key never download the SDK.
  const [{ default: Anthropic }, { zodOutputFormat }] = await Promise.all([
    import('@anthropic-ai/sdk'),
    import('@anthropic-ai/sdk/helpers/zod'),
  ])
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 1 })
  const categories = ctx.categories
    .filter((c) => c.type === 'expense')
    .map((c) => `${c.id}: ${c.nameEn} / ${c.nameTh}`)
    .join('\n')
  const mediaType = (['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(image.type) ? image.type : 'image/jpeg') as
    | 'image/jpeg'
    | 'image/png'
    | 'image/webp'
    | 'image/gif'

  try {
    const res = await client.beta.messages.parse({
      model: AI_MODEL,
      // If the model declines, the API re-runs the request on a suitable fallback model.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      max_tokens: 16000,
      system: SYSTEM,
      output_config: { effort: 'low', format: zodOutputFormat(Reading) },
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: mediaType, data: await toBase64(image) } },
            { type: 'text', text: `Today is ${today}.\nExpense categories (id: name):\n${categories}` },
          ],
        },
      ],
    })
    if (res.stop_reason === 'refusal') throw new AiReadError('refused')
    if (!res.parsed_output) throw new AiReadError('other', `no structured output (${res.stop_reason})`)
    return draftFromReading(res.parsed_output, ctx)
  } catch (e) {
    if (e instanceof AiReadError) throw e
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw new AiReadError('key')
    if (e instanceof Anthropic.RateLimitError) throw new AiReadError('limit')
    if (e instanceof Anthropic.APIConnectionError) throw new AiReadError('network')
    if (e instanceof Anthropic.APIError) throw new AiReadError('other', `API error ${e.status}`)
    throw new AiReadError('other', e instanceof Error ? e.message : String(e))
  }
}
