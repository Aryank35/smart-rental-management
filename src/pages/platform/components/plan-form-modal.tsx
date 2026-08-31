import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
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
import { useCatalog, useCreatePlan, useUpdatePlan } from '@/features/platform/queries'
import type { LimitKey, LimitSet, Plan, PlanAccent } from '@/features/platform/types'
import { formatCurrency } from '@/lib/utils'
import { FeaturePicker, LimitEditor, MoneyInput } from './platform-ui'

interface PlanFormModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Editing an existing plan, or null to draft a new one. */
  plan: Plan | null
}

const ACCENTS: { value: PlanAccent; label: string }[] = [
  { value: 'info', label: 'Blue' },
  { value: 'primary', label: 'Brand' },
  { value: 'success', label: 'Green' },
  { value: 'warning', label: 'Amber' },
  { value: 'destructive', label: 'Red' },
]

const DEFAULT_LIMITS: LimitSet = {
  properties: 3,
  units: 25,
  tenants: 25,
  staff: 5,
  adminSeats: 1,
  storageMb: 200,
}

/**
 * The plan builder — where a package becomes something you can sell.
 *
 * Split into what it costs, what it includes and how it is presented, because
 * those are three separate decisions that get made at different times.
 */
export function PlanFormModal({ open, onOpenChange, plan }: PlanFormModalProps) {
  const { data: catalog } = useCatalog()
  const [form, setForm] = useState(() => toForm(plan, catalog?.features.filter((f) => f.always || f.defaultOn).map((f) => f.key) ?? []))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [highlight, setHighlight] = useState('')

  const close = () => onOpenChange(false)
  const create = useCreatePlan(close)
  const update = useUpdatePlan(close)
  const saving = create.isPending || update.isPending

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [key]: value }))

  const yearlySaving =
    form.monthlyPrice > 0 && form.yearlyPrice > 0
      ? Math.round(((form.monthlyPrice * 12 - form.yearlyPrice) / (form.monthlyPrice * 12)) * 100)
      : 0

  const submit = () => {
    const next: Record<string, string> = {}
    if (form.name.trim().length < 2) next.name = 'Name the plan'
    if (!/^[a-z0-9-]{2,40}$/.test(form.slug)) {
      next.slug = 'Lowercase letters, numbers and hyphens only'
    }
    setErrors(next)
    if (Object.keys(next).length > 0) return

    const payload = {
      name: form.name.trim(),
      slug: form.slug,
      tagline: form.tagline.trim(),
      description: form.description.trim(),
      billingModel: form.billingModel,
      currency: 'INR',
      monthlyPrice: form.monthlyPrice,
      yearlyPrice: form.yearlyPrice,
      unitPrice: form.unitPrice,
      setupFee: form.setupFee,
      trialDays: form.trialDays,
      features: form.features,
      limits: form.limits,
      highlights: form.highlights,
      badge: form.badge.trim(),
      accent: form.accent,
      isPublic: form.isPublic,
      isDefault: form.isDefault,
      status: form.status,
      sortOrder: form.sortOrder,
    }

    if (plan) update.mutate({ id: plan.id, input: payload })
    else create.mutate(payload)
  }

  const addHighlight = () => {
    const value = highlight.trim()
    if (!value || form.highlights.length >= 12) return
    set('highlights', [...form.highlights, value])
    setHighlight('')
  }

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent className="max-h-[92dvh] max-w-3xl overflow-y-auto">
        <ModalHeader>
          <ModalTitle>{plan ? `Edit ${plan.name}` : 'New plan'}</ModalTitle>
          <ModalDescription>
            Price it, decide what it includes, and choose how it appears on your pricing page.
          </ModalDescription>
        </ModalHeader>

        <Tabs defaultValue="pricing">
          <TabsList className="w-full justify-start">
            <TabsTrigger value="pricing">Pricing</TabsTrigger>
            <TabsTrigger value="features">
              Features
              <span className="ml-1 text-xs text-muted-foreground">({form.features.length})</span>
            </TabsTrigger>
            <TabsTrigger value="limits">Limits</TabsTrigger>
            <TabsTrigger value="presentation">Presentation</TabsTrigger>
          </TabsList>

          <TabsContent value="pricing" className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Plan name" required error={errors.name}>
                <Input
                  value={form.name}
                  onChange={(e) => {
                    const name = e.target.value
                    setForm((f) => ({
                      ...f,
                      name,
                      // Keep the slug in step while drafting; stop once it is live.
                      slug: plan ? f.slug : slugify(name),
                    }))
                  }}
                  placeholder="Growth"
                  error={!!errors.name}
                />
              </FormField>
              <FormField label="Slug" required error={errors.slug} hint="Used in links and quotes">
                <Input
                  value={form.slug}
                  onChange={(e) => set('slug', slugify(e.target.value))}
                  placeholder="growth"
                  error={!!errors.slug}
                />
              </FormField>
            </div>

            <FormField label="Tagline" hint="One line, shown under the plan name">
              <Input
                value={form.tagline}
                onChange={(e) => set('tagline', e.target.value)}
                placeholder="For a growing portfolio"
              />
            </FormField>

            <FormField label="Billing model">
              <Select
                value={form.billingModel}
                onValueChange={(v) => set('billingModel', v as typeof form.billingModel)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="flat">Flat — one price for the workspace</SelectItem>
                  <SelectItem value="per-unit">Per unit — base plus a rate per unit</SelectItem>
                  <SelectItem value="per-tenant">Per tenant — base plus a rate per tenant</SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Monthly price">
                <MoneyInput value={form.monthlyPrice} onChange={(v) => set('monthlyPrice', v)} />
              </FormField>
              <FormField
                label="Yearly price"
                hint={
                  yearlySaving > 0
                    ? `${yearlySaving}% cheaper than paying monthly`
                    : 'Leave 0 to charge 12× the monthly price'
                }
              >
                <MoneyInput value={form.yearlyPrice} onChange={(v) => set('yearlyPrice', v)} />
              </FormField>
              {form.billingModel !== 'flat' && (
                <FormField
                  label="Rate per unit / tenant"
                  hint="Added per month on top of the base"
                >
                  <MoneyInput value={form.unitPrice} onChange={(v) => set('unitPrice', v)} />
                </FormField>
              )}
              <FormField label="One-time setup fee">
                <MoneyInput value={form.setupFee} onChange={(v) => set('setupFee', v)} />
              </FormField>
              <FormField label="Trial days" hint="0 means no trial">
                <Input
                  type="number"
                  min={0}
                  value={form.trialDays}
                  onChange={(e) => set('trialDays', Number(e.target.value) || 0)}
                />
              </FormField>
            </div>

            <div className="rounded-md border border-border bg-muted/40 p-3 text-sm">
              A customer on this plan pays{' '}
              <span className="font-semibold">{formatCurrency(form.monthlyPrice)}</span> a month, or{' '}
              <span className="font-semibold">
                {formatCurrency(form.yearlyPrice || form.monthlyPrice * 12)}
              </span>{' '}
              a year
              {form.billingModel !== 'flat' && form.unitPrice > 0 && (
                <>
                  , plus {formatCurrency(form.unitPrice)} per{' '}
                  {form.billingModel === 'per-unit' ? 'unit' : 'tenant'} per month
                </>
              )}
              .
            </div>
          </TabsContent>

          <TabsContent value="features">
            <FeaturePicker
              catalog={catalog}
              value={form.features}
              onChange={(next) => set('features', next)}
            />
          </TabsContent>

          <TabsContent value="limits" className="space-y-3">
            <p className="text-sm text-muted-foreground">
              How far a customer on this plan can grow before they need the next one. Use the
              infinity button for no ceiling.
            </p>
            <LimitEditor
              limits={catalog?.limits}
              value={form.limits}
              onChange={(next) =>
                set('limits', { ...form.limits, ...(next as Partial<LimitSet>) } as LimitSet)
              }
            />
          </TabsContent>

          <TabsContent value="presentation" className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Badge" hint='e.g. "Most popular" — leave blank for none'>
                <Input value={form.badge} onChange={(e) => set('badge', e.target.value)} />
              </FormField>
              <FormField label="Card accent">
                <Select
                  value={form.accent}
                  onValueChange={(v) => set('accent', v as PlanAccent)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ACCENTS.map((a) => (
                      <SelectItem key={a.value} value={a.value}>
                        {a.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField label="Sort order" hint="Lower shows first">
                <Input
                  type="number"
                  min={0}
                  value={form.sortOrder}
                  onChange={(e) => set('sortOrder', Number(e.target.value) || 0)}
                />
              </FormField>
              <FormField label="Status">
                <Select
                  value={form.status}
                  onValueChange={(v) => set('status', v as 'active' | 'archived')}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="archived">Archived</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="plan-description">Description</Label>
              <Textarea
                id="plan-description"
                rows={2}
                value={form.description}
                onChange={(e) => set('description', e.target.value)}
                placeholder="Who this plan is for, in a sentence."
              />
            </div>

            <div className="space-y-2">
              <Label>Highlights</Label>
              <p className="text-xs text-muted-foreground">
                The three or four lines that sell the plan, shown above the feature list.
              </p>
              <div className="flex gap-2">
                <Input
                  value={highlight}
                  onChange={(e) => setHighlight(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      addHighlight()
                    }
                  }}
                  placeholder="Up to 10 properties, 120 units"
                />
                <Button type="button" variant="outline" size="icon" onClick={addHighlight}>
                  <Plus className="size-4" />
                </Button>
              </div>
              {form.highlights.length > 0 && (
                <ul className="space-y-1.5">
                  {form.highlights.map((item, i) => (
                    <li
                      key={`${item}-${i}`}
                      className="flex items-center gap-2 rounded-md border border-border px-3 py-1.5 text-sm"
                    >
                      <span className="min-w-0 flex-1 truncate">{item}</span>
                      <button
                        type="button"
                        className="text-muted-foreground hover:text-destructive"
                        onClick={() =>
                          set('highlights', form.highlights.filter((_, idx) => idx !== i))
                        }
                      >
                        <X className="size-3.5" />
                        <span className="sr-only">Remove</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-2 rounded-md border border-border p-3">
              <label className="flex cursor-pointer items-start gap-2">
                <Checkbox
                  className="mt-0.5"
                  checked={form.isPublic}
                  onCheckedChange={(v) => set('isPublic', v === true)}
                />
                <span className="text-sm">
                  List on the public pricing page
                  <span className="block text-xs text-muted-foreground">
                    Turn this off for a plan you only ever quote inside a deal.
                  </span>
                </span>
              </label>
              <label className="flex cursor-pointer items-start gap-2">
                <Checkbox
                  className="mt-0.5"
                  checked={form.isDefault}
                  onCheckedChange={(v) => set('isDefault', v === true)}
                />
                <span className="text-sm">
                  Make this the default plan
                  <span className="block text-xs text-muted-foreground">
                    New workspaces land here when no plan is chosen. Only one plan can hold this.
                  </span>
                </span>
              </label>
            </div>
          </TabsContent>
        </Tabs>

        <ModalFooter>
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button onClick={submit} loading={saving}>
            {plan ? 'Save plan' : 'Create plan'}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  )
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40)
}

function toForm(plan: Plan | null, defaultFeatures: string[]) {
  return {
    name: plan?.name ?? '',
    slug: plan?.slug ?? '',
    tagline: plan?.tagline ?? '',
    description: plan?.description ?? '',
    billingModel: plan?.billingModel ?? ('flat' as const),
    monthlyPrice: plan?.monthlyPrice ?? 0,
    yearlyPrice: plan?.yearlyPrice ?? 0,
    unitPrice: plan?.unitPrice ?? 0,
    setupFee: plan?.setupFee ?? 0,
    trialDays: plan?.trialDays ?? 14,
    features: plan?.features ?? defaultFeatures,
    limits: (plan?.limits ?? DEFAULT_LIMITS) as LimitSet,
    highlights: plan?.highlights ?? [],
    badge: plan?.badge ?? '',
    accent: plan?.accent ?? ('primary' as PlanAccent),
    isPublic: plan?.isPublic ?? true,
    isDefault: plan?.isDefault ?? false,
    status: plan?.status ?? ('active' as const),
    sortOrder: plan?.sortOrder ?? 0,
  }
}

export type { LimitKey }
