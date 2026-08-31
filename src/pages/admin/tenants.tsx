import { useEffect, useMemo, useRef, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import {
  AlertTriangle,
  FileCheck2,
  FileWarning,
  Gauge,
  IndianRupee,
  Pencil,
  RotateCcw,
  Search,
  UserPlus,
  Users,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer'
import { EmptyState } from '@/components/ui/empty-state'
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
import { PageContainer } from '@/components/layout/page-container'
import { ExportMenu } from '@/components/ui/export-menu'
import { exportFilename } from '@/lib/export'
import { TENANT_COLUMNS } from '@/features/admin/export-columns'
import { PasswordInput } from '@/components/ui/password-input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableWrapper,
} from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import {
  createTenant,
  offboardTenant,
  restoreTenant,
  updateTenant,
  type TenantUpdatePayload,
} from '@/features/admin/api'
import { adminKeys, useTenant, useTenants, useVacantUnits } from '@/features/admin/queries'
import type { TenantDetail } from '@/features/admin/types'
import {
  tenantSchema,
  tenantUpdateSchema,
  type TenantInput,
  type TenantUpdateInput,
} from '@/features/admin/schemas'
import { billTypeLabels, furnishingLabels } from '@/features/admin/utils'
import { paymentStatusBadge } from '@/features/tenant/utils'
import { toast } from '@/hooks/use-toast'
import { compareNatural, formatCurrency, formatDate } from '@/lib/utils'
import { ErrorState, StatCard } from './components/admin-ui'

export function AdminTenantsPage() {
  const tenants = useTenants()
  const [createOpen, setCreateOpen] = useState(false)
  const [detailId, setDetailId] = useState<string | null>(null)
  const [query, setQuery] = useState('')

  const stats = useMemo(() => {
    const rows = tenants.data ?? []
    return {
      total: rows.length,
      active: rows.filter((t) => t.status === 'active').length,
      withDues: rows.filter((t) => t.outstanding > 0).length,
      outstanding: rows.reduce((s, t) => s + t.outstanding, 0),
    }
  }, [tenants.data])

  const filtered = useMemo(() => {
    const rows = tenants.data ?? []
    const q = query.trim().toLowerCase()
    if (!q) return rows
    return rows.filter((t) =>
      [t.name, t.referenceName, t.email, t.phone, t.propertyName, t.roomNumber]
        .join(' ')
        .toLowerCase()
        .includes(q)
    )
  }, [tenants.data, query])

  return (
    <PageContainer
      title="Tenants"
      description="Onboard tenants and assign them to units."
      actions={
        <div className="flex gap-2">
          <ExportMenu
            rows={tenants.data ?? []}
            columns={TENANT_COLUMNS}
            meta={{
              filename: exportFilename('tenants'),
              title: 'Tenants',
            }}
          />
          <Button onClick={() => setCreateOpen(true)}>
            <UserPlus className="size-4" />
            Add tenant
          </Button>
        </div>
      }
    >
      {tenants.isError ? (
        <ErrorState onRetry={tenants.refetch} />
      ) : tenants.isLoading || !tenants.data ? (
        <TenantsSkeleton />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Tenants" value={stats.total} icon={Users} />
            <StatCard
              label="Active"
              value={stats.active}
              icon={Users}
              iconClassName="bg-success/10 text-success"
            />
            <StatCard
              label="With dues"
              value={stats.withDues}
              icon={AlertTriangle}
              iconClassName="bg-warning/10 text-warning"
              emphasize={stats.withDues > 0}
            />
            <StatCard
              label="Total outstanding"
              value={formatCurrency(stats.outstanding)}
              icon={IndianRupee}
              iconClassName="bg-destructive/10 text-destructive"
              emphasize={stats.outstanding > 0}
            />
          </div>

          {tenants.data.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No tenants yet"
              description="Add a tenant and assign them to a vacant unit to get started."
              action={<Button onClick={() => setCreateOpen(true)}>Add tenant</Button>}
            />
          ) : (
            <div className="space-y-4">
              <div className="max-w-sm">
                <Input
                  placeholder="Search tenants by name, email, unit…"
                  leadingIcon={<Search />}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
              {filtered.length === 0 ? (
                <EmptyState icon={Search} title="No matching tenants" description="Try a different search." className="py-12" />
              ) : (
              <Card>
              <CardContent className="p-0 sm:p-2">
                <TableWrapper>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Tenant</TableHead>
                        <TableHead className="hidden md:table-cell">Unit</TableHead>
                        <TableHead className="text-right">Rent</TableHead>
                        <TableHead className="text-right">Dues</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filtered.map((t) => (
                        <TableRow key={t.id}>
                          <TableCell>
                            <p className="flex flex-wrap items-center gap-1.5 font-medium">
                              {t.name}
                              {t.referenceName && (
                                <Badge variant="secondary" className="font-normal">
                                  {t.referenceName}
                                </Badge>
                              )}
                            </p>
                            <p className="text-xs text-muted-foreground">{t.email || t.phone}</p>
                          </TableCell>
                          <TableCell className="hidden text-sm md:table-cell">
                            {t.propertyName} · {t.roomNumber}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatCurrency(t.monthlyRent)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {t.outstanding > 0 ? (
                              <span className="font-medium text-destructive">
                                {formatCurrency(t.outstanding)}
                              </span>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge variant={t.status === 'active' ? 'success' : 'secondary'}>
                              {t.status === 'active' ? 'Active' : 'Inactive'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <Button variant="outline" size="sm" onClick={() => setDetailId(t.id)}>
                              View
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableWrapper>
              </CardContent>
              </Card>
              )}
            </div>
          )}
        </div>
      )}

      <CreateTenantModal open={createOpen} onOpenChange={setCreateOpen} />
      <TenantDetailDrawer id={detailId} onClose={() => setDetailId(null)} />
    </PageContainer>
  )
}

function CreateTenantModal({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const vacantUnits = useVacantUnits()
  const aadhaarRef = useRef<HTMLInputElement>(null)
  const [aadhaar, setAadhaar] = useState<{
    fileName: string
    mimeType: string
    dataUrl: string
    sizeBytes: number
  } | null>(null)
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<TenantInput>({
    resolver: zodResolver(tenantSchema),
    defaultValues: { agreementMonths: 11 },
  })

  const onAadhaarFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return setAadhaar(null)
    if (file.size > 3 * 1024 * 1024) {
      toast.error('File is too large. Please keep it under 3 MB.')
      e.target.value = ''
      return
    }
    const reader = new FileReader()
    reader.onload = () =>
      setAadhaar({
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        dataUrl: reader.result as string,
        sizeBytes: file.size,
      })
    reader.readAsDataURL(file)
  }

  const mutation = useMutation({
    mutationFn: (d: TenantInput) => createTenant({ ...d, aadhaar: aadhaar ?? undefined }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminKeys.tenants() })
      queryClient.invalidateQueries({ queryKey: adminKeys.vacantUnits() })
      queryClient.invalidateQueries({ queryKey: adminKeys.dashboard() })
      queryClient.invalidateQueries({ queryKey: adminKeys.properties() })
      toast.success('Tenant onboarded. Share their login credentials with them.')
      setAadhaar(null)
      if (aadhaarRef.current) aadhaarRef.current.value = ''
      reset()
      onOpenChange(false)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const units = vacantUnits.data ?? []

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent className="max-h-[90vh] overflow-y-auto">
        <ModalHeader>
          <ModalTitle>Add tenant</ModalTitle>
          <ModalDescription>
            Create a login and assign the tenant to a vacant unit.
          </ModalDescription>
        </ModalHeader>
        <form className="space-y-4" onSubmit={handleSubmit((d) => mutation.mutate(d))} noValidate>
          <FormField label="Full name" htmlFor="name" required error={errors.name?.message}>
            <Input id="name" placeholder="Aarav Sharma" error={!!errors.name} {...register('name')} />
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Email"
              htmlFor="email"
              error={errors.email?.message}
              hint="Optional — you can add it later"
            >
              <Input id="email" type="email" placeholder="tenant@email.com" error={!!errors.email} {...register('email')} />
            </FormField>
            <FormField label="Phone" htmlFor="phone" required error={errors.phone?.message}>
              <Input id="phone" placeholder="9876543210" error={!!errors.phone} {...register('phone')} />
            </FormField>
          </div>

          <FormField
            label="Temporary password"
            htmlFor="password"
            required
            error={errors.password?.message}
            hint="Share this with the tenant — they can change it later in Settings."
          >
            <PasswordInput id="password" placeholder="••••••••" error={!!errors.password} {...register('password')} />
          </FormField>

          <FormField label="Assign unit" required error={errors.unitId?.message}>
            <Select value={watch('unitId') ?? ''} onValueChange={(v) => setValue('unitId', v, { shouldValidate: true })}>
              <SelectTrigger>
                <SelectValue placeholder={units.length ? 'Select a vacant unit' : 'No vacant units available'} />
              </SelectTrigger>
              <SelectContent>
                {units.map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {u.propertyName} · {u.label} — {formatCurrency(u.rentAmount)}/mo
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Monthly rent (₹)"
              htmlFor="monthlyRent"
              error={errors.monthlyRent?.message}
              hint="Leave blank to use the unit's rent"
            >
              <Input id="monthlyRent" type="number" placeholder="Unit default" {...register('monthlyRent')} />
            </FormField>
            <FormField label="Agreement (months)" htmlFor="agreementMonths" error={errors.agreementMonths?.message}>
              <Input id="agreementMonths" type="number" {...register('agreementMonths')} />
            </FormField>
          </div>

          <FormField
            label="Reference name"
            htmlFor="referenceName"
            error={errors.referenceName?.message}
            hint="Optional — what you call them. Only you ever see it."
          >
            <Input id="referenceName" placeholder="Sharma ji" {...register('referenceName')} />
          </FormField>

          <FormField label="Occupation" htmlFor="occupation" error={errors.occupation?.message}>
            <Input id="occupation" placeholder="Software Engineer" {...register('occupation')} />
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Electricity sub-meter"
              htmlFor="subMeterLabel"
              error={errors.subMeterLabel?.message}
              hint="Optional — can be fitted later in Utilities"
            >
              <Input id="subMeterLabel" placeholder="SM-102" {...register('subMeterLabel')} />
            </FormField>
            <FormField
              label="Initial meter reading"
              htmlFor="initialReading"
              error={errors.initialReading?.message}
              hint="The baseline — never billed as consumption"
            >
              <Input id="initialReading" type="number" placeholder="1250" {...register('initialReading')} />
            </FormField>
          </div>

          <FormField
            label="Aadhaar / ID proof"
            hint="Optional — the tenant can upload it later from their portal"
          >
            <input
              ref={aadhaarRef}
              type="file"
              accept="image/*,application/pdf"
              onChange={onAadhaarFile}
              className="block w-full text-sm text-muted-foreground file:mr-4 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-2 file:text-sm file:font-medium hover:file:opacity-90"
            />
            {aadhaar && (
              <p className="mt-1 text-xs text-muted-foreground">{aadhaar.fileName} attached</p>
            )}
          </FormField>

          <ModalFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending} disabled={units.length === 0}>
              Add tenant
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  )
}

function TenantDetailDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const queryClient = useQueryClient()
  const tenant = useTenant(id)
  const [offboarding, setOffboarding] = useState(false)
  const [reason, setReason] = useState('')
  const [deduction, setDeduction] = useState('')
  const [deductionNote, setDeductionNote] = useState('')
  const [editOpen, setEditOpen] = useState(false)

  const resetOffboardForm = () => {
    setOffboarding(false)
    setReason('')
    setDeduction('')
    setDeductionNote('')
  }

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: adminKeys.tenants() })
    queryClient.invalidateQueries({ queryKey: adminKeys.vacantUnits() })
    queryClient.invalidateQueries({ queryKey: adminKeys.dashboard() })
    queryClient.invalidateQueries({ queryKey: adminKeys.properties() })
    if (id) queryClient.invalidateQueries({ queryKey: adminKeys.tenant(id) })
  }

  const offboard = useMutation({
    mutationFn: () =>
      offboardTenant(id as string, {
        reason: reason.trim(),
        depositDeduction: Number(deduction) || 0,
        depositDeductionNote: deductionNote.trim(),
      }),
    onSuccess: (r) => {
      invalidateAll()
      toast.success(`Tenant offboarded. ${formatCurrency(r.depositRefunded)} deposit to refund.`)
      resetOffboardForm()
      onClose()
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const restore = useMutation({
    mutationFn: () => restoreTenant(id as string),
    onSuccess: () => {
      invalidateAll()
      toast.success('Tenant restored.')
      onClose()
    },
    onError: (err: Error) => toast.error(err.message),
  })

  return (
    <>
    <Drawer
      open={!!id}
      onOpenChange={(o) => {
        if (!o) {
          resetOffboardForm()
          setEditOpen(false)
          onClose()
        }
      }}
    >
      <DrawerContent side="right" className="w-full max-w-md overflow-y-auto sm:max-w-lg">
        {!tenant.data ? (
          <div className="space-y-3">
            <Skeleton className="h-8 w-40" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-40 w-full" />
          </div>
        ) : (
          <>
            <DrawerHeader>
              <DrawerTitle>{tenant.data.name}</DrawerTitle>
              <DrawerDescription>
                {tenant.data.propertyName} · Unit {tenant.data.roomNumber}
              </DrawerDescription>
            </DrawerHeader>

            <div className="flex justify-end">
              <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
                <Pencil className="size-4" />
                Edit details
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <Info label="Email" value={tenant.data.email || '—'} />
              <Info label="Phone" value={tenant.data.phone} />
              <Info label="Monthly rent" value={formatCurrency(tenant.data.monthlyRent)} />
              <Info label="Deposit" value={formatCurrency(tenant.data.securityDeposit)} />
              <Info label="Moved in" value={formatDate(tenant.data.movedInAt)} />
              <Info label="Agreement ends" value={formatDate(tenant.data.agreementEndsAt)} />
              <Info label="Occupation" value={tenant.data.occupation || '—'} />
              <Info label="You call them" value={tenant.data.referenceName || '—'} />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-md border border-border p-2.5 text-sm">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Gauge className="size-3.5" /> Electricity sub-meter
                </p>
                {tenant.data.meter ? (
                  <>
                    <p className="mt-0.5 font-medium">{tenant.data.meter.label}</p>
                    <p className="text-xs text-muted-foreground">
                      Next bill starts from {tenant.data.meter.nextPreviousReading}
                    </p>
                  </>
                ) : (
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    Not fitted — add one in Utilities → Setup.
                  </p>
                )}
              </div>

              <div className="rounded-md border border-border p-2.5 text-sm">
                <p className="text-xs text-muted-foreground">Aadhaar / ID proof</p>
                {tenant.data.identityDocuments.length > 0 ? (
                  <p className="mt-0.5 flex items-center gap-1.5 font-medium text-success">
                    <FileCheck2 className="size-4" /> Uploaded
                  </p>
                ) : (
                  <p className="mt-0.5 flex items-center gap-1.5 font-medium text-warning">
                    <FileWarning className="size-4" /> Not uploaded
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  {tenant.data.identityDocuments[0]?.fileName ??
                    'Optional — the tenant can upload it from their portal.'}
                </p>
              </div>
            </div>

            {tenant.data.utilityBills.length > 0 && (
              <div>
                <h4 className="mb-2 text-sm font-semibold">Utility bills</h4>
                <div className="space-y-2">
                  {tenant.data.utilityBills.slice(0, 6).map((u) => (
                    <div
                      key={u.id}
                      className="flex items-center justify-between rounded-md border border-border p-2.5 text-sm"
                    >
                      <div>
                        <p className="font-medium">{u.periodLabel}</p>
                        <p className="font-mono text-[11px] text-muted-foreground">{u.billNo}</p>
                      </div>
                      <span className="tabular-nums">{formatCurrency(u.total)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {(tenant.data.amenities.length > 0 || tenant.data.furnished) && (
              <div>
                <h4 className="mb-2 text-sm font-semibold">Unit facilities</h4>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="secondary">{furnishingLabels[tenant.data.furnished]}</Badge>
                  {tenant.data.amenities.map((a) => (
                    <Badge key={a} variant="outline">
                      {a}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            <div>
              <h4 className="mb-2 text-sm font-semibold">Bills</h4>
              {tenant.data.bills.length === 0 ? (
                <p className="text-sm text-muted-foreground">No bills yet.</p>
              ) : (
                <div className="space-y-2">
                  {tenant.data.bills.slice(0, 8).map((b) => {
                    const status = paymentStatusBadge(b.status)
                    return (
                      <div
                        key={b.id}
                        className="flex items-center justify-between rounded-md border border-border p-2.5 text-sm"
                      >
                        <div>
                          <p className="font-medium">
                            {billTypeLabels[b.type]} · {b.period}
                          </p>
                          <p className="text-xs text-muted-foreground">Due {formatDate(b.dueDate)}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="tabular-nums">{formatCurrency(b.amount)}</span>
                          <Badge variant={status.variant}>{status.label}</Badge>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            {tenant.data.complaints.length > 0 && (
              <div>
                <h4 className="mb-2 text-sm font-semibold">Complaints</h4>
                <div className="space-y-2">
                  {tenant.data.complaints.map((c) => (
                    <div key={c.id} className="rounded-md border border-border p-2.5 text-sm">
                      <p className="font-medium">{c.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {c.referenceNo} · {c.status}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tenant.data.status === 'inactive' ? (
              <div className="mt-2 space-y-3 rounded-lg border border-border bg-muted/30 p-3">
                <div>
                  <p className="text-sm font-medium">This tenant is offboarded</p>
                  {tenant.data.offboardReason && (
                    <p className="mt-1 text-sm text-muted-foreground">
                      Reason: {tenant.data.offboardReason}
                      {tenant.data.offboardedAt && ` · ${formatDate(tenant.data.offboardedAt)}`}
                    </p>
                  )}
                </div>
                {tenant.data.deposit.settled && (
                  <div className="rounded-md border border-border bg-card p-2.5 text-sm">
                    <p className="mb-1 font-medium">Deposit settlement</p>
                    <SettleRow label="Deposit" value={formatCurrency(tenant.data.deposit.amount)} />
                    <SettleRow
                      label="Deducted"
                      value={formatCurrency(tenant.data.deposit.deducted)}
                      emphasize={tenant.data.deposit.deducted > 0}
                    />
                    <SettleRow label="Refunded" value={formatCurrency(tenant.data.deposit.refunded ?? 0)} />
                    {tenant.data.deposit.deducted > 0 && tenant.data.deposit.deductionNote && (
                      <p className="mt-1 border-t border-border pt-1 text-xs text-muted-foreground">
                        {tenant.data.deposit.deductionNote}
                      </p>
                    )}
                  </div>
                )}
                <Button
                  variant="outline"
                  className="w-full"
                  loading={restore.isPending}
                  onClick={() => restore.mutate()}
                >
                  <RotateCcw className="size-4" />
                  Restore tenant
                </Button>
              </div>
            ) : offboarding ? (
              <div className="mt-2 space-y-3 rounded-lg border border-destructive/30 bg-destructive/[0.03] p-3">
                <div className="space-y-1.5">
                  <label htmlFor="offboard-reason" className="text-sm font-medium">
                    Reason for offboarding <span className="text-destructive">*</span>
                  </label>
                  <Textarea
                    id="offboard-reason"
                    placeholder="e.g. Lease ended, tenant relocated…"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="offboard-deduction" className="text-sm font-medium">
                    Deposit deduction (₹) — for any damages/mishaps
                  </label>
                  <Input
                    id="offboard-deduction"
                    type="number"
                    min={0}
                    max={tenant.data.securityDeposit}
                    placeholder="0"
                    value={deduction}
                    onChange={(e) => setDeduction(e.target.value)}
                  />
                  {Number(deduction) > 0 && (
                    <Input
                      placeholder="Reason for the deduction"
                      value={deductionNote}
                      onChange={(e) => setDeductionNote(e.target.value)}
                    />
                  )}
                </div>

                <div className="rounded-md bg-card p-2.5 text-sm">
                  <SettleRow label="Deposit held" value={formatCurrency(tenant.data.securityDeposit)} />
                  <SettleRow
                    label="Deducting"
                    value={formatCurrency(Math.min(Number(deduction) || 0, tenant.data.securityDeposit))}
                    emphasize={Number(deduction) > 0}
                  />
                  <SettleRow
                    label="Refund to tenant"
                    value={formatCurrency(
                      tenant.data.securityDeposit - Math.min(Number(deduction) || 0, tenant.data.securityDeposit)
                    )}
                  />
                </div>

                <p className="text-xs text-muted-foreground">
                  Offboarding frees their unit and disables their login. You can restore them later.
                </p>
                <div className="flex gap-2">
                  <Button variant="outline" className="flex-1" onClick={resetOffboardForm} disabled={offboard.isPending}>
                    Cancel
                  </Button>
                  <Button
                    variant="destructive"
                    className="flex-1"
                    loading={offboard.isPending}
                    disabled={reason.trim().length < 3 || (Number(deduction) > 0 && !deductionNote.trim())}
                    onClick={() => offboard.mutate()}
                  >
                    Confirm offboard
                  </Button>
                </div>
              </div>
            ) : (
              <Button variant="destructive" className="mt-2" onClick={() => setOffboarding(true)}>
                Offboard tenant
              </Button>
            )}
          </>
        )}
      </DrawerContent>
    </Drawer>

    {tenant.data && (
      <EditTenantModal
        tenant={tenant.data}
        open={editOpen}
        onOpenChange={setEditOpen}
        onSaved={invalidateAll}
      />
    )}
    </>
  )
}

/** Full post-onboarding edit: contact details, unit, money, dates and password. */
function EditTenantModal({
  tenant,
  open,
  onOpenChange,
  onSaved,
}: {
  tenant: TenantDetail
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}) {
  const vacantUnits = useVacantUnits()
  const vacated = tenant.occupancy === 'vacated'

  const defaults = useMemo(
    () => ({
      name: tenant.name,
      email: tenant.email,
      phone: tenant.phone,
      occupation: tenant.occupation ?? '',
      referenceName: tenant.referenceName ?? '',
      unitId: tenant.unitId ?? '',
      monthlyRent: tenant.monthlyRent,
      securityDeposit: tenant.securityDeposit,
      movedInAt: tenant.movedInAt.slice(0, 10),
      agreementEndsAt: tenant.agreementEndsAt.slice(0, 10),
      password: '',
    }),
    [tenant]
  )

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<TenantUpdateInput>({
    resolver: zodResolver(tenantUpdateSchema),
    defaultValues: defaults,
  })

  // Re-seed whenever the drawer switches tenant or the modal reopens.
  useEffect(() => {
    if (open) reset(defaults)
  }, [open, defaults, reset])

  const mutation = useMutation({
    mutationFn: (d: TenantUpdateInput) => {
      const payload: TenantUpdatePayload = {
        name: d.name,
        email: d.email ?? '',
        phone: d.phone,
        occupation: d.occupation ?? '',
        referenceName: d.referenceName ?? '',
        monthlyRent: d.monthlyRent,
        securityDeposit: d.securityDeposit,
        movedInAt: d.movedInAt,
        agreementEndsAt: d.agreementEndsAt,
      }
      if (d.unitId && !vacated) payload.unitId = d.unitId
      if (d.password) payload.password = d.password
      return updateTenant(tenant.id, payload)
    },
    onSuccess: () => {
      onSaved()
      toast.success('Tenant updated.')
      onOpenChange(false)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  // The tenant keeps their own unit at the top; the free ones follow in unit-number order.
  const unitChoices = [
    ...(tenant.unitId
      ? [
          {
            id: tenant.unitId,
            label: `${tenant.propertyName} · ${tenant.roomNumber} (current)`,
          },
        ]
      : []),
    ...(vacantUnits.data ?? [])
      .filter((u) => u.id !== tenant.unitId)
      .slice()
      .sort((a, b) => compareNatural(a.propertyName, b.propertyName) || compareNatural(a.label, b.label))
      .map((u) => ({
        id: u.id,
        label: `${u.propertyName} · ${u.label} — ${formatCurrency(u.rentAmount)}/mo`,
      })),
  ]

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent className="max-h-[90vh] overflow-y-auto">
        <ModalHeader>
          <ModalTitle>Edit tenant</ModalTitle>
          <ModalDescription>Update {tenant.name}&rsquo;s details, unit or login.</ModalDescription>
        </ModalHeader>
        <form className="space-y-4" onSubmit={handleSubmit((d) => mutation.mutate(d))} noValidate>
          <FormField label="Full name" htmlFor="edit-name" required error={errors.name?.message}>
            <Input id="edit-name" error={!!errors.name} {...register('name')} />
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Email"
              htmlFor="edit-email"
              error={errors.email?.message}
              hint="Optional — leave blank to remove it"
            >
              <Input
                id="edit-email"
                type="email"
                placeholder="tenant@email.com"
                error={!!errors.email}
                {...register('email')}
              />
            </FormField>
            <FormField label="Phone" htmlFor="edit-phone" required error={errors.phone?.message}>
              <Input id="edit-phone" error={!!errors.phone} {...register('phone')} />
            </FormField>
          </div>

          <FormField
            label="Unit"
            error={errors.unitId?.message}
            hint={
              vacated
                ? 'Restore this tenant before moving them into a unit'
                : 'Moving them frees the old unit and occupies the new one'
            }
          >
            <Select
              value={watch('unitId') ?? ''}
              onValueChange={(v) => setValue('unitId', v, { shouldValidate: true })}
              disabled={vacated}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select a unit" />
              </SelectTrigger>
              <SelectContent>
                {unitChoices.map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {u.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Monthly rent (₹)"
              htmlFor="edit-rent"
              required
              error={errors.monthlyRent?.message}
            >
              <Input id="edit-rent" type="number" error={!!errors.monthlyRent} {...register('monthlyRent')} />
            </FormField>
            <FormField
              label="Security deposit (₹)"
              htmlFor="edit-deposit"
              error={errors.securityDeposit?.message}
            >
              <Input id="edit-deposit" type="number" {...register('securityDeposit')} />
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Moved in" htmlFor="edit-movedin" required error={errors.movedInAt?.message}>
              <Input id="edit-movedin" type="date" error={!!errors.movedInAt} {...register('movedInAt')} />
            </FormField>
            <FormField
              label="Agreement ends"
              htmlFor="edit-agreement"
              required
              error={errors.agreementEndsAt?.message}
            >
              <Input
                id="edit-agreement"
                type="date"
                error={!!errors.agreementEndsAt}
                {...register('agreementEndsAt')}
              />
            </FormField>
          </div>

          <FormField
            label="Reference name"
            htmlFor="edit-referenceName"
            error={errors.referenceName?.message}
            hint="Optional — what you call them. Only you ever see it."
          >
            <Input id="edit-referenceName" placeholder="Sharma ji" {...register('referenceName')} />
          </FormField>

          <FormField label="Occupation" htmlFor="edit-occupation" error={errors.occupation?.message}>
            <Input id="edit-occupation" placeholder="Software Engineer" {...register('occupation')} />
          </FormField>

          <FormField
            label="New password"
            htmlFor="edit-password"
            error={errors.password?.message}
            hint="Leave blank to keep their current password"
          >
            <PasswordInput
              id="edit-password"
              placeholder="••••••••"
              error={!!errors.password}
              {...register('password')}
            />
          </FormField>

          <ModalFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={mutation.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending}>
              Save changes
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  )
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-muted/40 p-2.5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 truncate font-medium">{value}</p>
    </div>
  )
}

function SettleRow({ label, value, emphasize }: { label: string; value: string; emphasize?: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span className={emphasize ? 'font-medium tabular-nums text-destructive' : 'font-medium tabular-nums'}>
        {value}
      </span>
    </div>
  )
}

function TenantsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-[112px] rounded-lg" />
        ))}
      </div>
      <Skeleton className="h-[320px] rounded-lg" />
    </div>
  )
}
