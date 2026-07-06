import { cn, formatCurrency } from '@/lib/utils'

/**
 * Collected-vs-target progress bar. When no target is set (expected = 0),
 * shows the collected amount without a percentage.
 */
export function ContributionProgress({
  collected,
  expected,
  className,
}: {
  collected: number
  expected: number
  className?: string
}) {
  const hasTarget = expected > 0
  const pct = hasTarget ? Math.min(100, Math.round((collected / expected) * 100)) : 0

  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="font-semibold tabular-nums">{formatCurrency(collected)}</span>
        <span className="text-xs text-muted-foreground">
          {hasTarget ? `of ${formatCurrency(expected)} · ${pct}%` : 'collected'}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-secondary">
        <div
          className={cn(
            'h-full rounded-full transition-all',
            hasTarget && collected >= expected ? 'bg-success' : 'bg-primary'
          )}
          style={{ width: `${hasTarget ? pct : collected > 0 ? 100 : 0}%` }}
        />
      </div>
    </div>
  )
}
