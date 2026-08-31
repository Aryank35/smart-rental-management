import { useState } from 'react'
import { GripVertical, Plus, RotateCcw, Trash2 } from 'lucide-react'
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
import {
  useAgreementTargets,
  useCreateAgreement,
  useUpdateAgreement,
} from '@/features/agreements/queries'
import type { Agreement, AgreementClause } from '@/features/agreements/types'
import { formatCurrency } from '@/lib/utils'

interface AgreementFormModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Editing an existing draft, or null to start a new one. */
  agreement: Agreement | null
}

/**
 * Drafting an agreement.
 *
 * Picking the tenant fills in the rent, deposit and dates from their tenancy —
 * those facts already exist, and re-typing them would only create a second
 * version that can drift from the first. The clauses arrive pre-written and
 * fully editable, because most landlords want the standard terms with one or
 * two changes, not a blank page.
 */
export function AgreementFormModal({ open, onOpenChange, agreement }: AgreementFormModalProps) {
  const { data: targets = [] } = useAgreementTargets()
  const editing = !!agreement

  const [tenancyId, setTenancyId] = useState('')
  const [form, setForm] = useState(() => ({
    title: agreement?.title ?? '',
    monthlyRent: agreement?.terms.monthlyRent ?? 0,
    securityDeposit: agreement?.terms.securityDeposit ?? 0,
    startDate: agreement?.terms.startDate?.slice(0, 10) ?? '',
    endDate: agreement?.terms.endDate?.slice(0, 10) ?? '',
    dueDayOfMonth: agreement?.terms.dueDayOfMonth ?? 5,
    noticePeriodDays: agreement?.terms.noticePeriodDays ?? 30,
    lockInMonths: agreement?.terms.lockInMonths ?? 0,
    escalationPercent: agreement?.terms.escalationPercent ?? 0,
    maintenanceIncluded: agreement?.terms.maintenanceIncluded ?? false,
    electricityBorneBy: agreement?.terms.electricityBorneBy ?? ('tenant' as 'tenant' | 'owner'),
    permittedUse: agreement?.terms.permittedUse ?? 'Residential',
    notes: agreement?.notes ?? '',
  }))
  const [clauses, setClauses] = useState<AgreementClause[]>(agreement?.clauses ?? [])
  const [error, setError] = useState('')

  const close = () => onOpenChange(false)
  const create = useCreateAgreement(close)
  const update = useUpdateAgreement(close)
  const saving = create.isPending || update.isPending

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [key]: value }))

  /** Selecting a tenant copies their tenancy across, so nothing is retyped. */
  const pickTenant = (id: string) => {
    setTenancyId(id)
    const target = targets.find((t) => t.tenancyId === id)
    if (!target) return
    setForm((f) => ({
      ...f,
      monthlyRent: target.monthlyRent,
      securityDeposit: target.securityDeposit,
      dueDayOfMonth: target.dueDayOfMonth,
      startDate: target.startDate?.slice(0, 10) ?? '',
      endDate: target.endDate?.slice(0, 10) ?? '',
      title: f.title || `Rental agreement — ${target.propertyName} ${target.unitLabel}`,
    }))
  }

  const setClause = (i: number, patch: Partial<AgreementClause>) =>
    setClauses((cs) => cs.map((c, idx) => (idx === i ? { ...c, ...patch } : c)))

  const move = (from: number, to: number) => {
    if (to < 0 || to >= clauses.length) return
    const next = [...clauses]
    const [item] = next.splice(from, 1)
    next.splice(to, 0, item)
    setClauses(next)
  }

  const submit = () => {
    if (!editing && !tenancyId) return setError('Pick a tenant')
    if (form.monthlyRent <= 0) return setError('Enter the monthly rent')
    if (!form.startDate || !form.endDate) return setError('Set both the start and end dates')
    if (new Date(form.endDate) <= new Date(form.startDate)) {
      return setError('The end date must be after the start date')
    }
    setError('')

    const payload = {
      ...form,
      title: form.title.trim(),
      startDate: form.startDate,
      endDate: form.endDate,
      clauses: clauses.length ? clauses : undefined,
    }

    if (agreement) update.mutate({ id: agreement.id, input: payload })
    else create.mutate({ ...payload, tenancyId })
  }

  const selected = targets.find((t) => t.tenancyId === tenancyId)

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent className="max-h-[92dvh] max-w-2xl overflow-y-auto">
        <ModalHeader>
          <ModalTitle>{editing ? `Edit ${agreement.reference}` : 'New rental agreement'}</ModalTitle>
          <ModalDescription>
            {editing
              ? 'Change the terms, then sign and send it again.'
              : 'Pick a tenant and their rent, deposit and dates are filled in for you.'}
          </ModalDescription>
        </ModalHeader>

        <Tabs defaultValue="terms">
          <TabsList className="w-full justify-start">
            <TabsTrigger value="terms">Terms</TabsTrigger>
            <TabsTrigger value="clauses">
              Clauses
              <span className="ml-1 text-xs text-muted-foreground">({clauses.length})</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="terms" className="space-y-3">
            {!editing && (
              <FormField label="Tenant" required error={error && !tenancyId ? error : undefined}>
                <Select value={tenancyId} onValueChange={pickTenant}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose a tenant" />
                  </SelectTrigger>
                  <SelectContent>
                    {targets.map((t) => (
                      <SelectItem key={t.tenancyId} value={t.tenancyId}>
                        {t.tenantName} — {t.propertyName} {t.unitLabel}
                        {t.hasLiveAgreement ? ' (has one already)' : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
            )}

            {selected?.hasLiveAgreement && (
              <p className="rounded-md border border-warning/40 bg-warning/10 p-3 text-xs">
                This tenant already has a live agreement. Drafting another is fine — end the old one
                when the new one is signed.
              </p>
            )}

            <FormField label="Title">
              <Input
                value={form.title}
                onChange={(e) => set('title', e.target.value)}
                placeholder="Rental agreement"
              />
            </FormField>

            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Monthly rent" required>
                <Input
                  type="number"
                  min={0}
                  value={form.monthlyRent}
                  onChange={(e) => set('monthlyRent', Number(e.target.value) || 0)}
                />
              </FormField>
              <FormField label="Security deposit">
                <Input
                  type="number"
                  min={0}
                  value={form.securityDeposit}
                  onChange={(e) => set('securityDeposit', Number(e.target.value) || 0)}
                />
              </FormField>
              <FormField label="Starts on" required>
                <Input
                  type="date"
                  value={form.startDate}
                  onChange={(e) => set('startDate', e.target.value)}
                />
              </FormField>
              <FormField label="Ends on" required>
                <Input
                  type="date"
                  value={form.endDate}
                  onChange={(e) => set('endDate', e.target.value)}
                />
              </FormField>
              <FormField label="Rent due on day">
                <Input
                  type="number"
                  min={1}
                  max={28}
                  value={form.dueDayOfMonth}
                  onChange={(e) => set('dueDayOfMonth', Number(e.target.value) || 1)}
                />
              </FormField>
              <FormField label="Notice period (days)">
                <Input
                  type="number"
                  min={0}
                  value={form.noticePeriodDays}
                  onChange={(e) => set('noticePeriodDays', Number(e.target.value) || 0)}
                />
              </FormField>
              <FormField label="Lock-in (months)" hint="0 for none">
                <Input
                  type="number"
                  min={0}
                  value={form.lockInMonths}
                  onChange={(e) => set('lockInMonths', Number(e.target.value) || 0)}
                />
              </FormField>
              <FormField label="Yearly increase %" hint="Applied on renewal">
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={form.escalationPercent}
                  onChange={(e) => set('escalationPercent', Number(e.target.value) || 0)}
                />
              </FormField>
              <FormField label="Electricity paid by">
                <Select
                  value={form.electricityBorneBy}
                  onValueChange={(v) => set('electricityBorneBy', v as 'tenant' | 'owner')}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="tenant">The tenant</SelectItem>
                    <SelectItem value="owner">The landlord</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
              <FormField label="Permitted use">
                <Input
                  value={form.permittedUse}
                  onChange={(e) => set('permittedUse', e.target.value)}
                />
              </FormField>
            </div>

            <label className="flex cursor-pointer items-center gap-2">
              <Checkbox
                checked={form.maintenanceIncluded}
                onCheckedChange={(v) => set('maintenanceIncluded', v === true)}
              />
              <span className="text-sm">Maintenance is included in the rent</span>
            </label>

            {form.monthlyRent > 0 && (
              <p className="rounded-md border border-border bg-muted/40 p-3 text-sm">
                {formatCurrency(form.monthlyRent)} a month, due on day {form.dueDayOfMonth}
                {form.securityDeposit > 0 &&
                  `, with a ${formatCurrency(form.securityDeposit)} deposit`}
                . {form.noticePeriodDays} days notice either way.
              </p>
            )}

            {error && <p className="text-sm text-destructive">{error}</p>}

            <div className="space-y-1.5">
              <Label htmlFor="agreement-notes">Internal notes</Label>
              <Textarea
                id="agreement-notes"
                rows={2}
                value={form.notes}
                onChange={(e) => set('notes', e.target.value)}
                placeholder="Not shown on the agreement."
              />
            </div>
          </TabsContent>

          <TabsContent value="clauses" className="space-y-3">
            <p className="text-xs text-muted-foreground">
              {clauses.length === 0
                ? 'The standard clauses will be added when you save. Add your own here to replace them entirely.'
                : 'Edit, reorder or remove any of these. They appear on the agreement in this order.'}
            </p>

            {clauses.map((clause, i) => (
              <div key={i} className="space-y-2 rounded-md border border-border p-3">
                <div className="flex items-center gap-2">
                  <div className="flex flex-col">
                    <button
                      type="button"
                      className="text-muted-foreground hover:text-foreground disabled:opacity-30"
                      disabled={i === 0}
                      onClick={() => move(i, i - 1)}
                      aria-label="Move up"
                    >
                      <GripVertical className="size-3.5 rotate-90" />
                    </button>
                  </div>
                  <Input
                    value={clause.heading}
                    onChange={(e) => setClause(i, { heading: e.target.value })}
                    placeholder="Clause heading"
                  />
                  <Button
                    size="icon"
                    variant="ghost"
                    className="shrink-0 text-muted-foreground hover:text-destructive"
                    onClick={() => setClauses(clauses.filter((_, idx) => idx !== i))}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
                <Textarea
                  rows={3}
                  value={clause.body}
                  onChange={(e) => setClause(i, { body: e.target.value })}
                  placeholder="What this clause says, in plain words."
                />
              </div>
            ))}

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setClauses([...clauses, { heading: '', body: '' }])}
              >
                <Plus /> Add a clause
              </Button>
              {clauses.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setClauses([])}
                  title="Go back to the standard clauses"
                >
                  <RotateCcw /> Use the standard clauses
                </Button>
              )}
            </div>
          </TabsContent>
        </Tabs>

        <ModalFooter>
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button onClick={submit} loading={saving}>
            {editing ? 'Save changes' : 'Create draft'}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  )
}
