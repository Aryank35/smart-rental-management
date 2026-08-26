import { useEffect, useState } from 'react'
import { FileText, History, Printer } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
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
import { UtilityBillModal } from '@/features/utility/components/bill-modal'
import { useMyUtilityBill, useMyUtilityBills } from '@/features/utility/queries'
import { formatCurrency, formatDate, formatRate } from '@/lib/utils'

/**
 * The tenant's own bills: a month-by-month history, each opening into the full
 * calculation — readings, rate, and how every charge was worked out.
 */
export function UtilityBillHistory() {
  const bills = useMyUtilityBills()
  const [openId, setOpenId] = useState<string | null>(null)
  const [printWhenReady, setPrintWhenReady] = useState(false)
  const detail = useMyUtilityBill(openId)

  // "Print" opens the bill and sends it straight to the printer once the
  // document has been fetched and the print copy has rendered.
  useEffect(() => {
    if (!printWhenReady || !detail.data || detail.isFetching) return
    setPrintWhenReady(false)
    const timer = setTimeout(() => window.print(), 150)
    return () => clearTimeout(timer)
  }, [printWhenReady, detail.data, detail.isFetching])

  const rows = bills.data ?? []
  const latest = rows[0]

  return (
    <>
      {latest && (
        <Card>
          <CardHeader className="gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">{latest.periodLabel}</CardTitle>
              <CardDescription>
                Bill {latest.billNo} · due {formatDate(latest.dueDate)}
              </CardDescription>
            </div>
            <div className="text-right">
              <p className="text-2xl font-bold tabular-nums">{formatCurrency(latest.total)}</p>
              <Badge variant={latest.paid ? 'success' : 'secondary'}>
                {latest.paid ? 'Paid' : 'Due'}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-3">
              <Line label="Electricity" value={latest.electricity.amount} note={latest.electricity.details} />
              <Line label="Water" value={latest.water.amount} note={latest.water.details} />
              <Line label="Common" value={latest.common.amount} note={latest.common.details} />
            </div>
            {latest.propertyContext?.electricity.mainUnits !== null &&
              latest.propertyContext && (
                <p className="rounded-md bg-muted/40 p-2.5 text-xs text-muted-foreground">
                  Your building used{' '}
                  <span className="font-medium text-foreground">
                    {latest.propertyContext.electricity.mainUnits} units
                  </span>{' '}
                  of electricity this month
                  {latest.propertyContext.electricity.mainAmount !== null && (
                    <>
                      , billed at{' '}
                      <span className="font-medium text-foreground">
                        {formatCurrency(latest.propertyContext.electricity.mainAmount)}
                      </span>
                    </>
                  )}
                  {latest.propertyContext.electricity.rate !== null && (
                    <>
                      {' '}
                      —{' '}
                      <span className="font-medium text-foreground">
                        {formatRate(latest.propertyContext.electricity.rate)} per unit
                      </span>
                    </>
                  )}
                  . Open the bill for the full breakdown.
                </p>
              )}

            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setOpenId(latest.id)}>
                <FileText className="size-4" />
                View bill
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setOpenId(latest.id)
                  setPrintWhenReady(true)
                }}
              >
                <Printer className="size-4" />
                Print bill
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <History className="size-4" /> Billing history
          </CardTitle>
          <CardDescription>Every utility bill issued for your room.</CardDescription>
        </CardHeader>
        <CardContent>
          {bills.isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={History}
              title="No utility bills yet"
              description="Your electricity, water and common charges will appear here once your manager issues them."
              className="py-10"
            />
          ) : (
            <TableWrapper>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Period</TableHead>
                    <TableHead className="hidden sm:table-cell">Electricity</TableHead>
                    <TableHead className="hidden sm:table-cell">Water</TableHead>
                    <TableHead className="hidden md:table-cell">Common</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead className="text-right">Details</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((b) => (
                    <TableRow key={b.id}>
                      <TableCell>
                        <p className="font-medium">{b.periodLabel}</p>
                        <p className="font-mono text-[11px] text-muted-foreground">{b.billNo}</p>
                      </TableCell>
                      <TableCell className="hidden tabular-nums sm:table-cell">
                        {formatCurrency(b.electricity.amount)}
                      </TableCell>
                      <TableCell className="hidden tabular-nums sm:table-cell">
                        {formatCurrency(b.water.amount)}
                      </TableCell>
                      <TableCell className="hidden tabular-nums md:table-cell">
                        {formatCurrency(b.common.amount)}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {formatCurrency(b.total)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="sm" onClick={() => setOpenId(b.id)}>
                          View
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableWrapper>
          )}
        </CardContent>
      </Card>

      <UtilityBillModal
        bill={detail.data}
        loading={detail.isLoading}
        open={!!openId}
        onClose={() => {
          setOpenId(null)
          setPrintWhenReady(false)
        }}
      />
    </>
  )
}

function Line({ label, value, note }: { label: string; value: number; note: string }) {
  return (
    <div className="rounded-md bg-muted/40 p-2.5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 font-semibold tabular-nums">{formatCurrency(value)}</p>
      <p className="mt-0.5 text-[11px] text-muted-foreground">{note}</p>
    </div>
  )
}
