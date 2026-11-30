import { fingerprint } from '../lib/fingerprint'
import { buildDraft, type ClassifyContext, type Draft } from '../lib/slips'
import { recognizeReceipt, type OcrProgress } from './ocrWorker'
import { compressForStorage, preprocessImage } from './preprocess'

/** OCR one photo (receipt or slip) on the device and turn it into a draft record. */
export async function analyzeImage(
  file: Blob,
  ctx: ClassifyContext,
  onProgress?: OcrProgress,
): Promise<{ draft: Draft; stored: Blob }> {
  const [canvas, stored, imageHash] = await Promise.all([preprocessImage(file), compressForStorage(file), fingerprint(file)])
  const text = await recognizeReceipt(canvas, onProgress)
  return { draft: { ...buildDraft(text, ctx), imageHash }, stored }
}
