import { ArrowRight, Sparkles } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { FormField } from '@/components/ui/form-field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useUpdateSubscription } from '@/features/platform/queries'
import type { OrgDetail, Plan } from '@/features/platform/types'
import { cn, formatCurrency } from '@/lib/utils'
import { MoneyInput } from '../platform-ui'
import { SaveBar, useDirtyForm } from './form-state'

/** How this customer's price is arrived at. Mirrors the deal builder. */
type PricingMode = 'list' | 'percent' | 'flat' | 'custom'

const MODES: { value: PricingMode; label: string; hint: string }[] = [
  { value: 'list', label: 'List price', hint: 'They pay what the plan says.' },
  { value: 'percent', label: 'Percentage off', hint: 'A discount against the list price.' },
  { value: 'flat', label: 'Amount off', hint: 'A fixed sum off the list price.' },
  { value: 'custom', label: 'Custom price', hint: 'A number you struck by hand.' },
]

/**
 * What this customer is on and what they pay.
 *
 * The seven pricing fields that used to sit here at once are now behind a
 * single choice of how the price is arrived at — because a customer is on
 * exactly one of those arrangements, and showing the other six invites the
 * contradictory combinations the server would then have to resolve.
 */
export function PlanTab({ data, plans }: { data: OrgDetail; plans: Plan[] }) {
  const sub = data.subscription
  const form = useDirtyForm({
    planId: sub?.planId ?? plans[0]?.id ?? '',
    status: sub?.status ?? 'active',
    billingCycle: sub?.billingCycle ?? 'monthly',
    mode: initialMode(sub),
    /** null means "follow the plan's list price"; 0 is a real, free base. */
    basePrice: (sub?.basePrice ?? null) as number | null,
    discountPercent: sub?.discountPercent ?? 0,
    discountAmount: sub?.discountAmount ?? 0,
    customPrice: sub?.customPrice ?? 0,
    setupFee: sub?.setupFee ?? 0,
    discountMonths: sub?.discountMonths ?? 0,
    quantity: sub?.quantity ?? 0,
    trialEndsAt: sub?.trialEndsAt ? sub.trialEndsAt.slice(0, 10) : '',
    notes: sub?.notes ?? '',
  })
  const f = form.value

  const update = useUpdateSubscription(() => form.commit())
  const plan = plans.find((p) => p.id === f.planId)

  const listPrice = plan
    ? (f.billingCycle === 'yearly' ? plan.yearlyPrice || plan.monthlyPrice * 12 : plan.monthlyPrice) +
      (plan.billingModel === 'flat'
        ? 0
        : plan.unitPrice * f.quantity * (f.billingCycle === 'yearly' ? 12 : 1))
    : 0

  // The base a discount applies to. A hand-set figure wins over the plan's list
  // price — including a deliberate zero, which `||` would have swallowed.
  const base = f.basePrice ?? listPrice
  const payable = (() => {
    switch (f.mode) {
      case 'percent':
        return Math.max(0, Math.round(base - (base * f.discountPercent) / 100))
      case 'flat':
        return Math.max(0, Math.round(base - f.discountAmount))
      case 'custom':
        return Math.max(0, Math.round(f.customPrice))
      default:
        return Math.round(base)
    }
  })()
  const saved = listPrice > 0 ? Math.round(((listPrice - payable) / listPrice) * 100) : 0
  const perLabel = f.billingCycle === 'yearly' ? 'year' : 'month'

  const save = () =>
    update.mutate({
      orgId: data.org.id,
      input: {
        planId: f.planId,
        status: f.status,
        billingCycle: f.billingCycle as 'monthly' | 'yearly',
        basePrice: base,
        discountPercent: f.mode === 'percent' ? f.discountPercent : 0,
        discountAmount: f.mode === 'flat' ? f.discountAmount : 0,
        customPrice: f.mode === 'custom' ? f.customPrice : null,
        setupFee: f.setupFee,
        discountMonths: f.mode === 'list' ? 0 : f.discountMonths,
        quantity: f.quantity,
        trialEndsAt: f.trialEndsAt || null,
        notes: f.notes,
      },
    })

  return (
    <div className="space-y-6">
      {/* The number everyone came here for, before any of the controls. */}
      <Card className="border-primary/30 bg-primary/5">
        <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <p className="text-xs text-muted-foreground">This customer pays</p>
            <p className="mt-0.5 flex items-baseline gap-1.5">
              <span className="text-2xl font-bold tracking-tight tabular-nums">
                {formatCurrency(payable)}
              </span>
              <span className="text-sm text-muted-foreground">/{perLabel}</span>
              {saved > 0 && <Badge variant="success">{saved}% off list</Badge>}
            </p>
            {f.setupFee > 0 && (
              <p className="mt-1 text-xs text-muted-foreground">
                Plus {formatCurrency(f.setupFee)} once, on their first invoice.
              </p>
            )}
          </div>

          {saved > 0 && listPrice > 0 && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <span className="line-through">{formatCurrency(listPrice)}</span>
              <ArrowRight className="size-4" />
              <span className="font-semibold text-foreground">{formatCurrency(payable)}</span>
            </div>
          )}
        </CardContent>
      </Card>

      <section className="space-y-3">
        <SectionHeading title="Plan" hint="What package they are on, and how often they are billed." />
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Plan">
            <Select value={f.planId} onValueChange={(v) => form.patch({ planId: v })}>
              <SelectTrigger>
                <SelectValue placeholder="Choose a plan" />
              </SelectTrigger>
              <SelectContent>
                {plans.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                    {p.isPublic ? '' : ' · private'}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          <FormField label="Billing cycle">
            <Select
              value={f.billingCycle}
              onValueChange={(v) => form.patch({ billingCycle: v as 'monthly' | 'yearly' })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="monthly">Monthly</SelectItem>
                <SelectItem value="yearly">Yearly</SelectItem>
              </SelectContent>
            </Select>
          </FormField>

          <FormField label="Subscription status">
            <Select
              value={f.status}
              onValueChange={(v) => form.patch({ status: v as typeof f.status })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="trialing">Trial</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="past_due">Past due</SelectItem>
                <SelectItem value="suspended">Suspended</SelectItem>
                <SelectItem value="cancelled">Cancelled</SelectItem>
                <SelectItem value="expired">Expired</SelectItem>
              </SelectContent>
            </Select>
          </FormField>

          <FormField label="Trial ends" hint="Leave empty if they are not on a trial">
            <Input
              type="date"
              value={f.trialEndsAt}
              onChange={(e) => form.patch({ trialEndsAt: e.target.value })}
            />
          </FormField>

          {plan && plan.billingModel !== 'flat' && (
            <FormField
              label={plan.billingModel === 'per-unit' ? 'Units billed' : 'Tenants billed'}
              hint={`${formatCurrency(plan.unitPrice)} each per month`}
            >
              <Input
                type="number"
                min={0}
                value={f.quantity}
                onChange={(e) => form.patch({ quantity: Number(e.target.value) || 0 })}
              />
            </FormField>
          )}
        </div>
      </section>

      <section className="space-y-3">
        <SectionHeading
          title="Price"
          hint={
            plan
              ? `${plan.name} lists at ${formatCurrency(listPrice)} per ${perLabel} for this customer.`
              : 'Pick a plan to see the list price.'
          }
        />

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {MODES.map((mode) => (
            <button
              key={mode.value}
              type="button"
              onClick={() =>
                form.patch({
                  mode: mode.value,
                  // Seed the custom price from what they pay now, so switching
                  // to it never resets the figure to zero.
                  customPrice: mode.value === 'custom' && !f.customPrice ? payable : f.customPrice,
                })
              }
              className={cn(
                'rounded-lg border p-3 text-left transition-colors',
                f.mode === mode.value
                  ? 'border-primary/50 bg-primary/5'
                  : 'border-border hover:bg-accent/50'
              )}
            >
              <span className="flex items-center gap-1.5 text-sm font-medium">
                {mode.value === 'custom' && <Sparkles className="size-3.5 text-primary" />}
                {mode.label}
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">{mode.hint}</span>
            </button>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <FormField
            label="Base price"
            hint={
              f.mode === 'custom'
                ? 'Not used while a custom price is set'
                : f.basePrice === null
                  ? 'Following the plan list price'
                  : 'Set by hand'
            }
          >
            <div className="flex gap-2">
              <MoneyInput
                value={base}
                disabled={f.mode === 'custom'}
                onChange={(v) => form.patch({ basePrice: v })}
              />
              {plan && f.basePrice !== null && base !== listPrice && f.mode !== 'custom' && (
                <button
                  type="button"
                  onClick={() => form.patch({ basePrice: null })}
                  className="shrink-0 whitespace-nowrap text-xs text-muted-foreground underline-offset-2 hover:underline"
                >
                  Use list
                </button>
              )}
            </div>
          </FormField>

          {f.mode === 'percent' && (
            <FormField label="Percentage off">
              <Input
                type="number"
                min={0}
                max={100}
                value={f.discountPercent}
                onChange={(e) => form.patch({ discountPercent: Number(e.target.value) || 0 })}
              />
            </FormField>
          )}
          {f.mode === 'flat' && (
            <FormField label="Amount off">
              <MoneyInput
                value={f.discountAmount}
                onChange={(v) => form.patch({ discountAmount: v })}
              />
            </FormField>
          )}
          {f.mode === 'custom' && (
            <FormField label="Custom price" hint="Replaces the calculation entirely">
              <MoneyInput value={f.customPrice} onChange={(v) => form.patch({ customPrice: v })} />
            </FormField>
          )}

          <FormField label="One-time setup fee">
            <MoneyInput value={f.setupFee} onChange={(v) => form.patch({ setupFee: v })} />
          </FormField>

          {f.mode !== 'list' && (
            <FormField
              label="Discount holds for"
              hint="Months. Leave at 0 for the life of the account."
            >
              <Input
                type="number"
                min={0}
                value={f.discountMonths}
                onChange={(e) => form.patch({ discountMonths: Number(e.target.value) || 0 })}
              />
            </FormField>
          )}
        </div>
      </section>

      <section className="space-y-1.5">
        <Label htmlFor="sub-notes">Deal notes</Label>
        <Textarea
          id="sub-notes"
          rows={2}
          value={f.notes}
          onChange={(e) => form.patch({ notes: e.target.value })}
          placeholder="What was agreed, with whom, and when it should be revisited."
        />
        <p className="text-xs text-muted-foreground">Internal only — the owner never sees this.</p>
      </section>

      <SaveBar
        dirty={form.dirty}
        saving={update.isPending}
        onSave={save}
        onReset={form.reset}
        label="Save plan & price"
      />
    </div>
  )
}

function SectionHeading({ title, hint }: { title: string; hint: string }) {
  return (
    <div>
      <h3 className="text-sm font-semibold">{title}</h3>
      <p className="text-xs text-muted-foreground">{hint}</p>
    </div>
  )
}

/** Read the arrangement back out of a saved subscription. */
function initialMode(sub: OrgDetail['subscription']): PricingMode {
  if (!sub) return 'list'
  if (sub.customPrice !== null && sub.customPrice !== undefined) return 'custom'
  if (sub.discountPercent > 0) return 'percent'
  if (sub.discountAmount > 0) return 'flat'
  return 'list'
}
