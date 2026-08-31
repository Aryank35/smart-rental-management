import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import {
  CheckCircle2,
  FileStack,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { ConfirmDeleteModal } from '@/components/ui/confirm-delete'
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
import { BILL_COLUMNS } from '@/features/admin/export-columns'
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
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { createBill, deleteBill, generateRent, markBillPaid, updateBill } from '@/features/admin/api'
import { adminKeys, useBills, useTenantOptions } from '@/features/admin/queries'
import { billSchema, type BillInput } from '@/features/admin/schemas'
import type { BillRow } from '@/features/admin/types'
import type { PaymentMethod } from '@/features/tenant/types'
import { billTypeLabels, groupBy, tenantLabel } from '@/features/admin/utils'
import { paymentStatusBadge } from '@/features/tenant/utils'
import { toast } from '@/hooks/use-toast'
import { formatCurrency, formatDate } from '@/lib/utils'
import { ErrorState, StatCard } from './components/admin-ui'
import { MarkUnpaidModal } from './components/mark-unpaid-modal'

type Filter = 'all' | 'pending' | 'overdue' | 'paid'
const PAYMENT_METHODS: PaymentMethod[] = ['UPI', 'Card', 'Net Banking', 'Cash']

export function AdminBillingPage() {
  const bills = useBills()
  const queryClient = useQueryClient()
  const [createOpen, setCreateOpen] = useState(false)
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [payTarget, setPayTarget] = useState<BillRow | null>(null)
  const [editTarget, setEditTarget] = useState<BillRow | null>(null)
  const [unpaidTarget, setUnpaidTarget] = useState<BillRow | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<BillRow | null>(null)

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: adminKeys.bills() })
    queryClient.invalidateQueries({ queryKey: adminKeys.payments() })
    queryClient.invalidateQueries({ queryKey: adminKeys.dashboard() })
    queryClient.invalidateQueries({ queryKey: adminKeys.tenants() })
  }

  const generate = useMutation({
    mutationFn: generateRent,
    onSuccess: (r) => {
      invalidate()
      toast.success(
        r.generated > 0
          ? `Generated ${r.generated} rent bill(s) for ${r.period}.`
          : `All tenants already have a ${r.period} rent bill.`
      )
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const remove = useMutation({
    mutationFn: (id: string) => deleteBill(id),
    onSuccess: () => {
      invalidate()
      toast.success('Bill deleted.')
      setDeleteTarget(null)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const stats = useMemo(() => {
    const rows = bills.data ?? []
    return {
      total: rows.length,
      billed: rows.reduce((s, b) => s + b.amount, 0),
      collected: rows.filter((b) => b.status === 'paid').reduce((s, b) => s + b.amount, 0),
      outstanding: rows.filter((b) => b.status !== 'paid').reduce((s, b) => s + b.amount, 0),
    }
  }, [bills.data])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (bills.data ?? [])
      .filter((b) => (filter === 'all' ? true : b.status === filter))
      .filter((b) =>
        !q ? true : [b.tenantName, billTypeLabels[b.type], b.period, b.receiptNo].join(' ').toLowerCase().includes(q)
      )
  }, [bills.data, filter, query])

  return (
    <PageContainer
      title="Billing"
      description="Generate and track rent, utility, and penalty bills."
      actions={
        <div className="flex gap-2">
          <ExportMenu
            rows={bills.data ?? []}
            columns={BILL_COLUMNS}
            meta={{
              filename: exportFilename('bills'),
              title: 'Bills',
            }}
          />
          <Button variant="outline" onClick={() => generate.mutate()} loading={generate.isPending}>
            <RefreshCw className="size-4" />
            Generate rent
          </Button>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="size-4" />
            Create bill
          </Button>
        </div>
      }
    >
      {bills.isError ? (
        <ErrorState onRetry={bills.refetch} />
      ) : bills.isLoading || !bills.data ? (
        <BillingSkeleton />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Total bills" value={stats.total} icon={FileStack} />
            <StatCard label="Total billed" value={formatCurrency(stats.billed)} icon={FileStack} />
            <StatCard
              label="Collected"
              value={formatCurrency(stats.collected)}
              icon={CheckCircle2}
              iconClassName="bg-success/10 text-success"
            />
            <StatCard
              label="Outstanding"
              value={formatCurrency(stats.outstanding)}
              icon={FileStack}
              iconClassName="bg-warning/10 text-warning"
              emphasize={stats.outstanding > 0}
            />
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Tabs value={filter} onValueChange={(v) => setFilter(v as Filter)}>
              <TabsList>
                <TabsTrigger value="all">All</TabsTrigger>
                <TabsTrigger value="pending">Pending</TabsTrigger>
                <TabsTrigger value="overdue">Overdue</TabsTrigger>
                <TabsTrigger value="paid">Paid</TabsTrigger>
              </TabsList>
            </Tabs>
            <div className="w-full sm:max-w-xs">
              <Input
                placeholder="Search by tenant, type, receipt…"
                leadingIcon={<Search />}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={FileStack}
              title={query ? 'No matching bills' : 'No bills here'}
              description={query ? 'Try a different search or filter.' : 'Generate rent for active tenants or create a one-off bill.'}
              className="py-12"
            />
          ) : (
            <Card>
              <CardContent className="p-0 sm:p-2">
                <TableWrapper>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Type</TableHead>
                        <TableHead className="hidden sm:table-cell">Period</TableHead>
                        <TableHead className="hidden md:table-cell">Due</TableHead>
                        <TableHead className="text-right">Amount</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {groupBy(filtered, (b) => b.tenantName).map(([name, tenantBills]) => {
                        const due = tenantBills
                          .filter((b) => b.status !== 'paid')
                          .reduce((s, b) => s + b.amount, 0)
                        return (
                          <BillGroup key={name} name={name} due={due} count={tenantBills.length}>
                            {tenantBills.map((b) => {
                              const status = paymentStatusBadge(b.status)
                              return (
                                <TableRow key={b.id}>
                                  <TableCell>
                                    <Badge variant="secondary">{billTypeLabels[b.type]}</Badge>
                                  </TableCell>
                                  <TableCell className="hidden sm:table-cell">{b.period}</TableCell>
                                  <TableCell className="hidden text-sm text-muted-foreground md:table-cell">
                                    {formatDate(b.dueDate)}
                                  </TableCell>
                                  <TableCell className="text-right tabular-nums">{formatCurrency(b.amount)}</TableCell>
                                  <TableCell>
                                    <Badge variant={status.variant}>{status.label}</Badge>
                                    {b.lastAudit?.action === 'marked-unpaid' && (
                                      <p
                                        className="mt-1 max-w-[200px] text-[11px] text-muted-foreground"
                                        title={`${b.lastAudit.details} — ${b.lastAudit.byName}`}
                                      >
                                        Payment reversed: {b.lastAudit.reason}
                                      </p>
                                    )}
                                  </TableCell>
                                  <TableCell className="text-right">
                                    <div className="flex justify-end gap-1">
                                      {b.status === 'paid' ? (
                                        <Button
                                          variant="outline"
                                          size="sm"
                                          onClick={() => setUnpaidTarget(b)}
                                        >
                                          <RotateCcw className="size-3.5" />
                                          Mark unpaid
                                        </Button>
                                      ) : (
                                        <Button variant="outline" size="sm" onClick={() => setPayTarget(b)}>
                                          Mark paid
                                        </Button>
                                      )}
                                      {b.source === 'utility' ? (
                                        <span
                                          className="inline-flex items-center gap-1 px-1 text-xs text-muted-foreground"
                                          title="Generated by a utility billing run — reopen that period to change it"
                                        >
                                          <Lock className="size-3.5" />
                                          Utility
                                        </span>
                                      ) : (
                                        <>
                                          {b.status !== 'paid' && (
                                            <Button
                                              variant="ghost"
                                              size="icon"
                                              className="size-8"
                                              aria-label="Edit bill"
                                              onClick={() => {
                                                setEditTarget(b)
                                                setCreateOpen(true)
                                              }}
                                            >
                                              <Pencil className="size-4" />
                                            </Button>
                                          )}
                                          <Button
                                            variant="ghost"
                                            size="icon"
                                            className="size-8 text-destructive hover:text-destructive"
                                            aria-label="Delete bill"
                                            onClick={() => setDeleteTarget(b)}
                                          >
                                            <Trash2 className="size-4" />
                                          </Button>
                                        </>
                                      )}
                                    </div>
                                  </TableCell>
                                </TableRow>
                              )
                            })}
                          </BillGroup>
                        )
                      })}
                    </TableBody>
                  </Table>
                </TableWrapper>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      <BillFormModal
        bill={editTarget}
        open={createOpen}
        onOpenChange={(o) => {
          setCreateOpen(o)
          if (!o) setEditTarget(null)
        }}
      />
      <MarkPaidModal bill={payTarget} onClose={() => setPayTarget(null)} onDone={invalidate} />
      <MarkUnpaidModal
        bill={
          unpaidTarget
            ? {
                id: unpaidTarget.id,
                label: `${billTypeLabels[unpaidTarget.type]} · ${unpaidTarget.period} · ${unpaidTarget.tenantName}`,
                amount: unpaidTarget.amount,
              }
            : null
        }
        onClose={() => setUnpaidTarget(null)}
        onDone={invalidate}
      />
      <ConfirmDeleteModal
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        onConfirm={() => deleteTarget && remove.mutate(deleteTarget.id)}
        loading={remove.isPending}
        title="Delete this bill?"
        itemLabel={deleteTarget ? `${billTypeLabels[deleteTarget.type]} · ${deleteTarget.period} · ${deleteTarget.tenantName}` : undefined}
        actionLabel="Delete bill"
      />
    </PageContainer>
  )
}

function MarkPaidModal({
  bill,
  onClose,
  onDone,
}: {
  bill: BillRow | null
  onClose: () => void
  onDone: () => void
}) {
  const [method, setMethod] = useState<PaymentMethod>('Cash')

  const mutation = useMutation({
    mutationFn: () => markBillPaid(bill!.id, method),
    onSuccess: () => {
      onDone()
      toast.success(`Payment recorded (${method}).`)
      onClose()
    },
    onError: (err: Error) => toast.error(err.message),
  })

  return (
    <Modal open={!!bill} onOpenChange={(o) => !o && onClose()}>
      <ModalContent>
        {bill && (
          <>
            <ModalHeader>
              <ModalTitle>Record payment</ModalTitle>
              <ModalDescription>
                Mark <span className="font-medium text-foreground">{billTypeLabels[bill.type]} · {bill.period}</span> for{' '}
                {bill.tenantName} ({formatCurrency(bill.amount)}) as paid.
              </ModalDescription>
            </ModalHeader>

            <FormField label="Payment method">
              <Select value={method} onValueChange={(v) => setMethod(v as PaymentMethod)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAYMENT_METHODS.map((m) => (
                    <SelectItem key={m} value={m}>
                      {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <p className="text-xs text-muted-foreground">
              The payment date &amp; time will be recorded as the moment you confirm.
            </p>

            <ModalFooter>
              <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>
                Cancel
              </Button>
              <Button onClick={() => mutation.mutate()} loading={mutation.isPending}>
                Confirm payment
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  )
}

/** Raise a charge, or correct one that hasn't been paid yet — pass `bill` to edit. */
function BillFormModal({
  bill,
  open,
  onOpenChange,
}: {
  bill?: BillRow | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const tenantOptions = useTenantOptions()
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<BillInput>({
    resolver: zodResolver(billSchema),
    defaultValues: { type: 'rent', period: defaultPeriod(), dueDate: defaultDueDate() },
  })

  useEffect(() => {
    if (!open) return
    reset(
      bill
        ? {
            tenantId: bill.tenantId,
            type: bill.type,
            period: bill.period,
            amount: bill.amount,
            dueDate: bill.dueDate.slice(0, 10),
          }
        : { type: 'rent', period: defaultPeriod(), dueDate: defaultDueDate() }
    )
  }, [open, bill, reset])

  const mutation = useMutation({
    mutationFn: (input: BillInput) => (bill ? updateBill(bill.id, input) : createBill(input)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminKeys.bills() })
      queryClient.invalidateQueries({ queryKey: adminKeys.dashboard() })
      queryClient.invalidateQueries({ queryKey: adminKeys.tenants() })
      toast.success(bill ? 'Bill updated.' : 'Bill created.')
      reset({ type: 'rent', period: defaultPeriod(), dueDate: defaultDueDate() })
      onOpenChange(false)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const tenants = tenantOptions.data ?? []

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent>
        <ModalHeader>
          <ModalTitle>{bill ? 'Edit bill' : 'Create bill'}</ModalTitle>
          <ModalDescription>
            {bill
              ? 'Correct this charge. Bills already paid can’t be edited.'
              : 'Raise a charge against a tenant.'}
          </ModalDescription>
        </ModalHeader>
        <form className="space-y-4" onSubmit={handleSubmit((d) => mutation.mutate(d))} noValidate>
          <FormField label="Tenant" required error={errors.tenantId?.message}>
            <Select value={watch('tenantId') ?? ''} onValueChange={(v) => setValue('tenantId', v, { shouldValidate: true })}>
              <SelectTrigger>
                <SelectValue placeholder="Select a tenant" />
              </SelectTrigger>
              <SelectContent>
                {tenants.map((t) => (
                  <SelectItem key={t.userId} value={t.userId}>
                    {tenantLabel(t)} — {t.propertyName} · {t.roomNumber}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Type" required error={errors.type?.message}>
              <Select value={watch('type')} onValueChange={(v) => setValue('type', v as BillInput['type'])}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(billTypeLabels).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="Amount (₹)" htmlFor="amount" required error={errors.amount?.message}>
              <Input id="amount" type="number" placeholder="18500" error={!!errors.amount} {...register('amount')} />
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Period" htmlFor="period" required error={errors.period?.message}>
              <Input id="period" placeholder="August 2026" error={!!errors.period} {...register('period')} />
            </FormField>
            <FormField label="Due date" htmlFor="dueDate" required error={errors.dueDate?.message}>
              <Input id="dueDate" type="date" error={!!errors.dueDate} {...register('dueDate')} />
            </FormField>
          </div>

          <ModalFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending} disabled={tenants.length === 0}>
              {bill ? 'Save changes' : 'Create bill'}
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  )
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]
function defaultPeriod() {
  const d = new Date()
  return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`
}
function defaultDueDate() {
  const d = new Date()
  const due = new Date(d.getFullYear(), d.getMonth(), 5)
  return due.toISOString().slice(0, 10)
}

/** Tenant group header row + that tenant's bill rows (6-column table). */
function BillGroup({
  name,
  due,
  count,
  children,
}: {
  name: string
  due: number
  count: number
  children: ReactNode
}) {
  return (
    <>
      <TableRow className="bg-muted/50 hover:bg-muted/50">
        <TableCell colSpan={6} className="py-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold">
              {name} <span className="font-normal text-muted-foreground">· {count} bill(s)</span>
            </span>
            <span className="text-sm tabular-nums text-muted-foreground">
              {due > 0 ? `${formatCurrency(due)} due` : 'All paid'}
            </span>
          </div>
        </TableCell>
      </TableRow>
      {children}
    </>
  )
}

function BillingSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-[112px] rounded-lg" />
        ))}
      </div>
      <Skeleton className="h-[360px] rounded-lg" />
    </div>
  )
}
