import { Gauge, Sparkles } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useEntitlements } from '@/features/entitlements/use-entitlements'
import { cn, daysUntil, formatCurrency, formatDate } from '@/lib/utils'

const LIMIT_LABELS: Record<string, string> = {
  properties: 'Properties',
  units: 'Units',
  tenants: 'Active tenants',
  staff: 'Staff records',
  adminSeats: 'Admin seats',
  storageMb: 'Document storage',
}

/**
 * What the owner is on, and how close they are to outgrowing it.
 *
 * Shown in their own settings rather than behind a paywall banner: an owner
 * who can see they are at 22 of 25 units will start the upgrade conversation
 * themselves, which is a far better moment than the one where they hit a wall.
 */
export function PlanCard() {
  const { entitlements, limits, usage, planName } = useEntitlements()
  if (!entitlements) return null

  const trialDays = entitlements.trialEndsAt ? daysUntil(entitlements.trialEndsAt) : null
  const rows = Object.entries(limits).filter(([key]) => key in LIMIT_LABELS)
  const nearLimit = rows.some(([key, cap]) => cap >= 0 && (usage[key] ?? 0) / cap >= 0.8)

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Sparkles className="size-4" /> Your plan
        </CardTitle>
        <CardDescription>What your workspace includes, and how much of it you use.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-lg font-bold tracking-tight">{planName}</span>
          {entitlements.status === 'trialing' && <Badge variant="info">Trial</Badge>}
          {entitlements.status === 'past_due' && <Badge variant="warning">Payment due</Badge>}
          {entitlements.price > 0 && (
            <span className="text-sm text-muted-foreground">
              {formatCurrency(entitlements.price)}/
              {entitlements.billingCycle === 'yearly' ? 'year' : 'month'}
            </span>
          )}
        </div>

        {trialDays !== null && trialDays >= 0 && (
          <p className="rounded-md border border-info/30 bg-info/5 p-3 text-sm">
            Your trial has {trialDays} {trialDays === 1 ? 'day' : 'days'} left — it ends on{' '}
            {formatDate(entitlements.trialEndsAt as string)}.
          </p>
        )}
        {entitlements.currentPeriodEnd && entitlements.status === 'active' && (
          <p className="text-sm text-muted-foreground">
            Next renewal {formatDate(entitlements.currentPeriodEnd)}.
          </p>
        )}

        <div className="space-y-2.5">
          {rows.map(([key, cap]) => {
            const used = usage[key] ?? 0
            const unlimited = cap < 0
            const ratio = unlimited ? 0 : cap === 0 ? 1 : Math.min(1, used / cap)
            return (
              <div key={key} className="space-y-1">
                <div className="flex items-baseline justify-between text-xs">
                  <span className="text-muted-foreground">{LIMIT_LABELS[key]}</span>
                  <span className="tabular-nums">
                    {used} / {unlimited ? '∞' : cap}
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className={cn(
                      'h-full transition-all',
                      ratio >= 1 ? 'bg-destructive' : ratio >= 0.8 ? 'bg-warning' : 'bg-primary'
                    )}
                    style={{ width: unlimited ? '100%' : `${Math.max(2, ratio * 100)}%` }}
                  />
                </div>
              </div>
            )
          })}
        </div>

        <div className="flex items-start gap-2 rounded-md bg-muted/50 p-3 text-xs text-muted-foreground">
          <Gauge className="mt-0.5 size-4 shrink-0" />
          <span>
            {nearLimit
              ? 'You are close to one of your plan limits. Get in touch and we will move you up before it gets in the way.'
              : `${entitlements.features.length} modules are switched on for this workspace. Anything you need that is missing can be added to your plan — just ask.`}
          </span>
        </div>
      </CardContent>
    </Card>
  )
}
