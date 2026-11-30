/**
 * The user's own Anthropic API key for AI slip reading.
 * Kept in localStorage on purpose: it never goes into backups or CSV exports,
 * and restoring a backup or deleting all records leaves it alone.
 */
import { useSyncExternalStore } from 'react'

const STORAGE_KEY = 'saving.anthropicKey'
const listeners = new Set<() => void>()

export function getAiKey(): string {
  try {
    return localStorage.getItem(STORAGE_KEY)?.trim() ?? ''
  } catch {
    return ''
  }
}

export function setAiKey(value: string) {
  try {
    if (value.trim()) localStorage.setItem(STORAGE_KEY, value.trim())
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* storage blocked: AI reading simply stays off */
  }
  listeners.forEach((l) => l())
}

function subscribe(l: () => void) {
  listeners.add(l)
  const onStorage = (e: StorageEvent) => e.key === STORAGE_KEY && l()
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(l)
    window.removeEventListener('storage', onStorage)
  }
}

/** True when a key is saved, so slips are read by AI. */
export function useAiEnabled() {
  return useSyncExternalStore(subscribe, () => getAiKey() !== '')
}

/** Show only the start and end of a key, e.g. "sk-ant-…9xQz". */
export function maskKey(k: string) {
  return k.length > 14 ? `${k.slice(0, 7)}…${k.slice(-4)}` : '••••'
}
