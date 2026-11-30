/**
 * Keeping the family's records safe when they only live in this browser:
 * persistent storage, backup reminders and the iPhone "add to home screen" tip.
 */

const DAY = 24 * 60 * 60 * 1000

export type BackupReason = 'never' | 'old' | 'many'

/** When to remind about a backup. Pure function, unit tested. */
export function backupDue(s: {
  lastAt?: number
  recordsNow: number
  recordsAtBackup?: number
  snoozeUntil?: number
  now?: number
}): BackupReason | null {
  const now = s.now ?? Date.now()
  if (s.snoozeUntil && s.snoozeUntil > now) return null
  if (!s.lastAt) return s.recordsNow >= 10 ? 'never' : null
  const added = s.recordsNow - (s.recordsAtBackup ?? 0)
  if (added >= 50) return 'many'
  if (now - s.lastAt > 30 * DAY && added > 0) return 'old'
  return null
}

/** Ask the browser not to evict our data under storage pressure. */
export async function requestPersistentStorage(): Promise<boolean | undefined> {
  try {
    if (!navigator.storage?.persist) return undefined
    if (await navigator.storage.persisted()) return true
    return await navigator.storage.persist()
  } catch {
    return undefined
  }
}

export async function isStoragePersisted(): Promise<boolean | undefined> {
  try {
    return await navigator.storage?.persisted?.()
  } catch {
    return undefined
  }
}

export function isIOS() {
  const ua = navigator.userAgent
  return /iPhone|iPad|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1)
}

export function isStandalone() {
  return matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
}

/** Phones: offer the share sheet (Drive, LINE, Files). Elsewhere: a normal download. */
export async function shareOrDownload(blob: Blob, filename: string, download: (b: Blob, f: string) => void): Promise<boolean> {
  const file = new File([blob], filename, { type: blob.type })
  const coarse = matchMedia('(pointer: coarse)').matches
  if (coarse && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename })
      return true
    } catch (err) {
      // User closed the share sheet: not backed up.
      if ((err as DOMException)?.name === 'AbortError') return false
    }
  }
  download(blob, filename)
  return true
}
