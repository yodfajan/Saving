import { useRef, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useI18n } from '../i18n/I18nProvider'
import { formatMonth, todayISO } from '../lib/format'
import { addMonths } from '../lib/summary'

/** Goes back in app history, or to a sensible parent when opened directly (installed app has no browser back). */
export function useGoBack(fallback = '/') {
  const navigate = useNavigate()
  return () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
    if (idx > 0) navigate(-1)
    else navigate(fallback, { replace: true })
  }
}

export function Page({
  title,
  action,
  back,
  children,
}: {
  title: ReactNode
  action?: ReactNode
  /** Parent route; shows a back button when set */
  back?: string
  children: ReactNode
}) {
  const { t } = useI18n()
  const goBack = useGoBack(back)
  return (
    <main className="px-4 pt-3">
      <header className="mb-4 flex min-h-12 items-center gap-1">
        {back !== undefined && (
          <IconButton label={t('back')} onClick={goBack} className="-ml-3">
            <ChevronLeft size={24} />
          </IconButton>
        )}
        <h1 className="min-w-0 flex-1 truncate text-heading font-bold">{title}</h1>
        {action}
      </header>
      {children}
    </main>
  )
}

export function IconButton({
  label,
  onClick,
  children,
  className = '',
  tone = 'default',
}: {
  label: string
  onClick: () => void
  children: ReactNode
  className?: string
  tone?: 'default' | 'danger'
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-surface-2 active:bg-surface-2 ${
        tone === 'danger' ? 'text-bad' : 'text-ink-2'
      } ${className}`}
    >
      {children}
    </button>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-line bg-surface p-4 ${className}`}>{children}</section>
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2 flex min-h-11 items-center justify-between gap-2">
      <h2 className="text-body font-semibold text-ink">{children}</h2>
      {action}
    </div>
  )
}

/** Small text link with a 44px tap area. */
export const linkCls =
  'inline-flex min-h-11 items-center px-2 -mx-2 text-label font-medium text-brand underline-offset-4 hover:underline'

export function MonthPicker({ month, onChange, as = 'control' }: { month: string; onChange: (m: string) => void; as?: 'control' | 'title' }) {
  const { lang, t } = useI18n()
  const isNow = month === todayISO().slice(0, 7)
  const label = formatMonth(month, lang)
  return (
    <div className={`flex items-center ${as === 'control' ? 'shrink-0 rounded-full border border-line bg-surface' : '-ml-3 min-w-0'}`}>
      <IconButton label={t('month_prev')} onClick={() => onChange(addMonths(month, -1))}>
        <ChevronLeft size={20} />
      </IconButton>
      {as === 'title' ? (
        <h1 className="min-w-0 truncate text-center text-heading font-bold" aria-live="polite">
          {label}
        </h1>
      ) : (
        <span className="min-w-24 text-center text-label font-medium" aria-live="polite">
          {label}
        </span>
      )}
      <IconButton label={t('month_next')} onClick={() => onChange(addMonths(month, 1))}>
        <ChevronRight size={20} />
      </IconButton>
      {!isNow && as === 'title' && (
        <button type="button" className={`${linkCls} ml-1`} onClick={() => onChange(todayISO().slice(0, 7))}>
          {t('thisMonth')}
        </button>
      )}
    </div>
  )
}

/**
 * Keyboard behaviour of a radio group: only the chosen item is in the Tab order,
 * arrow keys move (and select) within the group, disabled items are skipped.
 */
export function useRovingRadio(count: number, current: number, select: (i: number) => void, isDisabled?: (i: number) => boolean) {
  const refs = useRef<(HTMLElement | null)[]>([])
  const focusable = current >= 0 && !isDisabled?.(current) ? current : [...Array(count).keys()].find((i) => !isDisabled?.(i)) ?? 0
  return {
    ref: (i: number) => (el: HTMLElement | null) => {
      refs.current[i] = el
    },
    tabIndex: (i: number) => (i === focusable ? 0 : -1),
    onKeyDown: (i: number) => (e: React.KeyboardEvent) => {
      const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
      if (!dir) return
      e.preventDefault()
      let next = i
      for (let step = 0; step < count; step++) {
        next = (next + dir + count) % count
        if (!isDisabled?.(next)) break
      }
      select(next)
      refs.current[next]?.focus()
    },
  }
}

/** Single-choice switch. Radio-group semantics, arrow keys move the choice. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  size = 'md',
}: {
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  label?: string
  size?: 'md' | 'sm'
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const move = (from: number, dir: number) => {
    const next = (from + dir + options.length) % options.length
    onChange(options[next].value)
    refs.current[next]?.focus()
  }
  return (
    <div className="flex rounded-xl bg-surface-2 p-1" role="radiogroup" aria-label={label}>
      {options.map((o, i) => {
        const checked = value === o.value
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
                e.preventDefault()
                move(i, 1)
              } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
                e.preventDefault()
                move(i, -1)
              }
            }}
            className={`min-w-0 flex-1 rounded-lg px-2 ${size === 'sm' ? 'min-h-10 text-label' : 'min-h-11 text-label'} font-medium transition-colors duration-150 ${
              checked ? 'bg-surface text-ink shadow-sm' : 'text-ink-2'
            }`}
          >
            <span className="line-clamp-2 leading-tight">{o.label}</span>
          </button>
        )
      })}
    </div>
  )
}

export const inputCls =
  'w-full min-h-12 rounded-xl border border-field bg-surface px-3 py-2.5 text-body text-ink placeholder:text-muted outline-none focus:border-brand focus:ring-2 focus:ring-brand/30'

export const btnPrimary =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-primary-line bg-primary px-4 py-3 text-body font-semibold text-primary-ink disabled:opacity-50'

export const btnSecondary =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-field bg-surface px-4 py-3 text-body font-medium text-ink disabled:opacity-50'

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-label font-medium text-ink-2">{label}</span>
      {children}
      {hint}
    </label>
  )
}

/**
 * In-place confirmation for the rare destructive bulk actions (restore, delete everything,
 * discard read slips). Inline instead of a browser dialog; focus moves to the safe choice.
 */
export function InlineConfirm({
  message,
  confirmLabel,
  onConfirm,
  onCancel,
}: {
  message: string
  confirmLabel: string
  onConfirm: () => void
  onCancel: () => void
}) {
  const { t } = useI18n()
  return (
    <div className="rounded-xl border border-warn-line bg-warn-soft p-3" role="alertdialog" aria-label={message}>
      <p className="mb-3 text-label text-ink">{message}</p>
      <div className="flex gap-2">
        <button type="button" className={`${btnSecondary} flex-1`} onClick={onCancel} autoFocus>
          {t('goal_cancel')}
        </button>
        <button type="button" className={`${btnSecondary} flex-1 border-bad text-bad`} onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </div>
  )
}

/** On/off switch row with a label and optional hint; 48px tall. */
export function Switch({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl text-left"
    >
      <span className="min-w-0">
        <span className="block text-body font-medium text-ink">{label}</span>
        {hint && <span className="block text-caption text-muted">{hint}</span>}
      </span>
      <span
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors duration-150 ${checked ? 'bg-brand' : 'bg-surface-2 ring-1 ring-field ring-inset'}`}
        aria-hidden
      >
        <span
          className={`absolute top-1 h-5 w-5 rounded-full shadow-sm transition-transform duration-150 ${checked ? 'translate-x-6 bg-brand-ink' : 'translate-x-1 bg-surface'}`}
        />
      </span>
    </button>
  )
}

export function Hint({ children }: { children: ReactNode }) {
  return <span className="mt-1.5 block text-caption text-muted">{children}</span>
}

export function ProgressBar({ value, color, label }: { value: number; color?: string; label?: string }) {
  const pct = Math.max(0, Math.min(1, value)) * 100
  return (
    <div
      className="h-2 overflow-hidden rounded-full bg-surface-2"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
    >
      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: color ?? 'var(--brand)' }} />
    </div>
  )
}
