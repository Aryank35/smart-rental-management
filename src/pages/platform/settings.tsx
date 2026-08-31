import { useEffect, useState } from 'react'
import { PageContainer } from '@/components/layout/page-container'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { FormField } from '@/components/ui/form-field'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { ErrorState } from '@/pages/admin/components/admin-ui'
import { usePlans, usePlatformSettings, useUpdateSettings } from '@/features/platform/queries'
import type { PlatformSettings, SignupMode } from '@/features/platform/types'
import { Panel } from './components/platform-ui'

const SIGNUP_MODES: { value: SignupMode; label: string; hint: string }[] = [
  {
    value: 'invite-only',
    label: 'Invite only',
    hint: 'Only you create owner logins. Public registration is refused.',
  },
  {
    value: 'trial',
    label: 'Open with a trial',
    hint: 'Anyone can register and starts on the default plan, time-boxed.',
  },
  {
    value: 'open',
    label: 'Open',
    hint: 'Anyone can register and goes straight onto the default plan.',
  },
]

/** How the business runs: who may sign up, how you invoice, who to contact. */
export function PlatformSettingsPage() {
  const { data, isLoading, isError, refetch } = usePlatformSettings()
  const { data: plans = [] } = usePlans()
  const [form, setForm] = useState<PlatformSettings | null>(null)
  const update = useUpdateSettings()

  useEffect(() => {
    if (data && !form) setForm(data)
  }, [data, form])

  if (isError) {
    return (
      <PageContainer title="Settings">
        <ErrorState onRetry={refetch} />
      </PageContainer>
    )
  }
  if (isLoading || !form) {
    return (
      <PageContainer title="Settings">
        <Skeleton className="h-96 rounded-lg" />
      </PageContainer>
    )
  }

  const mode = SIGNUP_MODES.find((m) => m.value === form.signupMode)

  const save = () =>
    update.mutate({
      product: form.product,
      signupMode: form.signupMode,
      defaultPlanId: form.defaultPlanId,
      defaultTrialDays: form.defaultTrialDays,
      currency: form.currency,
      billing: form.billing,
    })

  return (
    <PageContainer
      title="Platform settings"
      description="How the product presents itself, who may open an account, and how you bill."
      actions={
        <Button size="sm" loading={update.isPending} onClick={save}>
          Save settings
        </Button>
      }
      size="narrow"
    >
      <div className="space-y-5">
        <Panel title="Product" description="Your name and how customers reach you.">
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Product name">
              <Input
                value={form.product.name}
                onChange={(e) =>
                  setForm({ ...form, product: { ...form.product, name: e.target.value } })
                }
              />
            </FormField>
            <FormField label="Tagline">
              <Input
                value={form.product.tagline}
                onChange={(e) =>
                  setForm({ ...form, product: { ...form.product, tagline: e.target.value } })
                }
              />
            </FormField>
            <FormField label="Support email">
              <Input
                value={form.product.supportEmail}
                onChange={(e) =>
                  setForm({ ...form, product: { ...form.product, supportEmail: e.target.value } })
                }
              />
            </FormField>
            <FormField label="Sales email">
              <Input
                value={form.product.salesEmail}
                onChange={(e) =>
                  setForm({ ...form, product: { ...form.product, salesEmail: e.target.value } })
                }
              />
            </FormField>
            <FormField label="Support phone">
              <Input
                value={form.product.supportPhone}
                onChange={(e) =>
                  setForm({ ...form, product: { ...form.product, supportPhone: e.target.value } })
                }
              />
            </FormField>
          </div>
        </Panel>

        <Panel
          title="Who may open an account"
          description="The single most consequential setting on this page."
        >
          <div className="space-y-3">
            <FormField label="Signup mode">
              <Select
                value={form.signupMode}
                onValueChange={(v) => setForm({ ...form, signupMode: v as SignupMode })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SIGNUP_MODES.map((m) => (
                    <SelectItem key={m.value} value={m.value}>
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            {mode && (
              <p className="rounded-md border border-border bg-muted/40 p-3 text-sm text-muted-foreground">
                {mode.hint}
              </p>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <FormField
                label="Default plan"
                hint="Where a self-serve signup lands, and the fallback when provisioning"
              >
                <Select
                  value={form.defaultPlanId ?? 'none'}
                  onValueChange={(v) =>
                    setForm({ ...form, defaultPlanId: v === 'none' ? null : v })
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="None" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    {plans
                      .filter((p) => p.status === 'active')
                      .map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField label="Default trial days">
                <Input
                  type="number"
                  min={0}
                  value={form.defaultTrialDays}
                  onChange={(e) =>
                    setForm({ ...form, defaultTrialDays: Number(e.target.value) || 0 })
                  }
                />
              </FormField>
            </div>
          </div>
        </Panel>

        <Panel title="Billing" description="How your own invoices are numbered and taxed.">
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Invoice prefix" hint="Appears at the start of every invoice number">
              <Input
                value={form.billing.invoicePrefix}
                onChange={(e) =>
                  setForm({ ...form, billing: { ...form.billing, invoicePrefix: e.target.value } })
                }
              />
            </FormField>
            <FormField label="Tax %" hint="Applied to generated invoices">
              <Input
                type="number"
                min={0}
                max={100}
                value={form.billing.taxPercent}
                onChange={(e) =>
                  setForm({
                    ...form,
                    billing: { ...form.billing, taxPercent: Number(e.target.value) || 0 },
                  })
                }
              />
            </FormField>
            <FormField label="Payment grace days" hint="How long after the due date before chasing">
              <Input
                type="number"
                min={0}
                value={form.billing.graceDays}
                onChange={(e) =>
                  setForm({
                    ...form,
                    billing: { ...form.billing, graceDays: Number(e.target.value) || 0 },
                  })
                }
              />
            </FormField>
            <FormField label="Currency">
              <Input
                value={form.currency}
                onChange={(e) => setForm({ ...form, currency: e.target.value })}
              />
            </FormField>
          </div>

          <label className="mt-3 flex cursor-pointer items-start gap-2">
            <Checkbox
              className="mt-0.5"
              checked={form.billing.autoSuspendOnOverdue}
              onCheckedChange={(v) =>
                setForm({
                  ...form,
                  billing: { ...form.billing, autoSuspendOnOverdue: v === true },
                })
              }
            />
            <span className="text-sm">
              Suspend workspaces once grace runs out
              <span className="block text-xs text-muted-foreground">
                Off by default. Cutting a landlord off also cuts off their tenants, so this is
                usually a decision worth making by hand.
              </span>
            </span>
          </label>

          <div className="mt-3 space-y-1.5">
            <FormField
              label="Payment instructions"
              hint="Shown on invoices — bank details, UPI ID, anything they need"
            >
              <Textarea
                rows={3}
                value={form.billing.paymentInstructions}
                onChange={(e) =>
                  setForm({
                    ...form,
                    billing: { ...form.billing, paymentInstructions: e.target.value },
                  })
                }
              />
            </FormField>
          </div>
        </Panel>
      </div>
    </PageContainer>
  )
}
