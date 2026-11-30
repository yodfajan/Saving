import { createWorker, type Worker } from 'tesseract.js'
import { setSetting } from '../db/db'

export type OcrProgress = (status: 'loading' | 'recognizing', progress: number) => void

let workerPromise: Promise<Worker> | null = null
let listener: OcrProgress | null = null

function getWorker() {
  if (!workerPromise) {
    workerPromise = createWorker(['tha', 'eng'], 1, {
      logger: (m) => {
        if (!listener) return
        listener(m.status === 'recognizing text' ? 'recognizing' : 'loading', m.progress ?? 0)
      },
    }).catch((err) => {
      workerPromise = null // allow a retry, e.g. after going back online
      throw err
    })
  }
  return workerPromise
}

/** Runs OCR on device. Only the engine and language data are downloaded (once, then cached). */
export async function recognizeReceipt(image: HTMLCanvasElement | Blob, onProgress?: OcrProgress) {
  listener = onProgress ?? null
  try {
    const worker = await getWorker()
    await worker.setParameters({ preserve_interword_spaces: '1' })
    const { data } = await worker.recognize(image)
    // Engine and language data are now cached; the scan screen can drop the download note.
    void setSetting('ocrReady', true)
    return data.text
  } finally {
    listener = null
  }
}
