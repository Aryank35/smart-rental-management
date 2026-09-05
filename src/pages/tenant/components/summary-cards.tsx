import { useEffect, useState } from 'react'
import { animate, motion, useMotionValue, useReducedMotion } from 'framer-motion'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { styleOf, type TenantCategory } from '@/features/tenant/categories'
import { popIn, riseIn, staggerGroup, sweepIn } from '@/lib/motion'
import { cn, formatCurrency } from '@/lib/utils'
import type { DashboardSummary } from '@/features/tenant/types'

/**
 * The five figures at the top of the tenant's dashboard.
 *
 * Each is a category in its own right, and the card is dressed accordingly: a
 * coloured stripe drawn across the top, a matching wash behind the figure, and
 * the category's icon. The colour is not decoration — it is what lets someone
 * find "what I owe" without reading five labels.
 */

interface StatDef {
  key: keyof DashboardSummary
  category: TenantCategory
  label: string
  hint: string
  /** Highlight the figure itself when there is something to act on. */
  alertWhenPositive?: boolean
}

const stats: StatDef[] = [
  { key: 'monthlyRent', category: 'rent', label: 'Current Rent', hint: 'per month' },
  { key: 'electricityBill', category: 'electricity', label: 'Electricity', hint: 'this cycle' },
  { key: 'waterBill', category: 'water', label: 'Water', hint: 'this cycle' },
  {
    key: 'outstandingDues',
    category: 'dues',
    label: 'Outstanding Dues',
    hint: 'pay soon',
    alertWhenPositive: true,
  },
  { key: 'securityDeposit', category: 'deposit', label: 'Security Deposit', hint: 'refundable' },
]

export function SummaryCards({ summary }: { summary: DashboardSummary }) {
  return (
    <motion.div
      variants={staggerGroup(0.07)}
      initial="hidden"
      animate="show"
      className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5"
    >
      {stats.map((stat) => (
        <SummaryCard key={stat.key} stat={stat} value={summary[stat.key]} />
      ))}
    </motion.div>
  )
}

function SummaryCard({ stat, value }: { stat: StatDef; value: number }) {
  const style = styleOf(stat.category)
  const Icon = style.icon
  const isAlert = !!stat.alertWhenPositive && value > 0

  return (
    <motion.div variants={riseIn} whileHover={{ y: -3 }} className="h-full">
      <Card
        className={cn(
          'group relative h-full overflow-hidden transition-colors duration-200',
          style.hoverBorder,
          isAlert && 'border-destructive/40'
        )}
      >
        {/* The stripe that names the category, drawn on as the card lands. */}
        <motion.span
          aria-hidden
          variants={sweepIn}
          className={cn('absolute inset-x-0 top-0 h-1 origin-left', style.bar)}
        />
        {/* A wash of the same colour, so the category still reads on a
            screenshot or once the stripe has been scrolled past. */}
        <span
          aria-hidden
          className={cn(
            'pointer-events-none absolute inset-0 bg-gradient-to-br to-transparent opacity-70',
            style.wash
          )}
        />

        <CardContent className="relative p-4">
          <motion.span
            variants={popIn}
            className={cn(
              'flex size-9 items-center justify-center rounded-lg transition-transform duration-200 group-hover:scale-105',
              style.chip
            )}
          >
            <Icon className="size-5" />
          </motion.span>

          <p className="mt-3 text-xs text-muted-foreground">{stat.label}</p>
          <p
            className={cn(
              'mt-1 text-xl font-bold leading-tight tracking-tight tabular-nums sm:text-2xl',
              isAlert && 'text-destructive'
            )}
          >
            <CountUp value={value} />
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">{stat.hint}</p>
        </CardContent>
      </Card>
    </motion.div>
  )
}

/**
 * A money figure counting up to its value.
 *
 * It reaches the real number quickly and lands exactly on it — a counter that
 * is still spinning when someone tries to read it is a worse dashboard, not a
 * livelier one. Anyone who has asked for reduced motion simply sees the figure.
 */
function CountUp({ value }: { value: number }) {
  const reduced = useReducedMotion()
  const motionValue = useMotionValue(0)
  const [shown, setShown] = useState(reduced ? value : 0)

  useEffect(() => {
    if (reduced) {
      setShown(value)
      return
    }
    const unsubscribe = motionValue.on('change', (v) => setShown(Math.round(v)))
    const controls = animate(motionValue, value, { duration: 0.7, ease: 'easeOut' })
    return () => {
      controls.stop()
      unsubscribe()
    }
  }, [value, reduced, motionValue])

  return <>{formatCurrency(shown)}</>
}

export function SummaryCardsSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
      {Array.from({ length: 5 }).map((_, i) => (
        <Skeleton key={i} className="h-[120px] rounded-lg" />
      ))}
    </div>
  )
}
