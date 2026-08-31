import { useState } from 'react'
import { Check, Copy, Pencil, Plus, Star, Tags, Trash2 } from 'lucide-react'
import { PageContainer } from '@/components/layout/page-container'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { ReasonDialog } from '@/components/ui/reason-dialog'
import { ExportMenu } from '@/components/ui/export-menu'
import { exportFilename, type ExportColumn } from '@/lib/export'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { ErrorState } from '@/pages/admin/components/admin-ui'
import {
  useCatalog,
  useDeletePlan,
  useDuplicatePlan,
  usePlans,
} from '@/features/platform/queries'
import type { Plan } from '@/features/platform/types'
import { cn, formatCurrency } from '@/lib/utils'
import { formatLimitValue } from './components/platform-ui'
import { PlanFormModal } from './components/plan-form-modal'

const ACCENT_BAR: Record<string, string> = {
  primary: 'bg-primary',
  info: 'bg-info',
  success: 'bg-success',
  warning: 'bg-warning',
  destructive: 'bg-destructive',
}

/**
 * The price list.
 *
 * Everything sellable lives here — public plans that appear on the pricing
 * page, and private ones that only ever surface inside a deal.
 */
export function PlatformPlansPage() {
  const { data: plans, isLoading, isError, refetch } = usePlans()
  const { data: catalog } = useCatalog()
  const [editing, setEditing] = useState<Plan | null>(null)
  const [creating, setCreating] = useState(false)
  const [deleting, setDeleting] = useState<Plan | null>(null)

  const duplicate = useDuplicatePlan()
  const remove = useDeletePlan()

  const featureLabel = (key: string) =>
    catalog?.features.find((f) => f.key === key)?.label ?? key

  return (
    <PageContainer
      title="Plans"
      description="What you sell, what it costs, and what each package unlocks."
      actions={
        <div className="flex gap-2">
          <ExportMenu
            rows={plans ?? []}
            columns={PLAN_COLUMNS}
            meta={{ filename: exportFilename('tenantflow-plans'), title: 'Plans' }}
          />
          <Button size="sm" onClick={() => setCreating(true)}>
            <Plus /> New plan
          </Button>
        </div>
      }
    >
      {isError ? (
        <ErrorState onRetry={refetch} />
      ) : isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-96 rounded-lg" />
          ))}
        </div>
      ) : !plans || plans.length === 0 ? (
        <EmptyState
          icon={Tags}
          title="No plans yet"
          description="A plan is a price, a set of features and a set of ceilings. Create one to start selling."
          action={
            <Button onClick={() => setCreating(true)}>
              <Plus /> New plan
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {plans.map((plan) => (
            <Card
              key={plan.id}
              className={cn(
                'relative overflow-hidden',
                plan.status === 'archived' && 'opacity-60'
              )}
            >
              <div className={cn('h-1 w-full', ACCENT_BAR[plan.accent] ?? ACCENT_BAR.primary)} />
              <CardContent className="space-y-4 p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h2 className="text-base font-bold tracking-tight">{plan.name}</h2>
                      {plan.badge && <Badge>{plan.badge}</Badge>}
                      {plan.isDefault && (
                        <Badge variant="info">
                          <Star /> Default
                        </Badge>
                      )}
                      {!plan.isPublic && <Badge variant="secondary">Private</Badge>}
                      {plan.status === 'archived' && <Badge variant="outline">Archived</Badge>}
                    </div>
                    {plan.tagline && (
                      <p className="mt-0.5 text-sm text-muted-foreground">{plan.tagline}</p>
                    )}
                  </div>
                </div>

                <div>
                  <p className="text-2xl font-bold tracking-tight tabular-nums">
                    {plan.monthlyPrice === 0 ? (
                      'Custom'
                    ) : (
                      <>
                        {formatCurrency(plan.monthlyPrice)}
                        <span className="text-sm font-normal text-muted-foreground">/month</span>
                      </>
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {plan.yearlyPrice > 0
                      ? `${formatCurrency(plan.yearlyPrice)} billed yearly`
                      : 'No yearly price set'}
                    {plan.billingModel !== 'flat' &&
                      plan.unitPrice > 0 &&
                      ` · +${formatCurrency(plan.unitPrice)} per ${
                        plan.billingModel === 'per-unit' ? 'unit' : 'tenant'
                      }`}
                    {plan.setupFee > 0 && ` · ${formatCurrency(plan.setupFee)} setup`}
                  </p>
                </div>

                <div className="flex flex-wrap gap-3 rounded-md bg-muted/50 p-3 text-xs">
                  <LimitChip label="Properties" value={plan.limits.properties} />
                  <LimitChip label="Units" value={plan.limits.units} />
                  <LimitChip label="Tenants" value={plan.limits.tenants} />
                  <LimitChip label="Seats" value={plan.limits.adminSeats} />
                </div>

                {plan.highlights.length > 0 && (
                  <ul className="space-y-1.5">
                    {plan.highlights.map((h, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm">
                        <Check className="mt-0.5 size-4 shrink-0 text-success" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                )}

                <div>
                  <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {plan.features.length} modules
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {plan.features.slice(0, 6).map((key) => (
                      <Badge key={key} variant="outline" className="text-[10px]">
                        {featureLabel(key)}
                      </Badge>
                    ))}
                    {plan.features.length > 6 && (
                      <Badge variant="secondary" className="text-[10px]">
                        +{plan.features.length - 6} more
                      </Badge>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
                  <span className="text-xs text-muted-foreground">
                    {plan.customers ?? 0} customer{(plan.customers ?? 0) === 1 ? '' : 's'}
                  </span>
                  <div className="flex gap-1">
                    <Button size="sm" variant="ghost" onClick={() => setEditing(plan)}>
                      <Pencil /> Edit
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-8"
                      title="Duplicate"
                      loading={duplicate.isPending}
                      onClick={() => duplicate.mutate(plan.id)}
                    >
                      <Copy className="size-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-8 text-muted-foreground hover:text-destructive"
                      title="Delete"
                      onClick={() => setDeleting(plan)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Keyed so the builder resets when a different plan is opened. */}
      {creating && (
        <PlanFormModal key="new-plan" open onOpenChange={setCreating} plan={null} />
      )}
      {editing && (
        <PlanFormModal
          key={editing.id}
          open
          onOpenChange={(open) => !open && setEditing(null)}
          plan={editing}
        />
      )}

      <ReasonDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        onConfirm={(reason) => deleting && remove.mutate({ id: deleting.id, reason })}
        loading={remove.isPending}
        title="Delete this plan?"
        itemLabel={deleting?.name}
        description="A plan with customers on it cannot be deleted — archive it instead."
        consequences={
          (deleting?.customers ?? 0) > 0
            ? [`${deleting?.customers} customer(s) are on this plan and must be moved first.`]
            : ['It disappears from the pricing page and every deal builder.']
        }
        actionLabel="Delete plan"
      />
    </PageContainer>
  )
}

/** One row per plan, for the spreadsheet and the PDF. */
const PLAN_COLUMNS: ExportColumn<Plan>[] = [
  { header: 'Plan', value: (p) => p.name, width: 20 },
  { header: 'Slug', value: (p) => p.slug },
  { header: 'Tagline', value: (p) => p.tagline, width: 32 },
  { header: 'Billing model', value: (p) => p.billingModel },
  { header: 'Monthly', value: (p) => p.monthlyPrice, numeric: true },
  { header: 'Yearly', value: (p) => p.yearlyPrice, numeric: true },
  { header: 'Per unit', value: (p) => p.unitPrice, numeric: true },
  { header: 'Setup fee', value: (p) => p.setupFee, numeric: true },
  { header: 'Trial days', value: (p) => p.trialDays, numeric: true },
  { header: 'Modules', value: (p) => p.features.length, numeric: true },
  { header: 'Properties', value: (p) => (p.limits.properties < 0 ? 'Unlimited' : p.limits.properties) },
  { header: 'Units', value: (p) => (p.limits.units < 0 ? 'Unlimited' : p.limits.units) },
  { header: 'Customers', value: (p) => p.customers ?? 0, numeric: true },
  { header: 'Public', value: (p) => (p.isPublic ? 'Yes' : 'No') },
  { header: 'Status', value: (p) => p.status },
]

function LimitChip({ label, value }: { label: string; value: number }) {
  return (
    <span>
      <span className="block font-semibold tabular-nums">{formatLimitValue(value)}</span>
      <span className="text-muted-foreground">{label}</span>
    </span>
  )
}
