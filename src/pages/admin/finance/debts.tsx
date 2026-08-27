import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Ban, HandCoins, Pencil, Plus } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { updateDebt } from '@/features/finance/api'
import { useDebts, useRefreshFinance } from '@/features/finance/queries'
import type { Debt, DebtDirection } from '@/features/finance/types'
import { debtStatusBadge } from '@/features/finance/utils'
import { toast } from '@/hooks/use-toast'
import { cn, formatCurrency, formatDate, relativeDueLabel } from '@/lib/utils'
import { ErrorState, StatCard } from '../components/admin-ui'
import { DebtFormModal } from './components/debt-form-modal'
import { MoneyBar } from './components/finance-ui'
import { SettleDebtModal } from './components/settle-debt-modal'

/**
 * Money owed in either direction.
 *
 * A debt is not cash — it is a note of what is outstanding. Both lists are kept
 * side by side so the owner can see the two facts that matter together: what is
 * coming in, and what has to go out.
 */
export function FinanceDebtsPage() {
  const debts = useDebts()
  const refresh = useRefreshFinance()

  const [formOpen, setFormOpen] = useState(false)
  const [direction, setDirection] = useState<DebtDirection>('receivable')
  const [editing, setEditing] = useState<Debt | null>(null)
  const [settling, setSettling] = useState<Debt | null>(null)

  const cancel = useMutation({
    mutationFn: (id: string) => updateDebt(id, { status: 'cancelled' }),
    onSuccess: () => {
      refresh()
      toast.success('Record cancelled.')
    },
    onError: (err: Error) => toast.error(err.message),
  })

  if (debts.isError) return <ErrorState onRetry={debts.refetch} />
  if (debts.isLoading || !debts.data) {
    return (
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Skeleton className="h-[112px] rounded-lg" />
          <Skeleton className="h-[112px] rounded-lg" />
        </div>
        <Skeleton className="h-[300px] rounded-lg" />
      </div>
    )
  }

  const open = debts.data.rows.filter((d) => d.status === 'pending' || d.status === 'partial')
  const closed = debts.data.rows.filter((d) => d.status === 'settled' || d.status === 'cancelled')
  const receivables = open.filter((d) => d.direction === 'receivable')
  const payables = open.filter((d) => d.direction === 'payable')

  const startNew = (dir: DebtDirection) => {
    setDirection(dir)
    setEditing(null)
    setFormOpen(true)
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <StatCard
          label="Owed to you"
          value={formatCurrency(debts.data.receivable)}
          hint={`${receivables.length} outstanding`}
          icon={HandCoins}
          iconClassName="bg-success/10 text-success"
        />
        <StatCard
          label="You owe"
          value={formatCurrency(debts.data.payable)}
          hint={`${payables.length} outstanding`}
          icon={HandCoins}
          iconClassName="bg-warning/10 text-warning"
          emphasize={debts.data.payable > 0}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => startNew('receivable')}>
          <Plus className="size-4" /> Someone owes me
        </Button>
        <Button variant="outline" onClick={() => startNew('payable')}>
          <Plus className="size-4" /> I owe someone
        </Button>
      </div>

      <Tabs defaultValue="receivable">
        <TabsList>
          <TabsTrigger value="receivable">Owed to you ({receivables.length})</TabsTrigger>
          <TabsTrigger value="payable">You owe ({payables.length})</TabsTrigger>
          <TabsTrigger value="closed">Closed ({closed.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="receivable">
          <DebtList
            rows={receivables}
            emptyTitle="Nobody owes you anything"
            emptyBody="When you pay for something on a tenant's behalf and mark it recoverable, it lands here automatically."
            onSettle={setSettling}
            onEdit={(d) => {
              setEditing(d)
              setFormOpen(true)
            }}
            onCancel={(d) => cancel.mutate(d.id)}
          />
        </TabsContent>

        <TabsContent value="payable">
          <DebtList
            rows={payables}
            emptyTitle="You owe nothing"
            emptyBody="Record what you owe a vendor or a staff member so it is not forgotten."
            onSettle={setSettling}
            onEdit={(d) => {
              setEditing(d)
              setFormOpen(true)
            }}
            onCancel={(d) => cancel.mutate(d.id)}
          />
        </TabsContent>

        <TabsContent value="closed">
          <DebtList rows={closed} emptyTitle="Nothing closed yet" emptyBody="Settled and cancelled records are kept here." />
        </TabsContent>
      </Tabs>

      <DebtFormModal
        open={formOpen}
        onOpenChange={(o) => {
          setFormOpen(o)
          if (!o) setEditing(null)
        }}
        editing={editing}
        defaultDirection={direction}
      />
      <SettleDebtModal debt={settling} onOpenChange={(o) => !o && setSettling(null)} />
    </div>
  )
}

function DebtList({
  rows,
  emptyTitle,
  emptyBody,
  onSettle,
  onEdit,
  onCancel,
}: {
  rows: Debt[]
  emptyTitle: string
  emptyBody: string
  onSettle?: (debt: Debt) => void
  onEdit?: (debt: Debt) => void
  onCancel?: (debt: Debt) => void
}) {
  if (rows.length === 0) {
    return <EmptyState icon={HandCoins} title={emptyTitle} description={emptyBody} />
  }

  return (
    <div className="grid gap-3 md:grid-cols-2">
      {rows.map((debt) => {
        const status = debtStatusBadge(debt.status)
        const overdue =
          debt.dueDate && (debt.status === 'pending' || debt.status === 'partial')
            ? new Date(debt.dueDate) < new Date()
            : false

        return (
          <Card key={debt.id} className={cn(overdue && 'border-destructive/40')}>
            <CardContent className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{debt.partyName}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {debt.description || debt.categoryName || 'No note'}
                  </p>
                </div>
                <Badge variant={status.variant}>{status.label}</Badge>
              </div>

              <p className="mt-3 text-xl font-bold tabular-nums">
                {formatCurrency(debt.outstanding)}
                {debt.settledAmount > 0 && (
                  <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                    of {formatCurrency(debt.amount)} left
                  </span>
                )}
              </p>

              {debt.settledAmount > 0 && (
                <MoneyBar
                  value={debt.settledAmount}
                  max={debt.amount}
                  className="mt-2"
                  barClassName="bg-success"
                />
              )}

              {debt.dueDate && (
                <p
                  className={cn(
                    'mt-2 text-xs',
                    overdue ? 'font-medium text-destructive' : 'text-muted-foreground'
                  )}
                >
                  {debt.status === 'settled' || debt.status === 'cancelled'
                    ? `Was due ${formatDate(debt.dueDate)}`
                    : relativeDueLabel(debt.dueDate)}
                </p>
              )}

              {(onSettle || onEdit) && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {onSettle && (
                    <Button size="sm" onClick={() => onSettle(debt)}>
                      {debt.direction === 'receivable' ? 'Money received' : 'Pay it'}
                    </Button>
                  )}
                  {onEdit && (
                    <Button size="sm" variant="outline" onClick={() => onEdit(debt)}>
                      <Pencil className="size-4" /> Edit
                    </Button>
                  )}
                  {onCancel && debt.settledAmount === 0 && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-muted-foreground"
                      onClick={() => onCancel(debt)}
                    >
                      <Ban className="size-4" /> Cancel
                    </Button>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}
