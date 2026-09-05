import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { IndianRupee, Pencil, Receipt, RotateCcw, Search, TrendingUp } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { FormField } from '@/components/ui/form-field'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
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
import { PAYMENT_COLUMNS } from '@/features/admin/export-columns'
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
import { markBillPaid } from '@/features/admin/api'
import { adminKeys, usePayments } from '@/features/admin/queries'
import type { PaymentRow } from '@/features/admin/types'
import { billTypeLabels, groupBy } from '@/features/admin/utils'
import { toast } from '@/hooks/use-toast'
import { formatCurrency, formatDate } from '@/lib/utils'
import { ErrorState, StatCard } from './components/admin-ui'
import { MarkUnpaidModal } from './components/mark-unpaid-modal'

const ALL = '__all__'
const TYPES = ['rent', 'electricity', 'water', 'penalty']
const METHODS = ['UPI', 'Card', 'Net Banking', 'Cash']

export function AdminPaymentsPage() {
  const queryClient = useQueryClient()
  const payments = usePayments()
  const [query, setQuery] = useState('')
  const [tenant, setTenant] = useState(ALL)
  const [type, setType] = useState(ALL)
  const [method, setMethod] = useState(ALL)
  const [toEdit, setToEdit] = useState<PaymentRow | null>(null)
  const [toReverse, setToReverse] = useState<PaymentRow | null>(null)

  const rows = payments.data ?? []

  const stats = useMemo(() => {
    const now = new Date()
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)
    return {
      count: rows.length,
      total: rows.reduce((s, p) => s + p.amount, 0),
      thisMonth: rows.filter((p) => new Date(p.paidOn) >= startOfMonth).reduce((s, p) => s + p.amount, 0),
    }
  }, [rows])

  const tenantNames = useMemo(
    () => [...new Set(rows.map((p) => p.tenantName))].sort(),
    [rows]
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return rows
      .filter((p) => tenant === ALL || p.tenantName === tenant)
      .filter((p) => type === ALL || p.type === type)
      .filter((p) => method === ALL || p.method === method)
      .filter((p) =>
        !q ? true : [p.tenantName, billTypeLabels[p.type], p.period, p.method, p.receiptNo].join(' ').toLowerCase().includes(q)
      )
  }, [rows, query, tenant, type, method])

  const groups = useMemo(() => groupBy(filtered, (p) => p.tenantName), [filtered])

  return (
    <PageContainer
      title="Payments"
      description="Every payment received, grouped by tenant."
      actions={
        <div className="flex gap-2">
          <ExportMenu
            rows={filtered}
            columns={PAYMENT_COLUMNS}
            meta={{
              filename: exportFilename('payments'),
              title: 'Payments received',
            }}
          />
        </div>
      }
    >
      {payments.isError ? (
        <ErrorState onRetry={payments.refetch} />
      ) : payments.isLoading || !payments.data ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-[112px] rounded-lg" />
            ))}
          </div>
          <Skeleton className="h-[360px] rounded-lg" />
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <StatCard
              label="Total collected"
              value={formatCurrency(stats.total)}
              icon={IndianRupee}
              iconClassName="bg-success/10 text-success"
            />
            <StatCard
              label="This month"
              value={formatCurrency(stats.thisMonth)}
              icon={TrendingUp}
              iconClassName="bg-info/10 text-info"
            />
            <StatCard label="Payments" value={stats.count} icon={Receipt} />
          </div>

          {rows.length === 0 ? (
            <EmptyState
              icon={Receipt}
              title="No payments yet"
              description="Once tenants pay their bills, they’ll show up here."
              className="py-12"
            />
          ) : (
            <div className="space-y-4">
              {/* Filters — by tenant, type, method, and free-text search */}
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                <FilterSelect label="tenant" value={tenant} onChange={setTenant} allLabel="All tenants" options={tenantNames.map((n) => ({ value: n, label: n }))} />
                <FilterSelect label="type" value={type} onChange={setType} allLabel="All types" options={TYPES.map((t) => ({ value: t, label: billTypeLabels[t] }))} />
                <FilterSelect label="method" value={method} onChange={setMethod} allLabel="All methods" options={METHODS.map((m) => ({ value: m, label: m }))} />
                <Input
                  placeholder="Search…"
                  leadingIcon={<Search />}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>

              {filtered.length === 0 ? (
                <EmptyState icon={Search} title="No matching payments" description="Try different filters." className="py-12" />
              ) : (
                <Card>
                  <CardContent className="p-0 sm:p-2">
                    <TableWrapper>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>For</TableHead>
                            <TableHead className="hidden sm:table-cell">Period</TableHead>
                            <TableHead className="hidden md:table-cell">Method</TableHead>
                            <TableHead className="hidden lg:table-cell">Date</TableHead>
                            <TableHead className="hidden xl:table-cell">Receipt</TableHead>
                            <TableHead className="text-right">Amount</TableHead>
                            <TableHead className="text-right">Actions</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {groups.map(([name, rowsForTenant]) => {
                            const subtotal = rowsForTenant.reduce((s, p) => s + p.amount, 0)
                            return (
                              <GroupRows key={name} name={name} subtotal={subtotal} count={rowsForTenant.length}>
                                {rowsForTenant.map((p) => (
                                  <TableRow key={p.id}>
                                    <TableCell>
                                      <Badge variant="secondary">{billTypeLabels[p.type]}</Badge>
                                    </TableCell>
                                    <TableCell className="hidden sm:table-cell">{p.period}</TableCell>
                                    <TableCell className="hidden md:table-cell">{p.method}</TableCell>
                                    <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">
                                      {formatDate(p.paidOn)}
                                    </TableCell>
                                    <TableCell className="hidden font-mono text-xs text-muted-foreground xl:table-cell">
                                      {p.receiptNo}
                                    </TableCell>
                                    <TableCell className="text-right font-medium tabular-nums">
                                      {formatCurrency(p.amount)}
                                    </TableCell>
                                    <TableCell className="text-right">
                                      <div className="flex justify-end gap-1">
                                        <Button
                                          variant="ghost"
                                          size="icon"
                                          className="size-8"
                                          aria-label="Edit payment"
                                          onClick={() => setToEdit(p)}
                                        >
                                          <Pencil className="size-4" />
                                        </Button>
                                        <Button
                                          variant="ghost"
                                          size="icon"
                                          className="size-8 text-destructive hover:text-destructive"
                                          aria-label="Mark unpaid"
                                          title="Reverse this payment"
                                          onClick={() => setToReverse(p)}
                                        >
                                          <RotateCcw className="size-4" />
                                        </Button>
                                      </div>
                                    </TableCell>
                                  </TableRow>
                                ))}
                              </GroupRows>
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
        </div>
      )}

      <EditPaymentModal payment={toEdit} onClose={() => setToEdit(null)} />
      <MarkUnpaidModal
        bill={
          toReverse
            ? {
                id: toReverse.id,
                label: `${billTypeLabels[toReverse.type]} · ${toReverse.period} · ${toReverse.tenantName}`,
                amount: toReverse.amount,
              }
            : null
        }
        onClose={() => setToReverse(null)}
        onDone={() => {
          queryClient.invalidateQueries({ queryKey: adminKeys.payments() })
          queryClient.invalidateQueries({ queryKey: adminKeys.bills() })
          queryClient.invalidateQueries({ queryKey: adminKeys.dashboard() })
          queryClient.invalidateQueries({ queryKey: adminKeys.tenants() })
        }}
      />
    </PageContainer>
  )
}

/** Correct how or when a payment was recorded. */
function EditPaymentModal({
  payment,
  onClose,
}: {
  payment: PaymentRow | null
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [method, setMethod] = useState('Cash')
  const [paidOn, setPaidOn] = useState('')

  useEffect(() => {
    if (!payment) return
    setMethod(payment.method)
    setPaidOn(payment.paidOn.slice(0, 10))
  }, [payment])

  const mutation = useMutation({
    mutationFn: () => markBillPaid(payment!.id, method, paidOn),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminKeys.payments() })
      queryClient.invalidateQueries({ queryKey: adminKeys.bills() })
      queryClient.invalidateQueries({ queryKey: adminKeys.dashboard() })
      toast.success('Payment updated.')
      onClose()
    },
    onError: (err: Error) => toast.error(err.message),
  })

  return (
    <Modal open={!!payment} onOpenChange={(o) => !o && onClose()}>
      <ModalContent>
        <ModalHeader>
          <ModalTitle>Edit payment</ModalTitle>
          <ModalDescription>
            {payment ? `${payment.tenantName} · ${payment.period} · ${payment.receiptNo}` : ''}
          </ModalDescription>
        </ModalHeader>
        <div className="space-y-4">
          <FormField label="Method">
            <Select value={method} onValueChange={setMethod}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {METHODS.map((m) => (
                  <SelectItem key={m} value={m}>
                    {m}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          <FormField label="Paid on" htmlFor="paid-on">
            <Input
              id="paid-on"
              type="date"
              value={paidOn}
              onChange={(e) => setPaidOn(e.target.value)}
            />
          </FormField>

          <ModalFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>
              Cancel
            </Button>
            <Button onClick={() => mutation.mutate()} loading={mutation.isPending} disabled={!paidOn}>
              Save changes
            </Button>
          </ModalFooter>
        </div>
      </ModalContent>
    </Modal>
  )
}

/** A tenant group header row followed by that tenant's payment rows. */
export function GroupRows({
  name,
  subtotal,
  count,
  children,
}: {
  name: string
  subtotal: number
  count: number
  children: ReactNode
}) {
  return (
    <>
      <TableRow className="bg-muted/50 hover:bg-muted/50">
        <TableCell colSpan={7} className="py-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold">
              {name} <span className="font-normal text-muted-foreground">· {count}</span>
            </span>
            <span className="text-sm font-medium tabular-nums text-muted-foreground">
              {formatCurrency(subtotal)}
            </span>
          </div>
        </TableCell>
      </TableRow>
      {children}
    </>
  )
}

function FilterSelect({
  label,
  value,
  onChange,
  allLabel,
  options,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  allLabel: string
  options: { value: string; label: string }[]
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={`Filter by ${label}`}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{allLabel}</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
