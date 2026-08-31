import { Fragment, useState } from 'react'
import { Check, Minus, Sparkles } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { TableWrapper } from '@/components/ui/table'
import type { Catalog, Plan } from '@/features/platform/types'
import { cn, formatCurrency } from '@/lib/utils'
import { Reveal } from './landing-ui'

const ACCENT_RING: Record<string, string> = {
  primary: 'ring-primary/40',
  info: 'ring-info/40',
  success: 'ring-success/40',
  warning: 'ring-warning/40',
  destructive: 'ring-destructive/40',
}

const ACCENT_BAR: Record<string, string> = {
  primary: 'bg-primary',
  info: 'bg-info',
  success: 'bg-success',
  warning: 'bg-warning',
  destructive: 'bg-destructive',
}

interface PricingSectionProps {
  plans: Plan[]
  catalog: Catalog
  /** When false, the plan cards are replaced by a single enquiry panel. */
  showPricing: boolean
}

/**
 * The price list, as a prospect sees it.
 *
 * The yearly toggle shows the actual saving rather than a generic "save with
 * annual billing", and the comparison table is one click away rather than
 * being an entirely separate page — the two questions ("what does it cost" and
 * "what do I get") are always asked together.
 */
export function PricingSection({ plans, catalog, showPricing }: PricingSectionProps) {
  const [cycle, setCycle] = useState<'monthly' | 'yearly'>('monthly')
  const [compare, setCompare] = useState(false)

  const sellable = plans
    .filter((p) => p.status === 'active' && p.isPublic)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.monthlyPrice - b.monthlyPrice)

  if (!showPricing || sellable.length === 0) {
    return (
      <Reveal>
        <Card className="mx-auto max-w-2xl">
          <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
            <span className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Sparkles className="size-5" />
            </span>
            <h3 className="text-lg font-bold tracking-tight">Priced around your portfolio</h3>
            <p className="max-w-md text-sm text-muted-foreground">
              We quote against what you actually run — how many buildings, how many units, and
              which parts of the product you need. Tell us the shape of it and we will come back
              with a number.
            </p>
            <Button asChild>
              <a href="#contact">Get a quote</a>
            </Button>
          </CardContent>
        </Card>
      </Reveal>
    )
  }

  // The biggest saving across the range is the honest headline for the toggle.
  const bestSaving = Math.max(
    0,
    ...sellable.map((p) =>
      p.monthlyPrice > 0 && p.yearlyPrice > 0
        ? Math.round(((p.monthlyPrice * 12 - p.yearlyPrice) / (p.monthlyPrice * 12)) * 100)
        : 0
    )
  )

  return (
    <div className="space-y-8">
      <Reveal className="flex justify-center">
        <div className="inline-flex items-center gap-1 rounded-full border border-border bg-card p-1">
          <button
            type="button"
            onClick={() => setCycle('monthly')}
            className={cn(
              'rounded-full px-4 py-1.5 text-sm font-medium transition-colors',
              cycle === 'monthly'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setCycle('yearly')}
            className={cn(
              'flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-medium transition-colors',
              cycle === 'yearly'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            Yearly
            {bestSaving > 0 && (
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[10px] font-semibold',
                  cycle === 'yearly'
                    ? 'bg-primary-foreground/20'
                    : 'bg-success/15 text-success'
                )}
              >
                save {bestSaving}%
              </span>
            )}
          </button>
        </div>
      </Reveal>

      <div
        className={cn(
          'grid gap-5',
          sellable.length >= 3 ? 'md:grid-cols-2 lg:grid-cols-3' : 'md:grid-cols-2'
        )}
      >
        {sellable.map((plan, i) => (
          <Reveal key={plan.id} delay={i * 0.08}>
            <PlanCard plan={plan} cycle={cycle} catalog={catalog} />
          </Reveal>
        ))}
      </div>

      <Reveal className="text-center">
        <Button variant="outline" onClick={() => setCompare((v) => !v)}>
          {compare ? 'Hide the full comparison' : 'Compare every plan, line by line'}
        </Button>
      </Reveal>

      {compare && (
        <Reveal>
          <Card>
            <CardContent className="p-0">
              <TableWrapper>
                <table className="w-full min-w-[620px] border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="sticky left-0 bg-card p-3 text-left font-semibold">
                        What you get
                      </th>
                      {sellable.map((plan) => (
                        <th key={plan.id} className="p-3 text-center font-semibold">
                          {plan.name}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {catalog.groups.map((group) => {
                      const features = catalog.features.filter((f) => f.group === group.key)
                      if (features.length === 0) return null
                      return (
                        <Fragment key={group.key}>
                          <tr className="bg-muted/50">
                            <td
                              colSpan={sellable.length + 1}
                              className="sticky left-0 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                            >
                              {group.label}
                            </td>
                          </tr>
                          {features.map((feature) => (
                            <tr key={feature.key} className="border-b border-border last:border-0">
                              <td className="sticky left-0 bg-card p-3">
                                <span className="font-medium">{feature.label}</span>
                                <span className="mt-0.5 block max-w-sm text-xs text-muted-foreground">
                                  {feature.description}
                                </span>
                              </td>
                              {sellable.map((plan) => (
                                <td key={plan.id} className="p-3 text-center">
                                  {feature.always || plan.features.includes(feature.key) ? (
                                    <Check className="mx-auto size-4 text-success" />
                                  ) : (
                                    <Minus className="mx-auto size-4 text-muted-foreground/40" />
                                  )}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </Fragment>
                      )
                    })}
                    <tr className="bg-muted/50">
                      <td
                        colSpan={sellable.length + 1}
                        className="sticky left-0 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                      >
                        How far it stretches
                      </td>
                    </tr>
                    {catalog.limits.map((limit) => (
                      <tr key={limit.key} className="border-b border-border last:border-0">
                        <td className="sticky left-0 bg-card p-3 font-medium">{limit.label}</td>
                        {sellable.map((plan) => {
                          const value = plan.limits[limit.key]
                          return (
                            <td
                              key={plan.id}
                              className={cn(
                                'p-3 text-center tabular-nums',
                                value < 0 && 'font-semibold text-success'
                              )}
                            >
                              {value < 0 ? 'Unlimited' : value}
                            </td>
                          )
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrapper>
            </CardContent>
          </Card>
        </Reveal>
      )}
    </div>
  )
}

function PlanCard({
  plan,
  cycle,
  catalog,
}: {
  plan: Plan
  cycle: 'monthly' | 'yearly'
  catalog: Catalog
}) {
  const price =
    cycle === 'yearly' ? plan.yearlyPrice || plan.monthlyPrice * 12 : plan.monthlyPrice
  const featured = !!plan.badge

  // Marketing bullets if the plan has them; otherwise fall back to the modules
  // themselves, so a plan is never left with an empty card.
  const bullets =
    plan.highlights.length > 0
      ? plan.highlights
      : plan.features
          .slice(0, 5)
          .map((key) => catalog.features.find((f) => f.key === key)?.label ?? key)

  return (
    <Card
      className={cn(
        'relative flex h-full flex-col overflow-hidden',
        featured && `ring-2 ${ACCENT_RING[plan.accent] ?? ACCENT_RING.primary}`
      )}
    >
      <div className={cn('h-1 w-full', ACCENT_BAR[plan.accent] ?? ACCENT_BAR.primary)} />
      <CardContent className="flex flex-1 flex-col p-6">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-lg font-bold tracking-tight">{plan.name}</h3>
            {plan.tagline && (
              <p className="mt-0.5 text-sm text-muted-foreground">{plan.tagline}</p>
            )}
          </div>
          {plan.badge && <Badge>{plan.badge}</Badge>}
        </div>

        <div className="mt-5">
          {price === 0 ? (
            <p className="text-3xl font-bold tracking-tight">Let’s talk</p>
          ) : (
            <p className="flex items-baseline gap-1">
              <span className="text-3xl font-bold tracking-tight tabular-nums">
                {formatCurrency(price)}
              </span>
              <span className="text-sm text-muted-foreground">
                /{cycle === 'yearly' ? 'year' : 'month'}
              </span>
            </p>
          )}
          <p className="mt-1 text-xs text-muted-foreground">
            {plan.billingModel !== 'flat' && plan.unitPrice > 0
              ? `Plus ${formatCurrency(plan.unitPrice)} per ${
                  plan.billingModel === 'per-unit' ? 'unit' : 'tenant'
                } per month`
              : plan.setupFee > 0
                ? `${formatCurrency(plan.setupFee)} one-time setup`
                : 'No setup fee'}
            {plan.trialDays > 0 && ` · ${plan.trialDays}-day trial`}
          </p>
        </div>

        <ul className="mt-5 flex-1 space-y-2.5">
          {bullets.map((bullet, i) => (
            <li key={i} className="flex items-start gap-2 text-sm">
              <Check className="mt-0.5 size-4 shrink-0 text-success" />
              <span>{bullet}</span>
            </li>
          ))}
        </ul>

        <div className="mt-5 space-y-2">
          <p className="text-xs text-muted-foreground">
            {plan.limits.units < 0 ? 'Unlimited units' : `Up to ${plan.limits.units} units`} ·{' '}
            {plan.features.length} modules
          </p>
          <Button asChild className="w-full" variant={featured ? 'default' : 'outline'}>
            <a href="#contact">Get {plan.name}</a>
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
