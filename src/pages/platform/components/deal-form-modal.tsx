import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { FormField } from '@/components/ui/form-field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Modal,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from '@/components/ui/modal'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { useCatalog, useCreateDeal, useUpdateDeal } from '@/features/platform/queries'
import type {
  Deal,
  DealPricingMode,
  LimitOverrides,
  OrgRow,
  Plan,
} from '@/features/platform/types'
import { formatCurrency } from '@/lib/utils'
import { FeaturePicker, LimitEditor, MoneyInput } from './platform-ui'

interface DealFormModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  deal: Deal | null
  plans: Plan[]
  orgs: OrgRow[]
}

const PRICING_MODES: { value: DealPricingMode; label: string; hint: string }[] = [
  { value: 'plan', label: 'List price', hint: 'They pay exactly what the plan says.' },
  { value: 'percent', label: 'Percentage off', hint: 'A discount against the list price.' },
  { value: 'flat', label: 'Amount off', hint: 'A fixed rupee amount off the list price.' },
  { value: 'custom', label: 'Custom price', hint: 'A number you struck by hand.' },
]

/**
 * The quote builder.
 *
 * A deal is where the negotiation actually gets written down — the price, the
 * modules thrown in, the ceilings raised, and how long the terms hold. Because
 * accepting the deal is what provisions the account, whatever is agreed here is
 * exactly what the customer ends up with.
 */
export function DealFormModal({ open, onOpenChange, deal, plans, orgs }: DealFormModalProps) {
  const { data: catalog } = useCatalog()
  const [form, setForm] = useState(() => toForm(deal, plans))
  const [errors, setErrors] = useState<Record<string, string>>({})

  const close = () => onOpenChange(false)
  const create = useCreateDeal(close)
  const update = useUpdateDeal(close)
  const saving = create.isPending || update.isPending

  const plan = plans.find((p) => p.id === form.planId)
  const listPrice = plan
    ? (form.billingCycle === 'yearly'
        ? plan.yearlyPrice || plan.monthlyPrice * 12
        : plan.monthlyPrice) +
      (plan.billingModel === 'flat'
        ? 0
        : plan.unitPrice * form.unitCount * (form.billingCycle === 'yearly' ? 12 : 1))
    : 0

  const dealPrice = (() => {
    switch (form.mode) {
      case 'percent':
        return Math.max(0, Math.round(listPrice - (listPrice * form.percentOff) / 100))
      case 'flat':
        return Math.max(0, Math.round(listPrice - form.amountOff))
      case 'custom':
        return Math.max(0, Math.round(form.customPrice))
      default:
        return listPrice
    }
  })()
  const saving_pct = listPrice > 0 ? Math.round(((listPrice - dealPrice) / listPrice) * 100) : 0

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [key]: value }))

  const submit = () => {
    const next: Record<string, string> = {}
    if (form.title.trim().length < 2) next.title = 'Give the deal a name'
    if (!form.planId) next.planId = 'Pick a plan'
    if (!form.orgId && form.prospectName.trim().length < 2) {
      next.prospectName = 'Name the prospect, or attach an existing customer'
    }
    setErrors(next)
    if (Object.keys(next).length > 0) return

    const payload = {
      title: form.title.trim(),
      orgId: form.orgId || null,
      prospect: {
        name: form.prospectName.trim(),
        business: form.prospectBusiness.trim(),
        email: form.prospectEmail.trim(),
        phone: form.prospectPhone.trim(),
        city: form.prospectCity.trim(),
        unitCount: form.unitCount,
      },
      planId: form.planId,
      billingCycle: form.billingCycle,
      pricing: {
        mode: form.mode,
        percentOff: form.percentOff,
        amountOff: form.amountOff,
        customPrice: form.customPrice,
        setupFee: form.setupFee,
        durationMonths: form.durationMonths,
      },
      trialDays: form.trialDays,
      extraFeatures: form.extraFeatures,
      blockedFeatures: form.blockedFeatures,
      limitOverrides: form.limitOverrides,
      validUntil: form.validUntil || null,
      status: form.status,
      terms: form.terms.trim(),
      notes: form.notes.trim(),
    }

    if (deal) update.mutate({ id: deal.id, input: payload })
    else create.mutate(payload)
  }

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent className="max-h-[92dvh] max-w-3xl overflow-y-auto">
        <ModalHeader>
          <ModalTitle>{deal ? `Edit ${deal.code}` : 'New deal'}</ModalTitle>
          <ModalDescription>
            Write down what you are offering. Accepting the deal is what turns it into a live
            workspace on exactly these terms.
          </ModalDescription>
        </ModalHeader>

        <Tabs defaultValue="terms">
          <TabsList className="w-full justify-start">
            <TabsTrigger value="terms">Terms</TabsTrigger>
            <TabsTrigger value="who">Who</TabsTrigger>
            <TabsTrigger value="sweeteners">Sweeteners</TabsTrigger>
          </TabsList>

          <TabsContent value="terms" className="space-y-4">
            <FormField label="Deal name" required error={errors.title}>
              <Input
                value={form.title}
                onChange={(e) => set('title', e.target.value)}
                placeholder="Patnaik Properties — 3 buildings"
                error={!!errors.title}
              />
            </FormField>

            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Plan" required error={errors.planId}>
                <Select value={form.planId} onValueChange={(v) => set('planId', v)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose a plan" />
                  </SelectTrigger>
                  <SelectContent>
                    {plans
                      .filter((p) => p.status === 'active')
                      .map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name}
                          {p.isPublic ? '' : ' (private)'}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField label="Billing cycle">
                <Select
                  value={form.billingCycle}
                  onValueChange={(v) => set('billingCycle', v as 'monthly' | 'yearly')}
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
            </div>

            <FormField label="How it is priced">
              <Select
                value={form.mode}
                onValueChange={(v) => set('mode', v as DealPricingMode)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRICING_MODES.map((m) => (
                    <SelectItem key={m.value} value={m.value}>
                      {m.label} — {m.hint}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <div className="grid gap-3 sm:grid-cols-2">
              {form.mode === 'percent' && (
                <FormField label="Percent off">
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    value={form.percentOff}
                    onChange={(e) => set('percentOff', Number(e.target.value) || 0)}
                  />
                </FormField>
              )}
              {form.mode === 'flat' && (
                <FormField label="Amount off">
                  <MoneyInput value={form.amountOff} onChange={(v) => set('amountOff', v)} />
                </FormField>
              )}
              {form.mode === 'custom' && (
                <FormField label="Custom price">
                  <MoneyInput value={form.customPrice} onChange={(v) => set('customPrice', v)} />
                </FormField>
              )}
              <FormField label="Setup fee" hint="Charged once, on the first invoice">
                <MoneyInput value={form.setupFee} onChange={(v) => set('setupFee', v)} />
              </FormField>
              <FormField label="Discount holds for" hint="Months. 0 = for the life of the account">
                <Input
                  type="number"
                  min={0}
                  value={form.durationMonths}
                  onChange={(e) => set('durationMonths', Number(e.target.value) || 0)}
                />
              </FormField>
              <FormField label="Trial days">
                <Input
                  type="number"
                  min={0}
                  value={form.trialDays}
                  onChange={(e) => set('trialDays', Number(e.target.value) || 0)}
                />
              </FormField>
              <FormField label="Offer valid until">
                <Input
                  type="date"
                  value={form.validUntil}
                  onChange={(e) => set('validUntil', e.target.value)}
                />
              </FormField>
              <FormField label="Stage">
                <Select
                  value={form.status}
                  onValueChange={(v) => set('status', v as typeof form.status)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="draft">Draft</SelectItem>
                    <SelectItem value="sent">Sent</SelectItem>
                    <SelectItem value="declined">Declined</SelectItem>
                    <SelectItem value="expired">Expired</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
            </div>

            <div className="rounded-md border border-border bg-muted/40 p-3">
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-sm text-muted-foreground">List</span>
                <span className="text-sm line-through">{formatCurrency(listPrice)}</span>
                <span className="text-sm text-muted-foreground">→ they pay</span>
                <span className="text-lg font-bold tabular-nums">
                  {formatCurrency(dealPrice)}
                  <span className="text-sm font-normal text-muted-foreground">
                    /{form.billingCycle === 'yearly' ? 'year' : 'month'}
                  </span>
                </span>
                {saving_pct > 0 && (
                  <span className="rounded-full bg-success/15 px-2 py-0.5 text-xs font-medium text-success">
                    {saving_pct}% off
                  </span>
                )}
              </div>
              {form.setupFee > 0 && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Plus {formatCurrency(form.setupFee)} setup, charged once.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="deal-terms">Terms shown on the quote</Label>
              <Textarea
                id="deal-terms"
                rows={3}
                value={form.terms}
                onChange={(e) => set('terms', e.target.value)}
                placeholder="What is included, how long the price holds, notice period."
              />
            </div>
          </TabsContent>

          <TabsContent value="who" className="space-y-4">
            <FormField
              label="Existing customer"
              hint="Attach the deal to a workspace you already run, or leave blank for a new prospect"
            >
              <Select
                value={form.orgId || 'none'}
                onValueChange={(v) => set('orgId', v === 'none' ? '' : v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="New prospect" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">New prospect</SelectItem>
                  {orgs.map((org) => (
                    <SelectItem key={org.id} value={org.id}>
                      {org.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            {!form.orgId && (
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField label="Contact name" required error={errors.prospectName}>
                  <Input
                    value={form.prospectName}
                    onChange={(e) => set('prospectName', e.target.value)}
                    error={!!errors.prospectName}
                  />
                </FormField>
                <FormField label="Business">
                  <Input
                    value={form.prospectBusiness}
                    onChange={(e) => set('prospectBusiness', e.target.value)}
                  />
                </FormField>
                <FormField label="Email">
                  <Input
                    type="email"
                    value={form.prospectEmail}
                    onChange={(e) => set('prospectEmail', e.target.value)}
                  />
                </FormField>
                <FormField label="Phone">
                  <Input
                    value={form.prospectPhone}
                    onChange={(e) => set('prospectPhone', e.target.value)}
                  />
                </FormField>
                <FormField label="City">
                  <Input
                    value={form.prospectCity}
                    onChange={(e) => set('prospectCity', e.target.value)}
                  />
                </FormField>
              </div>
            )}

            <FormField
              label="Portfolio size"
              hint="Units they manage — drives the price on metered plans"
            >
              <Input
                type="number"
                min={0}
                value={form.unitCount}
                onChange={(e) => set('unitCount', Number(e.target.value) || 0)}
              />
            </FormField>

            <div className="space-y-1.5">
              <Label htmlFor="deal-notes">Internal notes</Label>
              <Textarea
                id="deal-notes"
                rows={3}
                value={form.notes}
                onChange={(e) => set('notes', e.target.value)}
                placeholder="What they asked for, what they pushed back on, who else they are looking at."
              />
            </div>
          </TabsContent>

          <TabsContent value="sweeteners" className="space-y-6">
            <section>
              <h3 className="mb-1 text-sm font-semibold">Modules thrown in</h3>
              <p className="mb-3 text-xs text-muted-foreground">
                Granted on top of {plan?.name ?? 'the plan'} when the deal is accepted.
              </p>
              <FeaturePicker
                catalog={catalog}
                value={form.extraFeatures}
                onChange={(next) => {
                  set('extraFeatures', next)
                  set(
                    'blockedFeatures',
                    form.blockedFeatures.filter((k) => !next.includes(k))
                  )
                }}
                inherited={plan?.features ?? []}
                mode="delta"
              />
            </section>

            <section>
              <h3 className="mb-1 text-sm font-semibold">Modules held back</h3>
              <p className="mb-3 text-xs text-muted-foreground">
                Kept off even though the plan includes them.
              </p>
              <FeaturePicker
                catalog={catalog}
                value={form.blockedFeatures}
                onChange={(next) => {
                  set('blockedFeatures', next)
                  set(
                    'extraFeatures',
                    form.extraFeatures.filter((k) => !next.includes(k))
                  )
                }}
                inherited={plan?.features ?? []}
                mode="delta"
              />
            </section>

            <section>
              <h3 className="mb-1 text-sm font-semibold">Raised ceilings</h3>
              <p className="mb-3 text-xs text-muted-foreground">
                Override any plan limit for this customer alone.
              </p>
              <LimitEditor
                limits={catalog?.limits}
                value={form.limitOverrides}
                onChange={(next) => set('limitOverrides', next)}
                inherited={plan?.limits}
                allowInherit
              />
            </section>
          </TabsContent>
        </Tabs>

        <ModalFooter>
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button onClick={submit} loading={saving}>
            {deal ? 'Save deal' : 'Create deal'}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  )
}

function toForm(deal: Deal | null, plans: Plan[]) {
  return {
    title: deal?.title ?? '',
    orgId: deal?.orgId ?? '',
    prospectName: deal?.prospect.name ?? '',
    prospectBusiness: deal?.prospect.business ?? '',
    prospectEmail: deal?.prospect.email ?? '',
    prospectPhone: deal?.prospect.phone ?? '',
    prospectCity: deal?.prospect.city ?? '',
    unitCount: deal?.prospect.unitCount ?? 0,
    planId: deal?.planId ?? plans.find((p) => p.isDefault)?.id ?? plans[0]?.id ?? '',
    billingCycle: deal?.billingCycle ?? ('monthly' as 'monthly' | 'yearly'),
    mode: deal?.pricing.mode ?? ('plan' as DealPricingMode),
    percentOff: deal?.pricing.percentOff ?? 0,
    amountOff: deal?.pricing.amountOff ?? 0,
    customPrice: deal?.pricing.customPrice ?? 0,
    setupFee: deal?.pricing.setupFee ?? 0,
    durationMonths: deal?.pricing.durationMonths ?? 0,
    trialDays: deal?.trialDays ?? 0,
    extraFeatures: deal?.extraFeatures ?? [],
    blockedFeatures: deal?.blockedFeatures ?? [],
    limitOverrides: (deal?.limitOverrides ?? {}) as LimitOverrides,
    validUntil: deal?.validUntil ? deal.validUntil.slice(0, 10) : '',
    status: (deal?.status ?? 'draft') as 'draft' | 'sent' | 'declined' | 'expired',
    terms: deal?.terms ?? '',
    notes: deal?.notes ?? '',
  }
}
