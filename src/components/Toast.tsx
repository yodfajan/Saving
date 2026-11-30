import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { useI18n } from '../i18n/I18nProvider'

interface ToastOptions {
  /** Shows an Undo button; the toast stays a little longer */
  undo?: () => Promise<unknown> | void
}

interface ToastState extends ToastOptions {
  id: number
  message: string
}

const ToastContext = createContext<(message: string, opts?: ToastOptions) => void>(() => {})

/** Short confirmation above the bottom nav, announced to screen readers, with optional Undo. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n()
  const [toast, setToast] = useState<ToastState>()
  const timer = useRef<number>()

  const startTimer = useCallback((id: number, ms: number) => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast((cur) => (cur?.id === id ? undefined : cur)), ms)
  }, [])

  const show = useCallback(
    (message: string, opts: ToastOptions = {}) => {
      const id = Date.now()
      setToast({ id, message, ...opts })
      // Undo stays long enough to read and reach (WCAG 2.2.1); paused while touched or focused.
      startTimer(id, opts.undo ? 10000 : 4000)
    },
    [startTimer],
  )
  const pause = () => window.clearTimeout(timer.current)
  const resume = () => toast && startTimer(toast.id, 4000)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-0 z-30 mx-auto max-w-lg px-4"
        style={{ bottom: 'calc(76px + env(safe-area-inset-bottom))' }}
        role="status"
        aria-live="polite"
      >
        {toast && (
          <div
            key={toast.id}
            className="toast-in pointer-events-auto flex min-h-12 items-center gap-3 rounded-xl bg-ink py-1 pr-1 pl-4 text-label text-page shadow-lg"
            onPointerEnter={pause}
            onPointerLeave={resume}
            onFocus={pause}
            onBlur={resume}
          >
            <CheckCircle2 size={18} className="shrink-0" aria-hidden />
            <span className="flex-1">{toast.message}</span>
            {toast.undo && (
              <button
                type="button"
                className="min-h-11 rounded-lg px-3 font-semibold underline-offset-4 hover:underline"
                onClick={async () => {
                  const undo = toast.undo!
                  setToast(undefined)
                  await undo()
                }}
              >
                {t('undo')}
              </button>
            )}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  return useContext(ToastContext)
}
