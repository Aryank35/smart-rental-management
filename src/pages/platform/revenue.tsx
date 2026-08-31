import { useMemo, useState } from 'react'
import { ChevronRight, Plus, Receipt } from 'lucide-react'
import { PageContainer } from '@/components/layout/page-container'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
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
import { ExportMenu } from '@/components/ui/export-menu'
import { exportFilename, isoDate, type ExportColumn } from '@/lib/export'
import type { Invoice } from '@/features/platform/types'
import { ErrorState } from '@/pages/admin/components/admin-ui'
import { useCreateInvoice, useInvoices, useOrgs } from '@/features/platform/queries'
import type { InvoiceStatus } from '@/features/platform/types'
import { formatCurrency, formatDate } from '@/lib/utils'
import { Metric, MoneyInput, StatusPill } from './components/platform-ui'
import { InvoiceDrawer } from './components/invoice-drawer'

type Filter = 'all' | InvoiceStatus

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'due', label: 'Due' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'paid', label: 'Paid' },
  { key: 'void', label: 'Void' },
]

/** Your own receivables — what customers owe you and what has landed. */
export function PlatformRevenuePage() {
  const { data: invoices, isLoading, isError, refetch } = useInvoices()
  const [filter, setFilter] = useState<Filter>('all')
  const [creating, setCreating] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)

  // Track the id, not the object: after a correction the list refetches, and a
  // captured copy would leave the panel showing the state before the edit.
  const open = (invoices ?? []).find((i) => i.id === openId) ?? null

  const rows = useMemo(
    () => (invoices ?? []).filter((inv) => filter === 'all' || inv.status === filter),
    [invoices, filter]
  )

  const totals = useMemo(() => {
    const all = invoices ?? []
    return {
      collected: all.filter((i) => i.status === 'paid').reduce((s, i) => s + i.total, 0),
      due: all.filter((i) => i.status === 'due').reduce((s, i) => s + i.total, 0),
      overdue: all.filter((i) => i.status === 'overdue').reduce((s, i) => s + i.total, 0),
    }
  }, [invoices])

  return (
    <PageContainer
      title="Revenue"
      description="Platform invoices — what each owner owes you for running on TenantFlow."
      actions={
        <div className="flex gap-2">
          <ExportMenu
            rows={rows}
            columns={INVOICE_COLUMNS}
            meta={{
              filename: exportFilename('tenantflow-invoices'),
              title: 'Platform invoices',
              subtitle: filter === 'all' ? undefined : `Filtered to ${filter}`,
            }}
          />
          <Button size="sm" onClick={() => setCreating(true)}>
            <Plus /> New invoice
          </Button>
        </div>
      }
    >
      {isError ? (
        <ErrorState onRetry={refetch} />
      ) : (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Metric label="Collected" value={formatCurrency(totals.collected)} tone="success" />
            <Metric label="Awaiting payment" value={formatCurrency(totals.due)} tone="warning" />
            <Metric
              label="Overdue"
              value={formatCurrency(totals.overdue)}
              tone={totals.overdue > 0 ? 'destructive' : 'default'}
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map((f) => (
              <Button
                key={f.key}
                size="sm"
                variant={filter === f.key ? 'default' : 'outline'}
                onClick={() => setFilter(f.key)}
              >
                {f.label}
              </Button>
            ))}
          </div>

          {isLoading ? (
            <Skeleton className="h-80 rounded-lg" />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={Receipt}
              title={filter === 'all' ? 'No invoices yet' : 'Nothing in this state'}
              description={
                filter === 'all'
                  ? 'Raise one from a customer, or create a one-off invoice here.'
                  : 'Try a different filter.'
              }
            />
          ) : (
            <TableWrapper>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Invoice</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Period</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead className="w-24" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((inv) => (
                    <TableRow
                      key={inv.id}
                      className="cursor-pointer"
                      onClick={() => setOpenId(inv.id)}
                    >
                      <TableCell>
                        <span className="font-mono text-xs">{inv.number}</span>
                        <span className="block text-xs text-muted-foreground">
                          {inv.issuedAt ? formatDate(inv.issuedAt) : '—'}
                        </span>
                      </TableCell>
                      <TableCell className="font-medium">{inv.orgName || '—'}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {inv.period}
                        {inv.dueAt && inv.status !== 'paid' && (
                          <span className="block text-xs">Due {formatDate(inv.dueAt)}</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusPill status={inv.status} />
                          {/* An invoice that has been corrected says so here,
                              so a changed figure is never a silent one. */}
                          {inv.audit.some(
                            (a) => a.action === 'reversed' || a.action === 'payment-corrected'
                          ) && (
                            <Badge variant="outline" className="text-[10px]">
                              Corrected
                            </Badge>
                          )}
                        </div>
                        {inv.status === 'paid' && inv.method && (
                          <span className="mt-0.5 block text-xs text-muted-foreground">
                            {inv.method}
                            {inv.paidAt && ` · ${formatDate(inv.paidAt)}`}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {formatCurrency(inv.total)}
                        {inv.tax > 0 && (
                          <span className="block text-xs font-normal text-muted-foreground">
                            incl. {formatCurrency(inv.tax)} tax
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={(e) => {
                            e.stopPropagation()
                            setOpenId(inv.id)
                          }}
                        >
                          {inv.status === 'paid' ? 'Manage' : 'Open'} <ChevronRight />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableWrapper>
          )}
        </div>
      )}

      <InvoiceFormModal open={creating} onOpenChange={setCreating} />
      <InvoiceDrawer invoice={open} onOpenChange={(v) => !v && setOpenId(null)} />
    </PageContainer>
  )
}

const INVOICE_COLUMNS: ExportColumn<Invoice>[] = [
  { header: 'Invoice', value: (i) => i.number, width: 20 },
  { header: 'Customer', value: (i) => i.orgName, width: 26 },
  { header: 'Period', value: (i) => i.period },
  { header: 'Status', value: (i) => i.status },
  { header: 'Subtotal', value: (i) => i.subtotal, numeric: true },
  { header: 'Discount', value: (i) => i.discount, numeric: true },
  { header: 'Tax', value: (i) => i.tax, numeric: true },
  { header: 'Total', value: (i) => i.total, numeric: true },
  { header: 'Issued', value: (i) => isoDate(i.issuedAt) },
  { header: 'Due', value: (i) => isoDate(i.dueAt) },
  { header: 'Paid', value: (i) => isoDate(i.paidAt) },
  { header: 'Method', value: (i) => i.method },
  { header: 'Reference', value: (i) => i.reference },
]

/* ----------------------------- create invoice ---------------------------- */

function InvoiceFormModal({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { data: orgs = [] } = useOrgs()
  const [orgId, setOrgId] = useState('')
  const [period, setPeriod] = useState(() => {
    const now = new Date()
    return now.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
  })
  const [taxPercent, setTaxPercent] = useState(18)
  const [discount, setDiscount] = useState(0)
  const [dueAt, setDueAt] = useState('')
  const [lines, setLines] = useState([{ label: 'Subscription', quantity: 1, unitAmount: 0 }])

  const create = useCreateInvoice(() => onOpenChange(false))

  const subtotal = lines.reduce((s, l) => s + l.quantity * l.unitAmount, 0)
  const taxable = Math.max(0, subtotal - discount)
  const total = Math.round(taxable + (taxable * taxPercent) / 100)

  const setLine = (index: number, patch: Partial<(typeof lines)[number]>) =>
    setLines((ls) => ls.map((l, i) => (i === index ? { ...l, ...patch } : l)))

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent className="max-h-[92dvh] max-w-xl overflow-y-auto">
        <ModalHeader>
          <ModalTitle>New invoice</ModalTitle>
          <ModalDescription>
            A one-off charge — onboarding work, a migration, or a custom period.
          </ModalDescription>
        </ModalHeader>

        <div className="space-y-3">
          <FormField label="Customer" required>
            <Select value={orgId} onValueChange={setOrgId}>
              <SelectTrigger>
                <SelectValue placeholder="Choose a workspace" />
              </SelectTrigger>
              <SelectContent>
                {orgs.map((org) => (
                  <SelectItem key={org.id} value={org.id}>
                    {org.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Period" required>
              <Input value={period} onChange={(e) => setPeriod(e.target.value)} />
            </FormField>
            <FormField label="Due date">
              <Input type="date" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
            </FormField>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium">Lines</p>
            {lines.map((line, i) => (
              <div key={i} className="grid grid-cols-[1fr_5rem_7rem] gap-2">
                <Input
                  placeholder="Description"
                  value={line.label}
                  onChange={(e) => setLine(i, { label: e.target.value })}
                />
                <Input
                  type="number"
                  min={0}
                  value={line.quantity}
                  onChange={(e) => setLine(i, { quantity: Number(e.target.value) || 0 })}
                />
                <MoneyInput
                  value={line.unitAmount}
                  onChange={(v) => setLine(i, { unitAmount: v })}
                />
              </div>
            ))}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setLines([...lines, { label: '', quantity: 1, unitAmount: 0 }])}
            >
              <Plus /> Add line
            </Button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Discount">
              <MoneyInput value={discount} onChange={setDiscount} />
            </FormField>
            <FormField label="Tax %">
              <Input
                type="number"
                min={0}
                max={100}
                value={taxPercent}
                onChange={(e) => setTaxPercent(Number(e.target.value) || 0)}
              />
            </FormField>
          </div>

          <Card>
            <CardContent className="flex items-baseline justify-between p-3">
              <span className="text-sm text-muted-foreground">Total</span>
              <span className="text-lg font-bold tabular-nums">{formatCurrency(total)}</span>
            </CardContent>
          </Card>
        </div>

        <ModalFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={!orgId || lines.every((l) => l.unitAmount === 0)}
            loading={create.isPending}
            onClick={() =>
              create.mutate({
                orgId,
                period,
                lines: lines.filter((l) => l.label.trim()),
                discount,
                taxPercent,
                dueAt: dueAt || null,
              })
            }
          >
            Create invoice
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  )
}
