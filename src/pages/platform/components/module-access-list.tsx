import { useMemo, useState } from 'react'
import { Check, Lock, Minus, RotateCcw, Search } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import type { Catalog, FeatureDef } from '@/features/platform/types'

/**
 * Where a module's state comes from, for one customer.
 *
 * `plan` means "whatever the plan says" — the default, and the one to return
 * to. The other two are deliberate deviations recorded against this customer.
 */
export type ModuleSource = 'plan' | 'added' | 'blocked'

export interface ModuleAccessValue {
  /** Granted on top of the plan. */
  added: string[]
  /** Withheld despite the plan including them. */
  blocked: string[]
}

interface ModuleAccessListProps {
  catalog: Catalog | undefined
  /** Feature keys the customer's plan includes. */
  planFeatures: string[]
  planName: string
  value: ModuleAccessValue
  onChange: (next: ModuleAccessValue) => void
}

/**
 * Every module, one row each, with a single three-way control.
 *
 * This replaces a pair of near-identical checkbox grids ("grant these" and
 * "withhold these"). Two grids made the same module appear twice, made an
 * impossible state (both at once) look reachable, and never showed the answer
 * the operator actually wants: is this switched on for this customer, or not.
 * One row with one control cannot express a contradiction, and the resolved
 * state sits at the end of the row where it can be read down the column.
 */
export function ModuleAccessList({
  catalog,
  planFeatures,
  planName,
  value,
  onChange,
}: ModuleAccessListProps) {
  const [query, setQuery] = useState('')

  const planSet = useMemo(() => new Set(planFeatures), [planFeatures])
  const addedSet = useMemo(() => new Set(value.added), [value.added])
  const blockedSet = useMemo(() => new Set(value.blocked), [value.blocked])

  const sourceOf = (key: string): ModuleSource =>
    blockedSet.has(key) ? 'blocked' : addedSet.has(key) ? 'added' : 'plan'

  const isOn = (feature: FeatureDef) => {
    if (feature.always) return true
    const source = sourceOf(feature.key)
    if (source === 'added') return true
    if (source === 'blocked') return false
    return planSet.has(feature.key)
  }

  const setSource = (key: string, source: ModuleSource) => {
    const added = new Set(addedSet)
    const blocked = new Set(blockedSet)
    added.delete(key)
    blocked.delete(key)
    if (source === 'added') added.add(key)
    if (source === 'blocked') blocked.add(key)
    onChange({ added: [...added], blocked: [...blocked] })
  }

  if (!catalog) {
    return <p className="text-sm text-muted-foreground">Loading the catalog…</p>
  }

  const needle = query.trim().toLowerCase()
  const matches = (f: FeatureDef) =>
    !needle ||
    f.label.toLowerCase().includes(needle) ||
    f.description.toLowerCase().includes(needle)

  const available = catalog.features.filter(isOn).length
  const overrides = value.added.length + value.blocked.length

  return (
    <div className="space-y-4">
      {/* The answer first: what this customer actually holds, and how far it
          has drifted from the plan they are on. */}
      <div className="rounded-lg border border-border bg-muted/30 p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <p className="text-lg font-bold tracking-tight tabular-nums">
              {available}
              <span className="text-sm font-normal text-muted-foreground">
                {' '}
                of {catalog.features.length} modules available
              </span>
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              On the {planName} plan
              {overrides === 0
                ? ', with no per-customer changes.'
                : value.added.length && value.blocked.length
                  ? `, with ${value.added.length} added and ${value.blocked.length} withheld.`
                  : value.added.length
                    ? `, with ${value.added.length} added on top.`
                    : `, with ${value.blocked.length} withheld.`}
            </p>
          </div>
          {overrides > 0 && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onChange({ added: [], blocked: [] })}
            >
              <RotateCcw /> Reset to plan
            </Button>
          )}
        </div>
      </div>

      <Input
        leadingIcon={<Search />}
        placeholder="Find a module…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      <div className="space-y-5">
        {catalog.groups.map((group) => {
          const features = catalog.features.filter((f) => f.group === group.key && matches(f))
          if (features.length === 0) return null
          const onCount = catalog.features.filter((f) => f.group === group.key && isOn(f)).length
          const total = catalog.features.filter((f) => f.group === group.key).length

          return (
            <section key={group.key}>
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {group.label}
                </p>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {onCount}/{total} on
                </span>
              </div>

              <div className="divide-y divide-border overflow-hidden rounded-lg border border-border">
                {features.map((feature) => (
                  <ModuleRow
                    key={feature.key}
                    feature={feature}
                    inPlan={planSet.has(feature.key)}
                    source={sourceOf(feature.key)}
                    on={isOn(feature)}
                    onSetSource={(source) => setSource(feature.key, source)}
                  />
                ))}
              </div>
            </section>
          )
        })}

        {needle && catalog.features.filter(matches).length === 0 && (
          <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            No module matches “{query}”.
          </p>
        )}
      </div>
    </div>
  )
}

function ModuleRow({
  feature,
  inPlan,
  source,
  on,
  onSetSource,
}: {
  feature: FeatureDef
  inPlan: boolean
  source: ModuleSource
  on: boolean
  onSetSource: (source: ModuleSource) => void
}) {
  return (
    <div
      className={cn(
        'flex flex-col gap-3 p-3 transition-colors sm:flex-row sm:items-center',
        source !== 'plan' && 'bg-primary/[0.04]'
      )}
    >
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
          {feature.label}
          {feature.always && (
            <Badge variant="secondary" className="text-[10px]">
              <Lock /> Always on
            </Badge>
          )}
          {source === 'added' && (
            <Badge variant="info" className="text-[10px]">
              Added for this customer
            </Badge>
          )}
          {source === 'blocked' && (
            <Badge variant="warning" className="text-[10px]">
              Withheld
            </Badge>
          )}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">{feature.description}</p>
      </div>

      <div className="flex shrink-0 items-center gap-3">
        {feature.always ? (
          <span className="text-xs text-muted-foreground">Part of every plan</span>
        ) : (
          <div
            role="radiogroup"
            aria-label={`Access to ${feature.label}`}
            className="inline-flex rounded-md border border-border p-0.5"
          >
            <Segment
              selected={source === 'plan'}
              onClick={() => onSetSource('plan')}
              title={inPlan ? 'Included by the plan' : 'Not in the plan'}
            >
              Plan {inPlan ? '✓' : '✗'}
            </Segment>
            <Segment selected={source === 'added'} onClick={() => onSetSource('added')} tone="on">
              On
            </Segment>
            <Segment
              selected={source === 'blocked'}
              onClick={() => onSetSource('blocked')}
              tone="off"
            >
              Off
            </Segment>
          </div>
        )}

        {/* The resolved answer, always in the same place so it reads as a column. */}
        <span
          className={cn(
            'flex w-5 justify-center',
            on ? 'text-success' : 'text-muted-foreground/40'
          )}
          title={on ? 'Available to this customer' : 'Not available'}
        >
          {on ? <Check className="size-4" /> : <Minus className="size-4" />}
        </span>
      </div>
    </div>
  )
}

function Segment({
  selected,
  onClick,
  children,
  title,
  tone,
}: {
  selected: boolean
  onClick: () => void
  children: React.ReactNode
  title?: string
  tone?: 'on' | 'off'
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      title={title}
      onClick={onClick}
      className={cn(
        'rounded px-2.5 py-1 text-xs font-medium transition-colors',
        !selected && 'text-muted-foreground hover:text-foreground',
        selected && tone === 'on' && 'bg-success text-success-foreground',
        selected && tone === 'off' && 'bg-warning text-warning-foreground',
        selected && !tone && 'bg-secondary text-secondary-foreground'
      )}
    >
      {children}
    </button>
  )
}
