import type { LucideIcon } from 'lucide-react'
import { AlertTriangle, Info, TriangleAlert } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { cn, formatCurrency } from '@/lib/utils'
import { accentOf, potFillLevel, potIcon, potStatusBadge } from '@/features/finance/utils'
import type { FinanceAlert, Pot } from '@/features/finance/types'

/**
 * Shared pieces for the Finance screens.
 *
 * The house's money is meant to be readable at a glance, so these lean on size,
 * colour and a filled bar rather than on rows of figures.
 */

type Tone = 'neutral' | 'positive' | 'negative' | 'reserved' | 'attention'

const toneChip: Record<Tone, string> = {
  neutral: 'bg-primary/10 text-primary',
  positive: 'bg-success/10 text-success',
  negative: 'bg-destructive/10 text-destructive',
  reserved: 'bg-info/10 text-info',
  attention: 'bg-warning/10 text-warning',
}

const toneValue: Record<Tone, string> = {
  neutral: 'text-foreground',
  positive: 'text-success',
  negative: 'text-destructive',
  reserved: 'text-foreground',
  attention: 'text-warning',
}

/** A headline figure: what it is, how much, and one line of plain English. */
export function MoneyStat({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'neutral',
  large,
}: {
  label: string
  value: string | number
  hint?: string
  icon: LucideIcon
  tone?: Tone
  /** Use for the one figure that matters most on the screen. */
  large?: boolean
}) {
  return (
    <Card className="hover-lift relative overflow-hidden">
      <span
        aria-hidden
        className="pointer-events-none absolute -right-8 -top-10 size-24 rounded-full bg-brand-soft blur-2xl"
      />
      <CardContent className="relative p-4">
        <span
          className={cn(
            'flex size-9 items-center justify-center rounded-lg ring-1 ring-inset ring-foreground/[0.06]',
            toneChip[tone]
          )}
        >
          <Icon className="size-[1.15rem]" />
        </span>
        <p className="mt-3 text-xs font-medium text-muted-foreground">{label}</p>
        <p
          className={cn(
            'tabular mt-1 font-bold leading-tight tracking-tight',
            large ? 'text-2xl sm:text-3xl' : 'text-xl sm:text-2xl',
            toneValue[tone]
          )}
        >
          {value}
        </p>
        {hint && <p className="mt-1 text-[11px] leading-snug text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  )
}

/** A filled bar. `value`/`max` in the same unit; over-fill reads as overspent. */
export function MoneyBar({
  value,
  max,
  className,
  barClassName,
}: {
  value: number
  max: number
  className?: string
  barClassName?: string
}) {
  const pct = max > 0 ? Math.min((value / max) * 100, 100) : 0
  const over = max > 0 && value > max
  return (
    <div className={cn('h-2 w-full overflow-hidden rounded-full bg-muted', className)}>
      <div
        className={cn(
          'h-full rounded-full transition-[width] duration-500',
          over ? 'bg-destructive' : barClassName
        )}
        style={{ width: `${Math.max(pct, value > 0 ? 3 : 0)}%` }}
      />
    </div>
  )
}

/**
 * One pot, drawn as a pot.
 *
 * The card is the container and the money is what is in it: a wash of colour
 * rising from the bottom to the level the pot is actually filled to, with a
 * surface line across the top of it. Spending lowers the level, the way a real
 * container behaves — the opposite of a progress bar, which fills up as you use
 * something and reads backwards for money.
 *
 * A savings pot is measured against its target, every other pot against what
 * was put into it, because those are the two different questions the owner has.
 */
export function PotCard({
  pot,
  onClick,
  className,
}: {
  pot: Pot
  onClick?: () => void
  className?: string
}) {
  const Icon = potIcon(pot.icon)
  const accent = accentOf(pot.color)
  const status = potStatusBadge(pot.status)
  const savings = pot.type === 'savings' && pot.targetAmount > 0
  const level = potFillLevel(pot)
  const empty = pot.allocated <= 0 && pot.targetAmount <= 0

  return (
    <Card
      onClick={onClick}
      className={cn(
        // rounded-b-[1.75rem] gives the card the belly of a tub rather than the
        // square base of a panel — the cheapest possible "this is a container".
        'relative flex h-full min-h-[200px] flex-col overflow-hidden rounded-b-[1.75rem] transition-colors',
        onClick && 'cursor-pointer hover:border-primary/40',
        pot.overspent && 'border-destructive/50',
        className
      )}
    >
      {/* What is in the pot. Purely decorative — the figures are below. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 transition-[height] duration-700 ease-out"
        style={{ height: `${level}%` }}
      >
        <div
          className={cn(
            'absolute inset-x-0 top-0 h-0.5',
            pot.overspent ? 'bg-destructive/60' : accent.line
          )}
        />
        <div className={cn('size-full', pot.overspent ? 'bg-destructive/10' : accent.fill)} />
      </div>

      <CardContent className="relative flex h-full flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <span className={cn('flex size-9 items-center justify-center rounded-lg', accent.chip)}>
            <Icon className="size-5" />
          </span>
          {pot.status !== 'active' ? (
            <Badge variant={status.variant}>{status.label}</Badge>
          ) : pot.overspent ? (
            <Badge variant="destructive">Overspent</Badge>
          ) : null}
        </div>

        <p className="mt-3 truncate text-sm font-semibold">{pot.name}</p>
        <p
          className={cn(
            'mt-0.5 text-2xl font-bold tracking-tight tabular-nums',
            pot.overspent && 'text-destructive'
          )}
        >
          {formatCurrency(pot.available)}
        </p>
        <p className="text-[11px] text-muted-foreground">
          {savings ? 'saved so far' : 'left to spend'}
        </p>

        {/* Pinned to the base so the caption sits down in the filled part. */}
        <p className="mt-auto pt-4 text-[11px] tabular-nums text-muted-foreground">
          {pot.overspent
            ? `${formatCurrency(Math.abs(pot.available))} over what was put in`
            : empty
              ? 'Nothing in here yet'
              : savings
                ? `${Math.round(level)}% of ${formatCurrency(pot.targetAmount)} target`
                : `${formatCurrency(pot.spent)} spent of ${formatCurrency(pot.allocated)}`}
        </p>
      </CardContent>
    </Card>
  )
}

const alertIcon = { danger: TriangleAlert, warning: AlertTriangle, info: Info } as const
const alertTone = {
  danger: 'bg-destructive/10 text-destructive',
  warning: 'bg-warning/10 text-warning',
  info: 'bg-info/10 text-info',
} as const

/**
 * What is worth telling the owner, most serious first.
 *
 * These warn; they never block. Spending past an allocation is the owner's
 * call — the job here is to say so plainly, not to refuse.
 */
export function AlertsCard({ alerts }: { alerts: FinanceAlert[] }) {
  if (!alerts.length) return null
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Worth knowing</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 pt-0">
        {alerts.slice(0, 6).map((alert, i) => {
          const Icon = alertIcon[alert.level]
          return (
            <div key={`${alert.code}-${i}`} className="flex items-start gap-2.5">
              <span
                className={cn(
                  'mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md',
                  alertTone[alert.level]
                )}
              >
                <Icon className="size-3.5" />
              </span>
              <p className="text-sm text-foreground">{alert.message}</p>
            </div>
          )
        })}
      </CardContent>
    </Card>
  )
}

/** Money in / money out, coloured and signed. */
export function AmountCell({
  amount,
  direction,
  voided,
}: {
  amount: number
  direction: 'in' | 'out' | 'internal'
  voided?: boolean
}) {
  return (
    <span
      className={cn(
        'font-medium tabular-nums',
        voided && 'text-muted-foreground line-through',
        !voided && direction === 'in' && 'text-success',
        !voided && direction === 'out' && 'text-destructive',
        !voided && direction === 'internal' && 'text-muted-foreground'
      )}
    >
      {direction === 'in' ? '+' : direction === 'out' ? '−' : ''}
      {formatCurrency(amount)}
    </span>
  )
}
