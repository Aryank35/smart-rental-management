import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { CalendarClock, CheckCircle2, Pencil, Plus, Repeat, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { ConfirmDeleteModal } from '@/components/ui/confirm-delete'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { deletePlannedExpense } from '@/features/finance/api'
import { usePlannedExpenses, useRefreshFinance } from '@/features/finance/queries'
import type { PlannedExpense } from '@/features/finance/types'
import { currentMonth, monthLabel, planStatusBadge, recurrenceLabels } from '@/features/finance/utils'
import { toast } from '@/hooks/use-toast'
import { cn, formatCurrency } from '@/lib/utils'
import { ErrorState, StatCard } from '../components/admin-ui'
import { MovementModal } from './components/movement-modal'
import { PlannedFormModal } from './components/planned-form-modal'

/**
 * What the owner knows is coming.
 *
 * Plans are reservations, not spending: they never touch a total. Recording the
 * real expense against a plan is what turns it into money, and a repeating plan
 * rolls forward to its next due month at that point.
 */
export function FinancePlannedPage() {
  const planned = usePlannedExpenses()
  const refresh = useRefreshFinance()

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<PlannedExpense | null>(null)
  const [recording, setRecording] = useState<PlannedExpense | null>(null)
  const [deleting, setDeleting] = useState<PlannedExpense | null>(null)

  const remove = useMutation({
    mutationFn: (id: string) => deletePlannedExpense(id),
    onSuccess: () => {
      refresh()
      toast.success('Plan removed. No money was involved.')
      setDeleting(null)
    },
    onError: (err: Error) => {
      toast.error(err.message)
      setDeleting(null)
    },
  })

  if (planned.isError) return <ErrorState onRetry={planned.refetch} />
  if (planned.isLoading || !planned.data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-[112px] rounded-lg sm:w-1/2" />
        <Skeleton className="h-[300px] rounded-lg" />
      </div>
    )
  }

  const upcoming = planned.data.rows.filter((p) => p.status === 'planned')
  const done = planned.data.rows.filter((p) => p.status !== 'planned')
  const thisMonth = upcoming.filter((p) => p.dueMonth === currentMonth())

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatCard
          label="Planned in total"
          value={formatCurrency(planned.data.totalPlanned)}
          hint={`${upcoming.length} coming up`}
          icon={CalendarClock}
          iconClassName="bg-info/10 text-info"
        />
        <StatCard
          label="Due this month"
          value={formatCurrency(thisMonth.reduce((s, p) => s + p.expectedAmount, 0))}
          hint={monthLabel(currentMonth())}
          icon={CalendarClock}
          iconClassName="bg-warning/10 text-warning"
        />
        <StatCard
          label="Already recorded"
          value={done.filter((p) => p.status === 'recorded').length}
          hint="Turned into real expenses"
          icon={CheckCircle2}
          iconClassName="bg-success/10 text-success"
        />
      </div>

      <div>
        <Button
          onClick={() => {
            setEditing(null)
            setFormOpen(true)
          }}
        >
          <Plus className="size-4" /> Plan an expense
        </Button>
      </div>

      {upcoming.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title="Nothing planned"
          description="Note what is coming — property tax, painting, a new pump — so you can set the money aside before it is needed."
          action={
            <Button
              onClick={() => {
                setEditing(null)
                setFormOpen(true)
              }}
            >
              Plan an expense
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {groupByMonth(upcoming).map(([month, rows]) => (
            <div key={month}>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {monthLabel(month)} ·{' '}
                {formatCurrency(rows.reduce((s, p) => s + p.expectedAmount, 0))}
              </p>
              <div className="grid gap-3 md:grid-cols-2">
                {rows.map((plan) => (
                  <PlanCard
                    key={plan.id}
                    plan={plan}
                    onRecord={() => setRecording(plan)}
                    onEdit={() => {
                      setEditing(plan)
                      setFormOpen(true)
                    }}
                    onDelete={() => setDeleting(plan)}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {done.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Closed
          </p>
          <div className="grid gap-3 md:grid-cols-2">
            {done.map((plan) => (
              <PlanCard key={plan.id} plan={plan} onDelete={() => setDeleting(plan)} />
            ))}
          </div>
        </div>
      )}

      <PlannedFormModal
        open={formOpen}
        onOpenChange={(o) => {
          setFormOpen(o)
          if (!o) setEditing(null)
        }}
        editing={editing}
      />

      {/* Recording the real expense is what turns a plan into money. */}
      <MovementModal
        kind="expense"
        open={!!recording}
        onOpenChange={(o) => !o && setRecording(null)}
        defaultPotId={recording?.potId ?? undefined}
        plannedExpenseId={recording?.id}
      />

      <ConfirmDeleteModal
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
        loading={remove.isPending}
        title="Remove this plan?"
        itemLabel={deleting?.name}
        description="A plan is not money, so nothing has to be reversed."
      />
    </div>
  )
}

function PlanCard({
  plan,
  onRecord,
  onEdit,
  onDelete,
}: {
  plan: PlannedExpense
  onRecord?: () => void
  onEdit?: () => void
  onDelete?: () => void
}) {
  const status = planStatusBadge(plan.status)
  const isDue = plan.status === 'planned' && plan.dueMonth <= currentMonth()

  return (
    <Card className={cn(isDue && 'border-warning/40')}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate font-semibold">{plan.name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {plan.description || plan.categoryName || 'No note'}
            </p>
          </div>
          <Badge variant={status.variant}>{status.label}</Badge>
        </div>

        <p className="mt-3 text-xl font-bold tabular-nums">{formatCurrency(plan.expectedAmount)}</p>

        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span>{monthLabel(plan.dueMonth)}</span>
          {plan.potName && <span>· {plan.potName}</span>}
          {plan.recurrence !== 'none' && (
            <span className="flex items-center gap-1">
              <Repeat className="size-3" /> {recurrenceLabels[plan.recurrence]}
            </span>
          )}
        </div>

        {(onRecord || onEdit || onDelete) && (
          <div className="mt-3 flex flex-wrap gap-2">
            {onRecord && (
              <Button size="sm" onClick={onRecord}>
                It happened — record it
              </Button>
            )}
            {onEdit && (
              <Button size="sm" variant="outline" onClick={onEdit}>
                <Pencil className="size-4" /> Edit
              </Button>
            )}
            {onDelete && (
              <Button size="sm" variant="ghost" className="text-muted-foreground" onClick={onDelete}>
                <Trash2 className="size-4" />
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

/** Group plans into [month, rows] pairs, earliest month first. */
function groupByMonth(rows: PlannedExpense[]): [string, PlannedExpense[]][] {
  const map = new Map<string, PlannedExpense[]>()
  for (const row of rows) {
    const list = map.get(row.dueMonth)
    if (list) list.push(row)
    else map.set(row.dueMonth, [row])
  }
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b))
}
