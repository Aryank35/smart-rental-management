import {
  ArrowLeftRight,
  Building2,
  Car,
  Gift,
  Hammer,
  Home,
  Key,
  Landmark,
  Lightbulb,
  Package,
  PaintRoller,
  PiggyBank,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TreePine,
  UserRound,
  Wallet,
  Wrench,
  Zap,
  Droplets,
  type LucideIcon,
} from 'lucide-react'
import type { BadgeProps } from '@/components/ui/badge'
import type {
  DebtStatus,
  PlanStatus,
  PotStatus,
  PotType,
  Recurrence,
  Scope,
  TransactionType,
} from './types'

/* --------------------------------- labels --------------------------------- */

export const potTypeLabels: Record<PotType, string> = {
  main: 'Main pot',
  expense: 'Running costs',
  savings: 'Saving up',
  owner: 'Owner',
  emergency: 'Emergency',
}

export const potTypeHints: Record<Exclude<PotType, 'main'>, string> = {
  expense: 'Money set aside for a recurring cost like maintenance or electricity.',
  savings: 'Building up towards something — painting, a new pump, a renovation.',
  owner: 'Money reserved for you to take out.',
  emergency: 'Kept back for the unexpected. Shown apart from spendable money.',
}

export const transactionTypeLabels: Record<TransactionType, string> = {
  income: 'Money in',
  expense: 'Spent',
  transfer: 'Moved between pots',
  owner_withdrawal: 'Owner withdrawal',
  debt: 'Owed',
  debt_settlement: 'Settlement',
}

export const scopeLabels: Record<Scope, string> = {
  common: 'Common',
  property: 'Property',
  tenant: 'Tenant',
  owner: 'Owner',
}

export const recurrenceLabels: Record<Recurrence, string> = {
  none: 'One-off',
  monthly: 'Every month',
  quarterly: 'Every 3 months',
  'half-yearly': 'Every 6 months',
  yearly: 'Every year',
}

export const PAYMENT_METHODS = ['Cash', 'Bank', 'UPI', 'Card', 'Net Banking', 'Other'] as const

/* --------------------------------- badges --------------------------------- */

export function potStatusBadge(status: PotStatus): {
  variant: BadgeProps['variant']
  label: string
} {
  switch (status) {
    case 'active':
      return { variant: 'success', label: 'Active' }
    case 'paused':
      return { variant: 'warning', label: 'Paused' }
    case 'completed':
      return { variant: 'info', label: 'Done' }
    case 'archived':
      return { variant: 'secondary', label: 'Archived' }
  }
}

export function debtStatusBadge(status: DebtStatus): {
  variant: BadgeProps['variant']
  label: string
} {
  switch (status) {
    case 'pending':
      return { variant: 'warning', label: 'Outstanding' }
    case 'partial':
      return { variant: 'info', label: 'Part paid' }
    case 'settled':
      return { variant: 'success', label: 'Settled' }
    case 'cancelled':
      return { variant: 'secondary', label: 'Cancelled' }
  }
}

export function planStatusBadge(status: PlanStatus): {
  variant: BadgeProps['variant']
  label: string
} {
  switch (status) {
    case 'planned':
      return { variant: 'info', label: 'Planned' }
    case 'recorded':
      return { variant: 'success', label: 'Recorded' }
    case 'cancelled':
      return { variant: 'secondary', label: 'Cancelled' }
  }
}

/* ---------------------------------- icons --------------------------------- */

/**
 * The icons a pot may wear.
 *
 * A fixed map rather than a dynamic lookup into lucide: the owner picks from
 * these, and an unknown name saved by an older build still renders something
 * sensible instead of crashing the pots board.
 */
export const POT_ICONS: Record<string, LucideIcon> = {
  Wallet,
  Home,
  Zap,
  Droplets,
  Wrench,
  Hammer,
  Landmark,
  ShieldAlert,
  ShieldCheck,
  UserRound,
  Sparkles,
  PaintRoller,
  Building2,
  PiggyBank,
  Car,
  TreePine,
  Gift,
  Package,
  Lightbulb,
  Key,
  ArrowLeftRight,
}

export const potIcon = (name: string): LucideIcon => POT_ICONS[name] ?? Wallet

export const POT_ICON_NAMES = Object.keys(POT_ICONS)

/* ---------------------------------- colour -------------------------------- */

export type PotColor = 'primary' | 'success' | 'warning' | 'info' | 'destructive' | 'secondary'

export const POT_COLORS: PotColor[] = [
  'primary',
  'success',
  'warning',
  'info',
  'destructive',
  'secondary',
]

/**
 * A pot's colour, in the four places it is used.
 *
 * `fill` and `line` draw the money sitting in the pot — a wash of colour rising
 * from the bottom of the card and the surface line across the top of it. They
 * are written as whole class names so Tailwind keeps them in the build.
 */
export const potAccent: Record<
  PotColor,
  { chip: string; bar: string; ring: string; fill: string; line: string }
> = {
  primary: {
    chip: 'bg-primary/10 text-primary',
    bar: 'bg-primary',
    ring: 'border-primary/40',
    fill: 'bg-primary/15',
    line: 'bg-primary/50',
  },
  success: {
    chip: 'bg-success/10 text-success',
    bar: 'bg-success',
    ring: 'border-success/40',
    fill: 'bg-success/15',
    line: 'bg-success/50',
  },
  warning: {
    chip: 'bg-warning/10 text-warning',
    bar: 'bg-warning',
    ring: 'border-warning/40',
    fill: 'bg-warning/15',
    line: 'bg-warning/50',
  },
  info: {
    chip: 'bg-info/10 text-info',
    bar: 'bg-info',
    ring: 'border-info/40',
    fill: 'bg-info/15',
    line: 'bg-info/50',
  },
  destructive: {
    chip: 'bg-destructive/10 text-destructive',
    bar: 'bg-destructive',
    ring: 'border-destructive/40',
    fill: 'bg-destructive/15',
    line: 'bg-destructive/50',
  },
  secondary: {
    chip: 'bg-secondary text-secondary-foreground',
    bar: 'bg-muted-foreground',
    ring: 'border-border',
    fill: 'bg-muted-foreground/15',
    line: 'bg-muted-foreground/50',
  },
}

/**
 * How full a pot is, 0–100.
 *
 * A pot is measured against what it was meant to hold: a savings pot against
 * its target, every other pot against what was put into it. The level falls as
 * money is spent, which is the way a container actually behaves — the opposite
 * of a progress bar that fills up as you use something.
 */
export function potFillLevel(pot: {
  type: PotType
  available: number
  allocated: number
  targetAmount: number
}) {
  const capacity = pot.type === 'savings' && pot.targetAmount > 0 ? pot.targetAmount : pot.allocated
  if (capacity <= 0) return 0
  return Math.min(Math.max((pot.available / capacity) * 100, 0), 100)
}

export const accentOf = (color: string) => potAccent[(color as PotColor) in potAccent ? (color as PotColor) : 'primary']

/** Fill colours for the charts, in the order slices are drawn. */
export const CHART_COLORS = [
  'hsl(var(--primary))',
  'hsl(var(--success))',
  'hsl(var(--warning))',
  'hsl(var(--info))',
  'hsl(var(--destructive))',
  'hsl(var(--muted-foreground))',
]

/* --------------------------------- months --------------------------------- */

/** Canonical month key for a date, e.g. "2026-08". Matches the server. */
export function monthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export const currentMonth = () => monthKey(new Date())

/** "2026-08" → "August 2026". */
export function monthLabel(key: string) {
  const [year, month] = key.split('-').map(Number)
  if (!year || !month) return key
  return new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' }).format(
    new Date(year, month - 1, 1)
  )
}

/** "2026-08" → "Aug 26", for chart axes where space is tight. */
export function shortMonthLabel(key: string) {
  const [year, month] = key.split('-').map(Number)
  if (!year || !month) return key
  return new Intl.DateTimeFormat('en-IN', { month: 'short', year: '2-digit' }).format(
    new Date(year, month - 1, 1)
  )
}

/** The `count` months ending this month, newest first — for a month picker. */
export function monthOptions(count = 18) {
  const now = new Date()
  return Array.from({ length: count }, (_, i) =>
    monthKey(new Date(now.getFullYear(), now.getMonth() - i, 1))
  )
}

/** The `count` months starting this month, oldest first — for planning ahead. */
export function futureMonthOptions(count = 24) {
  const now = new Date()
  return Array.from({ length: count }, (_, i) =>
    monthKey(new Date(now.getFullYear(), now.getMonth() + i, 1))
  )
}

/** Today as "YYYY-MM-DD", for a date input's default value. */
export function todayInput() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`
}

/** A signed amount, e.g. "+₹32,500" / "−₹1,200". */
export function formatSigned(amount: number, format: (n: number) => string) {
  if (amount === 0) return format(0)
  return `${amount > 0 ? '+' : '−'}${format(Math.abs(amount))}`
}
