import { getAiKey } from '../lib/aiKey'
import { fingerprint } from '../lib/fingerprint'
import { todayISO } from '../lib/format'
import { buildDraft, type ClassifyContext, type Draft } from '../lib/slips'
import type { AiReadError } from './aiRead'
import { recognizeReceipt, type OcrProgress } from './ocrWorker'
import { compressForStorage, preprocessImage } from './preprocess'

export interface Analysis {
  draft: Draft
  stored: Blob
  /** Who read the photo */
  via: 'ai' | 'device'
  /** Set when AI reading was tried and failed, so on-device OCR was used instead */
  aiError?: AiReadError['reason']
}

/**
 * Read one photo (receipt or slip) and turn it into a draft record.
 * With an Anthropic key saved in Settings, Claude reads the photo; without one, or if that
 * fails, Tesseract reads it on the device. Either way the duplicate check that follows uses
 * the same photo fingerprint and slip reference.
 */
export async function analyzeImage(file: Blob, ctx: ClassifyContext, onProgress?: OcrProgress): Promise<Analysis> {
  const [stored, imageHash] = await Promise.all([compressForStorage(file), fingerprint(file)])
  const key = getAiKey()
  let aiError: AiReadError['reason'] | undefined
  if (key) {
    try {
      const { readWithAi } = await import('./aiRead')
      const draft = await readWithAi(stored, key, ctx, todayISO(ctx.today))
      return { draft: { ...draft, imageHash }, stored, via: 'ai' }
    } catch (e) {
      aiError = (e as AiReadError).reason ?? 'other'
      console.warn('AI reading failed, using on-device OCR', e)
    }
  }
  const canvas = await preprocessImage(file)
  const text = await recognizeReceipt(canvas, onProgress)
  return { draft: { ...buildDraft(text, ctx), imageHash }, stored, via: 'device', aiError }
}
