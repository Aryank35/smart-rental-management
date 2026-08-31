import { useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { FormField } from '@/components/ui/form-field'
import { Input } from '@/components/ui/input'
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
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { useCreateOwner } from '@/features/platform/queries'
import type { OwnerCredentials, Plan } from '@/features/platform/types'
import { formatCurrency } from '@/lib/utils'
import { CredentialCard } from './platform-ui'

interface OwnerFormModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  plans: Plan[]
}

/** A readable password the super admin can say out loud over a phone call. */
function suggestPassword() {
  const words = ['Anchor', 'Harbour', 'Meadow', 'Falcon', 'Cobalt', 'Juniper', 'Summit', 'Orchid']
  const word = words[Math.floor(Math.random() * words.length)]
  const digits = String(Math.floor(1000 + Math.random() * 9000))
  return `${word}@${digits}`
}

/**
 * Provision a new owner.
 *
 * One screen, because it is one decision: who they are, what they get, and
 * what they pay. It ends by showing the credentials once, which is the whole
 * point of an invite-only product — the super admin hands over the login.
 */
export function OwnerFormModal({ open, onOpenChange, plans }: OwnerFormModalProps) {
  const activePlans = plans.filter((p) => p.status === 'active')
  const [form, setForm] = useState(() => blankForm(activePlans))
  const [credentials, setCredentials] = useState<OwnerCredentials | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})

  const create = useCreateOwner((result) => {
    setCredentials(result.credentials)
  })

  const selectedPlan = activePlans.find((p) => p.id === form.planId)
  const price =
    selectedPlan &&
    (form.billingCycle === 'yearly'
      ? selectedPlan.yearlyPrice || selectedPlan.monthlyPrice * 12
      : selectedPlan.monthlyPrice)

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [key]: value }))

  const close = () => {
    onOpenChange(false)
    // Reset only after the dialog has finished animating out.
    window.setTimeout(() => {
      setForm(blankForm(activePlans))
      setCredentials(null)
      setErrors({})
    }, 200)
  }

  const submit = () => {
    const next: Record<string, string> = {}
    if (form.ownerName.trim().length < 2) next.ownerName = 'Enter the owner’s name'
    if (form.orgName.trim().length < 2) next.orgName = 'Name their business or workspace'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) next.email = 'Enter a valid email'
    if (!/^[6-9]\d{9}$/.test(form.phone.replace(/^(\+91|0)/, '').replace(/\s|-/g, ''))) {
      next.phone = 'Enter a valid 10-digit mobile number'
    }
    if (!form.password) next.password = 'Set a password to share'
    if (!form.planId) next.planId = 'Pick a plan'
    setErrors(next)
    if (Object.keys(next).length > 0) return

    create.mutate({
      ownerName: form.ownerName.trim(),
      orgName: form.orgName.trim(),
      email: form.email.trim().toLowerCase(),
      phone: form.phone.trim(),
      password: form.password,
      planId: form.planId,
      billingCycle: form.billingCycle,
      trialDays: form.trialDays === '' ? undefined : Number(form.trialDays),
      city: form.city.trim(),
      tags: form.tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      internalNotes: form.internalNotes.trim(),
      activateNow: form.activateNow,
    })
  }

  return (
    <Modal open={open} onOpenChange={(v) => (v ? onOpenChange(true) : close())}>
      <ModalContent className="max-h-[92dvh] max-w-2xl overflow-y-auto">
        {credentials ? (
          <>
            <ModalHeader>
              <ModalTitle>Workspace ready</ModalTitle>
              <ModalDescription>
                {form.orgName} is live on {selectedPlan?.name}. Hand these details to the owner.
              </ModalDescription>
            </ModalHeader>
            <CredentialCard identifier={credentials.identifier} password={credentials.password} />
            <ModalFooter>
              <Button onClick={close}>Done</Button>
            </ModalFooter>
          </>
        ) : (
          <>
            <ModalHeader>
              <ModalTitle>Add an owner</ModalTitle>
              <ModalDescription>
                Creates their workspace, their login and their subscription in one step.
              </ModalDescription>
            </ModalHeader>

            <div className="space-y-5">
              <section className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Who they are
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField label="Owner name" required error={errors.ownerName}>
                    <Input
                      value={form.ownerName}
                      onChange={(e) => set('ownerName', e.target.value)}
                      placeholder="Suresh Patnaik"
                      error={!!errors.ownerName}
                    />
                  </FormField>
                  <FormField
                    label="Business / workspace name"
                    required
                    error={errors.orgName}
                    hint="Their tenants will see this name"
                  >
                    <Input
                      value={form.orgName}
                      onChange={(e) => set('orgName', e.target.value)}
                      placeholder="Patnaik Properties"
                      error={!!errors.orgName}
                    />
                  </FormField>
                  <FormField label="Email" required error={errors.email}>
                    <Input
                      type="email"
                      value={form.email}
                      onChange={(e) => set('email', e.target.value)}
                      placeholder="owner@example.com"
                      error={!!errors.email}
                    />
                  </FormField>
                  <FormField label="Phone" required error={errors.phone}>
                    <Input
                      value={form.phone}
                      onChange={(e) => set('phone', e.target.value)}
                      placeholder="9876543210"
                      error={!!errors.phone}
                    />
                  </FormField>
                  <FormField label="City">
                    <Input
                      value={form.city}
                      onChange={(e) => set('city', e.target.value)}
                      placeholder="Bhubaneswar"
                    />
                  </FormField>
                  <FormField label="Tags" hint="Comma separated — pilot, referral, enterprise">
                    <Input
                      value={form.tags}
                      onChange={(e) => set('tags', e.target.value)}
                      placeholder="pilot, referral"
                    />
                  </FormField>
                </div>
              </section>

              <section className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  What they get
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField label="Plan" required error={errors.planId}>
                    <Select value={form.planId} onValueChange={(v) => set('planId', v)}>
                      <SelectTrigger>
                        <SelectValue placeholder="Choose a plan" />
                      </SelectTrigger>
                      <SelectContent>
                        {activePlans.map((plan) => (
                          <SelectItem key={plan.id} value={plan.id}>
                            {plan.name}
                            {plan.isPublic ? '' : ' (private)'}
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
                  <FormField
                    label="Trial days"
                    hint={
                      selectedPlan
                        ? `Plan default is ${selectedPlan.trialDays} days`
                        : 'Leave blank for the plan default'
                    }
                  >
                    <Input
                      type="number"
                      min={0}
                      disabled={form.activateNow}
                      value={form.trialDays}
                      onChange={(e) => set('trialDays', e.target.value)}
                      placeholder={String(selectedPlan?.trialDays ?? 14)}
                    />
                  </FormField>
                  <div className="flex items-end pb-2">
                    <label className="flex cursor-pointer items-center gap-2">
                      <Checkbox
                        checked={form.activateNow}
                        onCheckedChange={(v) => set('activateNow', v === true)}
                      />
                      <span className="text-sm">Skip the trial, start billing now</span>
                    </label>
                  </div>
                </div>

                {selectedPlan && (
                  <div className="rounded-md border border-border bg-muted/40 p-3 text-sm">
                    <span className="font-medium">{selectedPlan.name}</span>
                    <span className="text-muted-foreground">
                      {' '}
                      — {formatCurrency(price ?? 0)}/{form.billingCycle === 'yearly' ? 'year' : 'month'}
                      {selectedPlan.setupFee > 0 &&
                        ` plus ${formatCurrency(selectedPlan.setupFee)} setup`}
                      . {selectedPlan.features.length} features included.
                    </span>
                  </div>
                )}
              </section>

              <section className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Their login
                </h3>
                <FormField
                  label="Password"
                  required
                  error={errors.password}
                  hint="Shown once after saving so you can pass it on"
                >
                  <div className="flex gap-2">
                    <Input
                      value={form.password}
                      onChange={(e) => set('password', e.target.value)}
                      error={!!errors.password}
                      className="font-mono"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => set('password', suggestPassword())}
                      title="Suggest a password"
                    >
                      <RefreshCw className="size-4" />
                    </Button>
                  </div>
                </FormField>

                <div className="space-y-1.5">
                  <Label htmlFor="owner-notes">Internal notes</Label>
                  <Textarea
                    id="owner-notes"
                    rows={2}
                    value={form.internalNotes}
                    onChange={(e) => set('internalNotes', e.target.value)}
                    placeholder="How you found them, what was agreed, anything worth remembering."
                  />
                  <p className="text-xs text-muted-foreground">Never shown to the owner.</p>
                </div>
              </section>
            </div>

            <ModalFooter>
              <Button variant="outline" onClick={close}>
                Cancel
              </Button>
              <Button onClick={submit} loading={create.isPending}>
                Create workspace
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  )
}

function blankForm(plans: Plan[]) {
  return {
    ownerName: '',
    orgName: '',
    email: '',
    phone: '',
    city: '',
    tags: '',
    password: suggestPassword(),
    planId: plans.find((p) => p.isDefault)?.id ?? plans[0]?.id ?? '',
    billingCycle: 'monthly' as 'monthly' | 'yearly',
    trialDays: '' as string,
    activateNow: false,
    internalNotes: '',
  }
}
