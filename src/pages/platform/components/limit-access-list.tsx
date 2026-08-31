import { Infinity as InfinityIcon, RotateCcw } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import type { LimitDef, LimitKey, LimitOverrides, LimitSet } from '@/features/platform/types'

interface LimitAccessListProps {
  limits: LimitDef[] | undefined
  /** Per-customer overrides; a missing or null key means "use the plan value". */
  value: LimitOverrides
  onChange: (next: LimitOverrides) => void
  /** The plan's own ceilings, used as the fallback and the placeholder. */
  planLimits: LimitSet | undefined
  /** What the customer has actually used against each ceiling. */
  usage: Partial<Record<LimitKey, number>>
}

/**
 * Ceilings and consumption in the same row.
 *
 * Previously the editor and the usage bars were separate sections, which meant
 * deciding a new limit required reading one list and remembering the other.
 * A ceiling is only meaningful next to the number already spent against it.
 */
export function LimitAccessList({
  limits,
  value,
  onChange,
  planLimits,
  usage,
}: LimitAccessListProps) {
  if (!limits) return null

  const overrideCount = limits.filter(
    (l) => value[l.key] !== null && value[l.key] !== undefined
  ).length

  return (
    <div className="space-y-3">
      {overrideCount > 0 && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 px-4 py-2.5">
          <p className="text-sm text-muted-foreground">
            {overrideCount} limit{overrideCount === 1 ? '' : 's'} overridden for this customer.
          </p>
          <Button type="button" size="sm" variant="outline" onClick={() => onChange({})}>
            <RotateCcw /> Reset to plan
          </Button>
        </div>
      )}

      <div className="divide-y divide-border overflow-hidden rounded-lg border border-border">
        {limits.map((limit) => (
          <LimitRow
            key={limit.key}
            limit={limit}
            override={value[limit.key] ?? null}
            planValue={planLimits?.[limit.key] ?? limit.fallback}
            used={usage[limit.key] ?? 0}
            onChange={(next) => onChange({ ...value, [limit.key]: next })}
          />
        ))}
      </div>
    </div>
  )
}

function LimitRow({
  limit,
  override,
  planValue,
  used,
  onChange,
}: {
  limit: LimitDef
  override: number | null
  planValue: number
  used: number
  onChange: (next: number | null) => void
}) {
  const inherited = override === null
  const effective = inherited ? planValue : override
  const unlimited = effective < 0
  const ratio = unlimited ? 0 : effective === 0 ? 1 : Math.min(1, used / effective)
  const overCapacity = !unlimited && used > effective

  return (
    <div
      className={cn(
        'flex flex-col gap-3 p-3 sm:flex-row sm:items-center',
        !inherited && 'bg-primary/[0.04]'
      )}
    >
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
          {limit.label}
          {!inherited && (
            <Badge variant="info" className="text-[10px]">
              Custom
            </Badge>
          )}
          {overCapacity && (
            <Badge variant="destructive" className="text-[10px]">
              Over the limit
            </Badge>
          )}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">{limit.description}</p>

        <div className="mt-2 flex items-center gap-2">
          <div className="h-1.5 w-full max-w-[220px] overflow-hidden rounded-full bg-muted">
            <div
              className={cn(
                'h-full transition-all',
                unlimited
                  ? 'bg-success/60'
                  : ratio >= 1
                    ? 'bg-destructive'
                    : ratio >= 0.8
                      ? 'bg-warning'
                      : 'bg-primary'
              )}
              style={{ width: unlimited ? '100%' : `${Math.max(3, ratio * 100)}%` }}
            />
          </div>
          <span className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
            {used} used of {unlimited ? '∞' : effective}
          </span>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <Input
          type="number"
          min={0}
          aria-label={`${limit.label} limit`}
          className="h-9 w-24"
          disabled={unlimited}
          placeholder={planValue < 0 ? '∞' : String(planValue)}
          value={inherited || unlimited ? '' : effective}
          onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
        />
        <Button
          type="button"
          size="sm"
          variant={unlimited ? 'default' : 'outline'}
          className="h-9 shrink-0 px-2.5"
          title={unlimited ? 'Unlimited — click to set a number' : 'Make unlimited'}
          onClick={() => onChange(unlimited ? limit.fallback : -1)}
        >
          <InfinityIcon className="size-4" />
        </Button>
        <button
          type="button"
          onClick={() => onChange(inherited ? planValue : null)}
          className="w-16 text-left text-[11px] leading-tight text-muted-foreground underline-offset-2 hover:underline"
        >
          {inherited ? 'Override' : 'Use plan'}
        </button>
      </div>
    </div>
  )
}
