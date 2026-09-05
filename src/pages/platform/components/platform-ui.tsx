import * as React from 'react'
import { Check, Copy, Infinity as InfinityIcon, type LucideIcon } from 'lucide-react'
import { Badge, type BadgeProps } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn, formatCurrency } from '@/lib/utils'
import type { Catalog, FeatureDef, LimitDef, LimitKey } from '@/features/platform/types'

/* -------------------------------- metrics -------------------------------- */

interface MetricProps {
  label: string
  value: string | number
  hint?: string
  icon?: LucideIcon
  tone?: 'default' | 'success' | 'warning' | 'info' | 'destructive'
  /** Percentage change against the previous period, if known. */
  delta?: number
}

const toneRing: Record<NonNullable<MetricProps['tone']>, string> = {
  default: 'bg-primary/10 text-primary',
  success: 'bg-success/10 text-success',
  warning: 'bg-warning/10 text-warning',
  info: 'bg-info/10 text-info',
  destructive: 'bg-destructive/10 text-destructive',
}

/** The console's headline number card. */
export function Metric({ label, value, hint, icon: Icon, tone = 'default', delta }: MetricProps) {
  return (
    <Card className="hover-lift relative overflow-hidden">
      <span
        aria-hidden
        className="pointer-events-none absolute -right-8 -top-10 size-24 rounded-full bg-brand-soft blur-2xl"
      />
      <CardContent className="relative p-4">
        <div className="flex items-start justify-between gap-2">
          {Icon && (
            <span
              className={cn(
                'flex size-9 items-center justify-center rounded-lg ring-1 ring-inset ring-foreground/[0.06]',
                toneRing[tone]
              )}
            >
              <Icon className="size-[1.15rem]" />
            </span>
          )}
          {delta !== undefined && (
            <Badge variant={delta >= 0 ? 'success' : 'destructive'}>
              {delta >= 0 ? '+' : ''}
              {delta}%
            </Badge>
          )}
        </div>
        <p className="mt-3 text-xs font-medium text-muted-foreground">{label}</p>
        <p className="tabular mt-1 text-xl font-bold leading-tight tracking-tight sm:text-2xl">
          {value}
        </p>
        {hint && <p className="mt-1 text-[11px] leading-snug text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  )
}

/** Card with a title row and optional right-hand action. */
export function Panel({
  title,
  description,
  action,
  className,
  contentClassName,
  children,
}: {
  title: string
  description?: string
  action?: React.ReactNode
  className?: string
  contentClassName?: string
  children: React.ReactNode
}) {
  return (
    <Card className={className}>
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
        <div className="min-w-0">
          <CardTitle className="text-base">{title}</CardTitle>
          {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
        </div>
        {action}
      </CardHeader>
      <CardContent className={contentClassName}>{children}</CardContent>
    </Card>
  )
}

/* -------------------------------- statuses ------------------------------- */

const STATUS_TONE: Record<string, BadgeProps['variant']> = {
  // Subscriptions
  active: 'success',
  trialing: 'info',
  past_due: 'warning',
  suspended: 'destructive',
  cancelled: 'secondary',
  expired: 'secondary',
  none: 'outline',
  // Organizations
  archived: 'secondary',
  // Deals
  draft: 'outline',
  sent: 'info',
  accepted: 'success',
  declined: 'destructive',
  // Invoices
  due: 'warning',
  paid: 'success',
  overdue: 'destructive',
  void: 'secondary',
}

const STATUS_LABEL: Record<string, string> = {
  past_due: 'Past due',
  trialing: 'Trial',
  none: 'No plan',
}

export function StatusPill({ status, className }: { status: string; className?: string }) {
  const label = STATUS_LABEL[status] ?? status.charAt(0).toUpperCase() + status.slice(1)
  return (
    <Badge variant={STATUS_TONE[status] ?? 'secondary'} dot className={className}>
      {label}
    </Badge>
  )
}

/* ------------------------------- money input ----------------------------- */

export function MoneyInput({
  value,
  onChange,
  currency = '₹',
  ...props
}: {
  value: number
  onChange: (value: number) => void
  currency?: string
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  return (
    <Input
      type="number"
      min={0}
      inputMode="numeric"
      leadingIcon={<span className="text-sm font-medium">{currency}</span>}
      value={Number.isFinite(value) ? value : 0}
      onChange={(e) => onChange(Number(e.target.value) || 0)}
      {...props}
    />
  )
}

/* ------------------------------ credentials ------------------------------ */

/**
 * The one place a password is ever shown. It exists because the super admin
 * has to read the credentials out to the owner — so make that one action easy
 * and make it obvious it will not be shown again.
 */
export function CredentialCard({
  identifier,
  password,
  title = 'Owner login',
  note = 'Share these with the owner. The password is not stored in readable form and cannot be shown again.',
}: {
  identifier: string
  password: string
  title?: string
  note?: string
}) {
  return (
    <div className="rounded-lg border border-success/30 bg-success/5 p-4">
      <p className="text-sm font-semibold text-success">{title}</p>
      <div className="mt-3 space-y-2">
        <CopyRow label="Email / phone" value={identifier} />
        <CopyRow label="Password" value={password} mono />
      </div>
      <p className="mt-3 text-xs text-muted-foreground">{note}</p>
    </div>
  )
}

export function CopyRow({
  label,
  value,
  mono,
}: {
  label: string
  value: string
  mono?: boolean
}) {
  const [copied, setCopied] = React.useState(false)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      // Clipboard blocked (insecure origin, denied permission) — the value is
      // on screen either way, so there is nothing worth interrupting for.
    }
  }

  return (
    <div className="flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2">
      <span className="w-24 shrink-0 text-xs text-muted-foreground">{label}</span>
      <span className={cn('min-w-0 flex-1 truncate text-sm', mono && 'font-mono')}>{value}</span>
      <Button size="icon" variant="ghost" className="size-7 shrink-0" onClick={copy} type="button">
        {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
        <span className="sr-only">Copy {label}</span>
      </Button>
    </div>
  )
}

/* ----------------------------- feature matrix ---------------------------- */

interface FeaturePickerProps {
  catalog: Catalog | undefined
  /** Currently selected keys. */
  value: string[]
  onChange: (next: string[]) => void
  /** Keys inherited from elsewhere (e.g. the plan) — shown ticked and muted. */
  inherited?: string[]
  /** Render as "grant on top" rather than "the whole set". */
  mode?: 'set' | 'delta'
  disabled?: boolean
}

/**
 * The whole product, as a set of switches.
 *
 * Grouping matters more than it looks: a plan is easiest to reason about when
 * the modules that belong together are read together, so the same grouping is
 * used here, on the pricing page and in the per-customer overrides.
 */
export function FeaturePicker({
  catalog,
  value,
  onChange,
  inherited = [],
  mode = 'set',
  disabled,
}: FeaturePickerProps) {
  if (!catalog) return <p className="text-sm text-muted-foreground">Loading catalog…</p>

  const selected = new Set(value)
  const inheritedSet = new Set(inherited)

  const toggle = (key: string, on: boolean) => {
    const next = new Set(selected)
    if (on) next.add(key)
    else next.delete(key)
    onChange([...next])
  }

  return (
    <div className="space-y-5">
      {catalog.groups.map((group) => {
        const features = catalog.features.filter((f) => f.group === group.key)
        if (features.length === 0) return null
        const groupKeys = features.filter((f) => !f.always).map((f) => f.key)
        const allOn = groupKeys.every((k) => selected.has(k))

        return (
          <div key={group.key}>
            <div className="mb-2 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {group.label}
                </p>
                <p className="text-xs text-muted-foreground/80">{group.description}</p>
              </div>
              {mode === 'set' && groupKeys.length > 0 && !disabled && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs"
                  onClick={() =>
                    onChange(
                      allOn
                        ? value.filter((k) => !groupKeys.includes(k))
                        : [...new Set([...value, ...groupKeys])]
                    )
                  }
                >
                  {allOn ? 'Clear group' : 'Select group'}
                </Button>
              )}
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              {features.map((feature) => (
                <FeatureRow
                  key={feature.key}
                  feature={feature}
                  checked={selected.has(feature.key) || !!feature.always}
                  inherited={inheritedSet.has(feature.key)}
                  locked={!!feature.always || !!disabled}
                  onToggle={(on) => toggle(feature.key, on)}
                />
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function FeatureRow({
  feature,
  checked,
  inherited,
  locked,
  onToggle,
}: {
  feature: FeatureDef
  checked: boolean
  inherited: boolean
  locked: boolean
  onToggle: (on: boolean) => void
}) {
  const id = `feature-${feature.key}`
  return (
    <label
      htmlFor={id}
      className={cn(
        'flex cursor-pointer items-start gap-2.5 rounded-md border border-border p-2.5 transition-colors',
        checked ? 'border-primary/40 bg-primary/5' : 'hover:bg-accent/50',
        locked && 'cursor-default opacity-70'
      )}
    >
      <Checkbox
        id={id}
        className="mt-0.5"
        checked={checked}
        disabled={locked}
        onCheckedChange={(v) => onToggle(v === true)}
      />
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-1.5 text-sm font-medium leading-tight">
          {feature.label}
          {feature.always && (
            <Badge variant="secondary" className="text-[10px]">
              Always on
            </Badge>
          )}
          {inherited && !feature.always && (
            <Badge variant="info" className="text-[10px]">
              From plan
            </Badge>
          )}
        </span>
        <span className="mt-0.5 block text-xs text-muted-foreground">{feature.description}</span>
      </span>
    </label>
  )
}

/* ------------------------------ limit editor ----------------------------- */

interface LimitEditorProps {
  limits: LimitDef[] | undefined
  value: Partial<Record<LimitKey, number | null>>
  onChange: (next: Partial<Record<LimitKey, number | null>>) => void
  /** Values the plan supplies, shown as the placeholder when overriding. */
  inherited?: Partial<Record<LimitKey, number>>
  /** Allow "inherit" (null) as a state — used for per-customer overrides. */
  allowInherit?: boolean
}

/** Ceilings, with unlimited as a first-class state rather than a magic number. */
export function LimitEditor({
  limits,
  value,
  onChange,
  inherited,
  allowInherit,
}: LimitEditorProps) {
  if (!limits) return null

  const set = (key: LimitKey, next: number | null) => onChange({ ...value, [key]: next })

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {limits.map((limit) => {
        const current = value[limit.key]
        const isInherit = allowInherit && (current === null || current === undefined)
        const unlimited = typeof current === 'number' && current < 0

        return (
          <div key={limit.key} className="rounded-md border border-border p-3">
            <div className="flex items-baseline justify-between gap-2">
              <Label htmlFor={`limit-${limit.key}`} className="text-sm">
                {limit.label}
              </Label>
              <span className="text-[11px] text-muted-foreground">{limit.description}</span>
            </div>

            <div className="mt-2 flex items-center gap-2">
              <Input
                id={`limit-${limit.key}`}
                type="number"
                min={0}
                className="h-9"
                disabled={unlimited || isInherit}
                placeholder={
                  isInherit
                    ? `Plan: ${formatLimitValue(inherited?.[limit.key] ?? limit.fallback)}`
                    : undefined
                }
                value={unlimited || isInherit ? '' : (current ?? '')}
                onChange={(e) =>
                  set(limit.key, e.target.value === '' ? null : Number(e.target.value))
                }
              />
              <Button
                type="button"
                size="sm"
                variant={unlimited ? 'default' : 'outline'}
                className="h-9 shrink-0 px-2.5"
                onClick={() => set(limit.key, unlimited ? limit.fallback : -1)}
                title="Unlimited"
              >
                <InfinityIcon className="size-4" />
              </Button>
            </div>

            {allowInherit && (
              <button
                type="button"
                className="mt-1.5 text-[11px] text-muted-foreground underline-offset-2 hover:underline"
                onClick={() => set(limit.key, isInherit ? (inherited?.[limit.key] ?? limit.fallback) : null)}
              >
                {isInherit ? 'Override this limit' : 'Use the plan value'}
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}

export function formatLimitValue(value: number, noun = '') {
  if (value < 0) return noun ? `Unlimited ${noun}` : 'Unlimited'
  return noun ? `${value} ${noun}` : String(value)
}

/* --------------------------------- money --------------------------------- */

/** Compact money for dense tables: ₹1.2L, ₹45k, ₹900. */
export function compactMoney(amount: number) {
  if (Math.abs(amount) >= 10_000_000) return `₹${(amount / 10_000_000).toFixed(2)}Cr`
  if (Math.abs(amount) >= 100_000) return `₹${(amount / 100_000).toFixed(1)}L`
  if (Math.abs(amount) >= 1_000) return `₹${Math.round(amount / 1_000)}k`
  return formatCurrency(amount)
}
