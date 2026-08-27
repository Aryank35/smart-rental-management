import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { ArrowLeftRight, Archive, PiggyBank, Plus, Wallet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { setupDefaultPots } from '@/features/finance/api'
import { usePots, useRefreshFinance } from '@/features/finance/queries'
import type { Pot } from '@/features/finance/types'
import { accentOf, potIcon } from '@/features/finance/utils'
import { toast } from '@/hooks/use-toast'
import { cn, formatCurrency } from '@/lib/utils'
import { ErrorState } from '../components/admin-ui'
import { AllocateModal } from './components/allocate-modal'
import { MoneyBar, PotCard } from './components/finance-ui'
import { MovementModal } from './components/movement-modal'
import { PotDetailDrawer } from './components/pot-detail-drawer'
import { PotFormModal } from './components/pot-form-modal'

/**
 * The pots board — the house's money laid out as containers rather than rows.
 *
 * The Main Pot sits above the rest because that is what the money actually
 * does: it lands there and is shared out from there.
 */
export function FinancePotsPage() {
  const pots = usePots()
  const refresh = useRefreshFinance()

  const [openPotId, setOpenPotId] = useState<string | null>(null)
  const [editing, setEditing] = useState<Pot | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [allocateTo, setAllocateTo] = useState<string | undefined>()
  const [allocateOpen, setAllocateOpen] = useState(false)
  const [spendFrom, setSpendFrom] = useState<string | undefined>()
  const [showArchived, setShowArchived] = useState(false)

  const setup = useMutation({
    mutationFn: setupDefaultPots,
    onSuccess: (result) => {
      refresh()
      toast.success(`${result.created} pots ready to use.`)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  if (pots.isError) return <ErrorState onRetry={pots.refetch} />
  if (pots.isLoading || !pots.data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-[180px] rounded-lg" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[190px] rounded-lg" />
          ))}
        </div>
      </div>
    )
  }

  const main = pots.data.find((p) => p.type === 'main')
  const rest = pots.data.filter((p) => p.type !== 'main')
  const active = rest.filter((p) => p.status !== 'archived')
  const archived = rest.filter((p) => p.status === 'archived')
  const setAside = active.reduce((sum, p) => sum + Math.max(p.available, 0), 0)
  const houseTotal = (main?.available ?? 0) + setAside

  const openEdit = (pot: Pot) => {
    setEditing(pot)
    setFormOpen(true)
    setOpenPotId(null)
  }

  return (
    <div className="space-y-6">
      {/* The Main Pot, and what has flowed out of it */}
      <Card className="border-primary/30">
        <CardContent className="p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <span className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Wallet className="size-6" />
              </span>
              <div>
                <p className="text-sm font-semibold">{main?.name ?? 'Main House Pot'}</p>
                <p className="text-3xl font-bold tracking-tight tabular-nums">
                  {formatCurrency(main?.available ?? 0)}
                </p>
                <p className="text-xs text-muted-foreground">free to use or set aside</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setAllocateTo(undefined)
                  setAllocateOpen(true)
                }}
              >
                <ArrowLeftRight className="size-4" /> Set money aside
              </Button>
              <Button
                onClick={() => {
                  setEditing(null)
                  setFormOpen(true)
                }}
              >
                <Plus className="size-4" /> New pot
              </Button>
            </div>
          </div>

          {houseTotal > 0 && (
            <div className="mt-5">
              <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted">
                {main && main.available > 0 && (
                  <div
                    className="bg-primary transition-[width] duration-500"
                    style={{ width: `${(main.available / houseTotal) * 100}%` }}
                    title={`${main.name}: ${formatCurrency(main.available)}`}
                  />
                )}
                {active
                  .filter((p) => p.available > 0)
                  .map((pot) => (
                    <div
                      key={pot.id}
                      className={cn('transition-[width] duration-500', accentOf(pot.color).bar)}
                      style={{ width: `${(pot.available / houseTotal) * 100}%` }}
                      title={`${pot.name}: ${formatCurrency(pot.available)}`}
                    />
                  ))}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                {formatCurrency(houseTotal)} in the house ·{' '}
                {formatCurrency(main?.available ?? 0)} free · {formatCurrency(setAside)} set aside
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* The pots themselves */}
      {active.length === 0 ? (
        <EmptyState
          icon={PiggyBank}
          title="No pots yet"
          description="A pot reserves money for one purpose — electricity, repairs, property tax, an emergency — so what is left over is genuinely free to spend."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button onClick={() => setup.mutate()} loading={setup.isPending}>
                Use the suggested pots
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setEditing(null)
                  setFormOpen(true)
                }}
              >
                <Plus className="size-4" /> Create my own
              </Button>
            </div>
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {active.map((pot) => (
            <PotCard key={pot.id} pot={pot} onClick={() => setOpenPotId(pot.id)} />
          ))}
        </div>
      )}

      {/* Archived pots stay readable — past months have to explain themselves. */}
      {archived.length > 0 && (
        <div>
          <Button variant="ghost" size="sm" onClick={() => setShowArchived((v) => !v)}>
            <Archive className="size-4" />
            {showArchived ? 'Hide' : 'Show'} archived ({archived.length})
          </Button>
          {showArchived && (
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {archived.map((pot) => (
                <PotCard
                  key={pot.id}
                  pot={pot}
                  onClick={() => setOpenPotId(pot.id)}
                  className="opacity-70"
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* How the money divides, in one list */}
      {active.length > 0 && (
        <Card>
          <CardContent className="space-y-3 p-4">
            <p className="text-sm font-semibold">How the money divides</p>
            {[...(main ? [main] : []), ...active]
              .filter((pot) => pot.available > 0)
              .map((pot) => {
                const Icon = potIcon(pot.icon)
                const share = houseTotal > 0 ? (pot.available / houseTotal) * 100 : 0
                return (
                  <div key={pot.id} className="flex items-center gap-3">
                    <span
                      className={cn(
                        'flex size-7 shrink-0 items-center justify-center rounded-md',
                        accentOf(pot.color).chip
                      )}
                    >
                      <Icon className="size-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="truncate text-sm">{pot.name}</span>
                        <span className="shrink-0 text-sm font-medium tabular-nums">
                          {formatCurrency(pot.available)}{' '}
                          <span className="text-xs text-muted-foreground">
                            {Math.round(share)}%
                          </span>
                        </span>
                      </div>
                      <MoneyBar
                        value={share}
                        max={100}
                        className="mt-1 h-1.5"
                        barClassName={accentOf(pot.color).bar}
                      />
                    </div>
                  </div>
                )
              })}
          </CardContent>
        </Card>
      )}

      <PotDetailDrawer
        potId={openPotId}
        onOpenChange={(open) => !open && setOpenPotId(null)}
        onEdit={openEdit}
        onSpend={(pot) => {
          setSpendFrom(pot.id)
          setOpenPotId(null)
        }}
        onAllocate={(pot) => {
          setAllocateTo(pot.id)
          setAllocateOpen(true)
          setOpenPotId(null)
        }}
      />

      <PotFormModal
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open)
          if (!open) setEditing(null)
        }}
        editing={editing}
      />

      <AllocateModal
        open={allocateOpen}
        onOpenChange={(open) => {
          setAllocateOpen(open)
          if (!open) setAllocateTo(undefined)
        }}
        defaultToPotId={allocateTo}
      />

      <MovementModal
        kind="expense"
        open={!!spendFrom}
        onOpenChange={(open) => !open && setSpendFrom(undefined)}
        defaultPotId={spendFrom}
      />
    </div>
  )
}
