import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  HandCoins,
  Lock,
  PiggyBank,
  Plus,
  Sparkles,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { setupDefaultPots } from '@/features/finance/api'
import { useFinanceOverview, useRefreshFinance } from '@/features/finance/queries'
import { monthLabel } from '@/features/finance/utils'
import { toast } from '@/hooks/use-toast'
import { cn, formatCurrency, formatDate } from '@/lib/utils'
import { ErrorState } from '../components/admin-ui'
import { AllocateModal } from './components/allocate-modal'
import { AlertsCard, AmountCell, MoneyBar, MoneyStat, PotCard } from './components/finance-ui'
import { MovementModal, type MovementKind } from './components/movement-modal'
import { PotFormModal } from './components/pot-form-modal'

/**
 * The Finance home screen.
 *
 * It is built to answer one question in a couple of seconds: how much money
 * does this house have, and what is it spoken for?
 */
export function FinanceOverviewPage() {
  const overview = useFinanceOverview()
  const refresh = useRefreshFinance()
  const [movement, setMovement] = useState<MovementKind | null>(null)
  const [allocateOpen, setAllocateOpen] = useState(false)
  const [potFormOpen, setPotFormOpen] = useState(false)

  const setup = useMutation({
    mutationFn: setupDefaultPots,
    onSuccess: (result) => {
      refresh()
      toast.success(`${result.created} pots ready to use.`)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  if (overview.isError) return <ErrorState onRetry={overview.refetch} />
  if (overview.isLoading || !overview.data) return <OverviewSkeleton />

  const { summary, thisMonth, pots, alerts, recentTransactions, reconciliation, needsSetup } =
    overview.data
  const mainPot = pots.find((p) => p.type === 'main')
  const otherPots = pots.filter((p) => p.type !== 'main' && p.status !== 'archived')

  return (
    <div className="space-y-6">
      {/* What the house holds */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MoneyStat
          label="Total house money"
          value={formatCurrency(summary.totalCash)}
          hint="Everything the house holds"
          icon={Wallet}
          large
        />
        <MoneyStat
          label="Free to use"
          value={formatCurrency(summary.unallocated)}
          hint="Not set aside for anything yet"
          icon={Sparkles}
          tone="positive"
        />
        <MoneyStat
          label="Set aside"
          value={formatCurrency(summary.allocated)}
          hint={`Across ${otherPots.length} pot${otherPots.length === 1 ? '' : 's'}`}
          icon={Lock}
          tone="reserved"
        />
        <MoneyStat
          label={`${monthLabel(overview.data.month)} cash flow`}
          value={`${thisMonth.netCashFlow >= 0 ? '+' : '−'}${formatCurrency(Math.abs(thisMonth.netCashFlow))}`}
          hint={`${formatCurrency(thisMonth.income)} in · ${formatCurrency(thisMonth.expenses)} out`}
          icon={TrendingUp}
          tone={thisMonth.netCashFlow >= 0 ? 'positive' : 'negative'}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MoneyStat
          label="Money in this month"
          value={formatCurrency(thisMonth.income)}
          icon={ArrowDownLeft}
          tone="positive"
        />
        <MoneyStat
          label="Spent this month"
          value={formatCurrency(thisMonth.expenses)}
          hint={
            thisMonth.ownerWithdrawals > 0
              ? `Plus ${formatCurrency(thisMonth.ownerWithdrawals)} withdrawn by you`
              : undefined
          }
          icon={ArrowUpRight}
          tone="negative"
        />
        <MoneyStat
          label="Owed to you"
          value={formatCurrency(summary.receivable)}
          hint="Tenants and others"
          icon={HandCoins}
          tone={summary.receivable > 0 ? 'attention' : 'neutral'}
        />
        <MoneyStat
          label="You owe"
          value={formatCurrency(summary.payable)}
          hint="Vendors and staff"
          icon={HandCoins}
          tone={summary.payable > 0 ? 'attention' : 'neutral'}
        />
      </div>

      {/* Quick actions */}
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setMovement('income')}>
          <ArrowDownLeft className="size-4" /> Money in
        </Button>
        <Button variant="outline" onClick={() => setMovement('expense')}>
          <ArrowUpRight className="size-4" /> Record a spend
        </Button>
        <Button variant="outline" onClick={() => setAllocateOpen(true)}>
          <ArrowLeftRight className="size-4" /> Set money aside
        </Button>
        <Button variant="outline" onClick={() => setMovement('withdrawal')}>
          <Wallet className="size-4" /> Take money out
        </Button>
      </div>

      {!reconciliation.balanced && (
        <Card className="border-destructive/50">
          <CardContent className="p-4 text-sm">
            <p className="font-semibold text-destructive">The books do not balance</p>
            <p className="mt-1 text-muted-foreground">
              The ledger shows {formatCurrency(reconciliation.totalCash)} but the pots hold{' '}
              {formatCurrency(reconciliation.potTotal)} — a difference of{' '}
              {formatCurrency(Math.abs(reconciliation.difference))}. Please report this.
            </p>
          </CardContent>
        </Card>
      )}

      {/* The Main Pot and what flows out of it */}
      <div className="grid items-start gap-4 lg:grid-cols-3">
        <Card className="border-primary/30 lg:col-span-1">
          <CardContent className="p-5">
            <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Wallet className="size-5" />
            </span>
            <p className="mt-3 text-sm font-semibold">{mainPot?.name ?? 'Main House Pot'}</p>
            <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums">
              {formatCurrency(mainPot?.available ?? 0)}
            </p>
            <p className="text-xs text-muted-foreground">free to use or set aside</p>

            <div className="mt-4 space-y-2 border-t border-border pt-4 text-sm">
              <Row label="Received all time" value={formatCurrency(summary.totalIncome)} />
              <Row label="Spent all time" value={formatCurrency(summary.totalExpenses)} />
              <Row
                label="Taken by you"
                value={formatCurrency(summary.totalOwnerWithdrawals)}
                muted
              />
            </div>

            <Button variant="outline" className="mt-4 w-full" onClick={() => setAllocateOpen(true)}>
              <ArrowLeftRight className="size-4" /> Set money aside
            </Button>
          </CardContent>
        </Card>

        <div className="lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Where the rest sits</h2>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/admin/finance/pots">See all pots</Link>
            </Button>
          </div>

          {otherPots.length === 0 ? (
            <EmptyState
              icon={PiggyBank}
              title="Nothing set aside yet"
              description="Pots are how you reserve money for electricity, repairs, tax or an emergency — so you always know what is genuinely free to spend."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  {needsSetup && (
                    <Button onClick={() => setup.mutate()} loading={setup.isPending}>
                      Use the suggested pots
                    </Button>
                  )}
                  <Button variant="outline" onClick={() => setPotFormOpen(true)}>
                    <Plus className="size-4" /> Create a pot
                  </Button>
                </div>
              }
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {otherPots.map((pot) => (
                <PotCard key={pot.id} pot={pot} />
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {/* This month, in words */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{monthLabel(overview.data.month)}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 pt-0 text-sm">
              <Row label="Started the month with" value={formatCurrency(thisMonth.openingBalance)} />
              <Row label="Money in" value={formatCurrency(thisMonth.income)} tone="positive" />
              <Row label="Spent on the house" value={formatCurrency(thisMonth.expenses)} tone="negative" />
              {thisMonth.ownerWithdrawals > 0 && (
                <Row
                  label="Taken by you"
                  value={formatCurrency(thisMonth.ownerWithdrawals)}
                  tone="negative"
                />
              )}
              <div className="border-t border-border pt-3">
                <Row
                  label="Ending with"
                  value={formatCurrency(thisMonth.closingBalance)}
                  strong
                />
              </div>
              {thisMonth.income > 0 && (
                <div>
                  <MoneyBar
                    value={thisMonth.expenses + thisMonth.ownerWithdrawals}
                    max={thisMonth.income}
                    barClassName="bg-warning"
                  />
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    You spent{' '}
                    {Math.round(
                      ((thisMonth.expenses + thisMonth.ownerWithdrawals) / thisMonth.income) * 100
                    )}
                    % of what came in.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Latest movements */}
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle className="text-base">Latest movements</CardTitle>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/admin/finance/transactions">See all</Link>
              </Button>
            </CardHeader>
            <CardContent className="pt-0">
              {recentTransactions.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  Nothing recorded yet.
                </p>
              ) : (
                <ul className="divide-y divide-border">
                  {recentTransactions.map((row) => (
                    <li key={row.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {row.description || row.categoryName || 'Movement'}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {formatDate(row.date)}
                          {row.tenantName ? ` · ${row.tenantName}` : ''}
                          {row.direction === 'internal' && row.fromPotName && row.toPotName
                            ? ` · ${row.fromPotName} → ${row.toPotName}`
                            : row.fromPotName
                              ? ` · ${row.fromPotName}`
                              : row.toPotName
                                ? ` · ${row.toPotName}`
                                : ''}
                        </p>
                      </div>
                      <AmountCell amount={row.amount} direction={row.direction} />
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <AlertsCard alerts={alerts} />

          {overview.data.upcomingPlanned.length > 0 && (
            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <CardTitle className="text-base">Coming up</CardTitle>
                <Button variant="ghost" size="sm" asChild>
                  <Link to="/admin/finance/planned">Plan</Link>
                </Button>
              </CardHeader>
              <CardContent className="space-y-2.5 pt-0">
                {overview.data.upcomingPlanned.slice(0, 5).map((plan) => (
                  <div key={plan.id} className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm">{plan.name}</p>
                      <p className="text-xs text-muted-foreground">{monthLabel(plan.dueMonth)}</p>
                    </div>
                    <Badge variant="info">{formatCurrency(plan.expectedAmount)}</Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      <MovementModal
        kind={movement ?? 'income'}
        open={movement !== null}
        onOpenChange={(open) => !open && setMovement(null)}
      />
      <AllocateModal open={allocateOpen} onOpenChange={setAllocateOpen} />
      <PotFormModal open={potFormOpen} onOpenChange={setPotFormOpen} />
    </div>
  )
}

function Row({
  label,
  value,
  tone,
  strong,
  muted,
}: {
  label: string
  value: string
  tone?: 'positive' | 'negative'
  strong?: boolean
  muted?: boolean
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className={cn('text-muted-foreground', strong && 'font-medium text-foreground')}>
        {label}
      </span>
      <span
        className={cn(
          'tabular-nums',
          strong ? 'text-base font-bold' : 'font-medium',
          tone === 'positive' && 'text-success',
          tone === 'negative' && 'text-destructive',
          muted && 'text-muted-foreground'
        )}
      >
        {value}
      </span>
    </div>
  )
}

function OverviewSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-[124px] rounded-lg" />
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-[112px] rounded-lg" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Skeleton className="h-[320px] rounded-lg" />
        <Skeleton className="h-[320px] rounded-lg lg:col-span-2" />
      </div>
    </div>
  )
}
