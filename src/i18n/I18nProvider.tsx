import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, setSetting } from '../db/db'
import { en, type Dict } from './en'
import { th } from './th'

export type Lang = 'th' | 'en'
type Key = keyof Dict

interface I18nValue {
  lang: Lang
  setLang: (l: Lang) => void
  t: (key: Key, vars?: Record<string, string | number>) => string
}

const dicts: Record<Lang, Dict> = { th, en }
const I18nContext = createContext<I18nValue | null>(null)

export function I18nProvider({ children }: { children: ReactNode }) {
  const row = useLiveQuery(() => db.settings.get('language'), [])
  const lang: Lang = row?.value === 'en' ? 'en' : 'th'

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  const t = useCallback(
    (key: Key, vars?: Record<string, string | number>) => {
      let s: string = dicts[lang][key] ?? en[key]
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v))
      return s
    },
    [lang],
  )

  const value = useMemo<I18nValue>(
    () => ({ lang, t, setLang: (l) => void setSetting('language', l) }),
    [lang, t],
  )
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n() {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider')
  return ctx
}
