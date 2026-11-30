/**
 * Prepares a receipt photo for Tesseract: fixes size, converts to grayscale
 * and stretches contrast. Tesseract does its own binarization, so we avoid a
 * hard threshold that breaks on uneven lighting.
 */
export async function preprocessImage(file: Blob): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file)
  const longest = Math.max(bitmap.width, bitmap.height)
  // Upscale small images, downscale huge phone photos.
  const scale = longest < 1200 ? 1200 / longest : Math.min(1, 2000 / longest)
  const w = Math.round(bitmap.width * scale)
  const h = Math.round(bitmap.height * scale)

  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, 0, 0, w, h)
  bitmap.close()

  const img = ctx.getImageData(0, 0, w, h)
  const px = img.data
  const gray = new Uint8ClampedArray(w * h)
  const hist = new Uint32Array(256)
  for (let i = 0, j = 0; i < px.length; i += 4, j++) {
    const g = (px[i] * 299 + px[i + 1] * 587 + px[i + 2] * 114) / 1000
    gray[j] = g
    hist[gray[j]]++
  }

  // Stretch between the 2nd and 98th percentile.
  const total = w * h
  let lo = 0
  let hi = 255
  for (let acc = 0, v = 0; v < 256; v++) {
    acc += hist[v]
    if (acc >= total * 0.02) {
      lo = v
      break
    }
  }
  for (let acc = 0, v = 255; v >= 0; v--) {
    acc += hist[v]
    if (acc >= total * 0.02) {
      hi = v
      break
    }
  }
  const range = Math.max(1, hi - lo)
  for (let i = 0, j = 0; i < px.length; i += 4, j++) {
    const v = ((gray[j] - lo) * 255) / range
    px[i] = px[i + 1] = px[i + 2] = v < 0 ? 0 : v > 255 ? 255 : v
  }
  ctx.putImageData(img, 0, 0)
  return canvas
}

/** Shrinks the original photo for storage with the transaction (keeps IndexedDB small). */
export async function compressForStorage(file: Blob, maxSide = 1400, quality = 0.8): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b ?? file), 'image/jpeg', quality))
}
