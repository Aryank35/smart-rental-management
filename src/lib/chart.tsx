import { cn } from '@/lib/utils'

/**
 * The tooltip every chart in the app uses.
 *
 * Recharts' built-in tooltip paints each row in its *series* colour and falls
 * back to black when a mark has none — which is why a pie slice read as near
 * invisible ink on the dark card. Three rules fix it for good:
 *
 *   · Text wears text tokens, never the series colour. Identity is carried by
 *     a short stroke of that colour beside the row, not by the words.
 *   · The value leads and the series name follows: the reader already knows
 *     which series they are pointing at and wants the number.
 *   · Colour comes from Tailwind classes rather than inline styles, so light
 *     and dark are handled by the same tokens as the rest of the app instead
 *     of a hard-coded hex that only suits one of them.
 */

interface TooltipItem {
  name?: string | number
  value?: number | string
  color?: string
  dataKey?: string | number
  payload?: Record<string, unknown>
}

export interface ChartTooltipProps {
  active?: boolean
  payload?: TooltipItem[]
  label?: string | number
  /** Render the number. Gets the series name too, for per-series units. */
  formatValue?: (value: number, name: string) => string
  /** Rewrite the series name, e.g. a dataKey into words. */
  formatName?: (name: string) => string
  /** Drop the heading — right for a pie, where the row already names itself. */
  hideLabel?: boolean
  className?: string
}

export function ChartTooltip({
  active,
  payload,
  label,
  formatValue = (v) => String(v),
  formatName = (n) => n,
  hideLabel,
  className,
}: ChartTooltipProps) {
  if (!active || !payload?.length) return null

  return (
    <div
      className={cn(
        'rounded-lg border border-border bg-card px-3 py-2 shadow-lg',
        className
      )}
    >
      {!hideLabel && label !== undefined && label !== '' && (
        <p className="mb-1.5 text-xs font-medium text-muted-foreground">{String(label)}</p>
      )}

      <ul className="space-y-1">
        {payload.map((item, i) => {
          const name = formatName(String(item.name ?? item.dataKey ?? ''))
          const raw = typeof item.value === 'number' ? item.value : Number(item.value ?? 0)
          // A pie slice carries its colour on the payload rather than on the
          // item, so fall back to it before giving up on the key entirely.
          const key = item.color ?? (item.payload?.fill as string | undefined)

          return (
            <li key={i} className="flex items-center gap-2">
              {key && (
                <span
                  aria-hidden
                  className="h-0.5 w-3 shrink-0 rounded-full"
                  style={{ background: key }}
                />
              )}
              <span className="text-sm font-semibold tabular-nums text-foreground">
                {formatValue(raw, name)}
              </span>
              {name && <span className="text-xs text-muted-foreground">{name}</span>}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/**
 * The wash behind the hovered bar or column.
 *
 * A token rather than a literal so it tracks the theme; kept here so no chart
 * has to remember the value.
 */
export const chartCursor = { fill: 'hsl(var(--muted))', opacity: 0.5 } as const

/** Shared axis styling — recessive, and thinning ticks before they collide. */
export const axisProps = {
  tickLine: false,
  axisLine: false,
  className: 'text-xs',
  stroke: 'hsl(var(--muted-foreground))',
  /** Drop ticks rather than let a twelve-month axis run its labels together. */
  minTickGap: 24,
} as const

/**
 * Legend labels in text ink.
 *
 * Recharts paints each legend label in its series colour by default, which puts
 * data-weight ink on a label and leaves one series legible and the next not.
 * The coloured mark beside the word already carries the identity.
 */
export const legendProps = {
  wrapperStyle: { fontSize: 12 },
  formatter: (value: string) => (
    <span className="text-xs text-muted-foreground">{value}</span>
  ),
} as const
