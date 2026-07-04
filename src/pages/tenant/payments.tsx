import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, Receipt, ShieldCheck, Wallet } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { EmptyState } from '@/components/ui/empty-state'
import { PageContainer } from '@/components/layout/page-container'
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
import { PayRentModal } from './components/pay-rent-modal'
import {
  useOutstandingBills,
  usePaymentHistory,
  usePayBills,
  useRentDetails,
} from '@/features/tenant/queries'
import { billTypeLabels } from '@/features/admin/utils'
import { paymentStatusBadge } from '@/features/tenant/utils'
import { cn, formatCurrency, formatDate, daysUntil } from '@/lib/utils'

export function TenantPaymentsPage() {
  const outstanding = useOutstandingBills()
  const rent = useRentDetails()
  const history = usePaymentHistory()
  const payMutation = usePayBills()
  const [payOpen, setPayOpen] = useState(false)

  const bills = useMemo(() => outstanding.data ?? [], [outstanding.data])
  const [selected, setSelected] = useState<Set<string>>(new Set())

  const policy = rent.data?.paymentPolicy
  const canPay = policy?.allowSelfPayment ?? true
  const policyMethods = policy?.methods ?? (['UPI', 'Card', 'Net Banking'] as const)

  // Default: everything selected ("pay all"). Re-syncs when the bill set changes
  // (e.g. after a payment) so the remaining bills are all selected again.
  const idsKey = bills.map((b) => b.id).join(',')
  useEffect(() => {
    setSelected(new Set(bills.map((b) => b.id)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey])

  const allSelected = bills.length > 0 && selected.size === bills.length
  const selectedTotal = bills.filter((b) => selected.has(b.id)).reduce((s, b) => s + b.amount, 0)

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  const toggleAll = () =>
    setSelected(allSelected ? new Set() : new Set(bills.map((b) => b.id)))

  return (
    <PageContainer title="Payments" description="Pay your bills and view your history.">
      {outstanding.isError ? (
        <Alert variant="destructive">
          <AlertTitle>Couldn't load your bills</AlertTitle>
          <AlertDescription className="flex items-center justify-between gap-4">
            Please try again in a moment.
            <Button size="sm" variant="outline" onClick={() => outstanding.refetch()}>
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <div className="space-y-6">
          {/* Security deposit */}
          {rent.data && <DepositCard deposit={rent.data.deposit} />}

          {/* Outstanding bills — select all (default) / select specific / pay in advance */}
          {outstanding.isLoading || !outstanding.data ? (
            <Skeleton className="h-[280px] rounded-lg" />
          ) : bills.length === 0 ? (
            <Card>
              <CardContent className="p-0">
                <EmptyState
                  icon={CheckCircle2}
                  title="You're all settled"
                  description="No outstanding bills right now. New bills will appear here to pay."
                  className="border-0 py-12"
                />
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader className="gap-1">
                <CardTitle className="text-base">Outstanding bills</CardTitle>
                <CardDescription>
                  All bills are selected by default. Untick any to pay only what you choose — you
                  can also pay upcoming bills in advance.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-1">
                {!canPay && (
                  <Alert className="mb-3">
                    <AlertTitle>Online payment is turned off</AlertTitle>
                    <AlertDescription>
                      Your property manager records payments after verifying them. Please pay them
                      directly — these bills are shown here for your reference.
                    </AlertDescription>
                  </Alert>
                )}
                <label className="flex cursor-pointer items-center gap-3 border-b border-border pb-2 text-sm font-medium">
                  <Checkbox checked={allSelected} onCheckedChange={toggleAll} />
                  Select all ({bills.length})
                </label>

                {bills.map((b) => {
                  const badge = paymentStatusBadge(b.status)
                  const advance = daysUntil(b.dueDate) > 0 && b.status === 'pending'
                  return (
                    <label
                      key={b.id}
                      className="flex cursor-pointer items-center gap-3 rounded-md px-1 py-2.5 hover:bg-accent/40"
                    >
                      <Checkbox checked={selected.has(b.id)} onCheckedChange={() => toggle(b.id)} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{b.label}</p>
                        <p className="text-xs text-muted-foreground">
                          {b.period} · due {formatDate(b.dueDate)}
                        </p>
                      </div>
                      {advance && <Badge variant="info">Advance</Badge>}
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                      <span className="w-24 text-right text-sm font-semibold tabular-nums">
                        {formatCurrency(b.amount)}
                      </span>
                    </label>
                  )
                })}

                <div className="mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                  <div>
                    <p className="text-xs text-muted-foreground">
                      {selected.size} of {bills.length} selected
                    </p>
                    <p className="text-lg font-bold tabular-nums">{formatCurrency(selectedTotal)}</p>
                  </div>
                  <Button
                    disabled={selected.size === 0 || !canPay}
                    onClick={() => setPayOpen(true)}
                  >
                    <Wallet className="size-4" />
                    {canPay ? `Pay ${formatCurrency(selectedTotal)}` : 'Recorded by manager'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* History */}
          <PaymentHistory
            loading={history.isLoading || !history.data}
            rows={history.data ?? []}
          />
        </div>
      )}

      <PayRentModal
        open={payOpen}
        onOpenChange={setPayOpen}
        amount={selectedTotal}
        period={`${selected.size} bill${selected.size === 1 ? '' : 's'} selected`}
        title="Pay bills"
        description="Choose how you'd like to pay the selected bills."
        methods={[...policyMethods]}
        onConfirm={(method) =>
          payMutation.mutateAsync({ billIds: [...selected], method })
        }
      />
    </PageContainer>
  )
}

function DepositCard({
  deposit,
}: {
  deposit: import('@/features/tenant/types').DepositInfo
}) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <span className="flex size-11 items-center justify-center rounded-lg bg-success/10 text-success">
            <ShieldCheck className="size-6" />
          </span>
          <div>
            <p className="text-sm text-muted-foreground">Security deposit</p>
            <p className="text-xl font-bold tabular-nums">{formatCurrency(deposit.amount)}</p>
            <p className="text-xs text-muted-foreground">
              {deposit.settled ? 'Settled on move-out' : 'Refundable when you move out'}
            </p>
          </div>
        </div>

        {deposit.settled && (
          <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm sm:min-w-[240px]">
            <Row label="Deducted" value={formatCurrency(deposit.deducted)} emphasize={deposit.deducted > 0} />
            <Row label="Refunded" value={formatCurrency(deposit.refunded ?? 0)} />
            {deposit.deducted > 0 && deposit.deductionNote && (
              <p className="mt-2 border-t border-border pt-2 text-xs text-muted-foreground">
                {deposit.deductionNote}
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function Row({ label, value, emphasize }: { label: string; value: string; emphasize?: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span className={cn('font-medium tabular-nums', emphasize && 'text-destructive')}>{value}</span>
    </div>
  )
}

function PaymentHistory({
  loading,
  rows,
}: {
  loading: boolean
  rows: import('@/features/tenant/types').TenantPayment[]
}) {
  if (loading) return <Skeleton className="h-[280px] rounded-lg" />
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Payment history</CardTitle>
      </CardHeader>
      <CardContent className="p-0 sm:p-2">
        {rows.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="No payments yet"
            description="Your receipts will appear here after your first payment."
            className="border-0 py-10"
          />
        ) : (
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
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((p) => (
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
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableWrapper>
        )}
      </CardContent>
    </Card>
  )
}
