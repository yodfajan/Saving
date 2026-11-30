import {
  Banknote,
  BookOpen,
  Briefcase,
  Car,
  ChartCandlestick,
  Clapperboard,
  Coffee,
  CreditCard,
  Dog,
  Gift,
  House,
  Landmark,
  Laptop,
  LifeBuoy,
  Package,
  PiggyBank,
  Pill,
  Plane,
  Receipt,
  ShoppingBag,
  Smartphone,
  Soup,
  Store,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import type { AccountKind } from '../db/db'
import { OTHER_COLOR, PALETTE } from '../db/seed'

/**
 * Categories store an emoji key (kept for existing data and backups);
 * the UI draws a matching line icon so it looks the same on every phone.
 */
export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  '💼': Briefcase,
  '🏪': Store,
  '💻': Laptop,
  '📈': TrendingUp,
  '💰': Wallet,
  '🍜': Soup,
  '🚗': Car,
  '🛍️': ShoppingBag,
  '🧾': Receipt,
  '💊': Pill,
  '🎬': Clapperboard,
  '📦': Package,
  '🏧': Landmark,
  '☕': Coffee,
  '🏠': House,
  '📚': BookOpen,
  '✈️': Plane,
  '🐶': Dog,
  '🎁': Gift,
  '🐷': PiggyBank,
  '💳': CreditCard,
  '🛟': LifeBuoy,
  '📊': ChartCandlestick,
}

export function CategoryIcon({ icon, size = 18, className }: { icon?: string; size?: number; className?: string }) {
  const Icon = (icon && CATEGORY_ICONS[icon]) || Package
  return <Icon size={size} strokeWidth={1.75} className={className} aria-hidden />
}

const ACCOUNT_ICONS: Record<AccountKind, LucideIcon> = {
  bank: Landmark,
  ewallet: Smartphone,
  cash: Banknote,
  other: CreditCard,
}

export function AccountIcon({ kind, size = 18, className }: { kind: AccountKind; size?: number; className?: string }) {
  const Icon = ACCOUNT_ICONS[kind]
  return <Icon size={size} strokeWidth={1.75} className={className} aria-hidden />
}

/** Stored palette hex -> theme-aware CSS variable (dark mode gets its own steps). */
export function catColor(stored?: string) {
  const i = stored ? PALETTE.indexOf(stored) : -1
  if (i >= 0) return `var(--cat-${i + 1})`
  return !stored || stored === OTHER_COLOR ? 'var(--cat-other)' : stored
}

/** A soft wash of a colour for icon backgrounds. */
export function tint(color: string, percent = 16) {
  return `color-mix(in oklch, ${color} ${percent}%, transparent)`
}

/** Round icon badge used in lists. */
export function IconBadge({ color, children, size = 40 }: { color: string; children: React.ReactNode; size?: number }) {
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full"
      style={{ width: size, height: size, background: tint(color), color: `color-mix(in oklch, ${color} 70%, var(--ink))` }}
      aria-hidden
    >
      {children}
    </span>
  )
}
