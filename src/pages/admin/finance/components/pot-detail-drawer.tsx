import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Archive, ArrowLeftRight, ArrowUpRight, Pencil, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ConfirmDeleteModal } from '@/components/ui/confirm-delete'
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer'
import { Skeleton } from '@/components/ui/skeleton'
import { deletePot, updatePot } from '@/features/finance/api'
import { usePot, useRefreshFinance } from '@/features/finance/queries'
import type { Pot } from '@/features/finance/types'
import {
  accentOf,
  potFillLevel,
  potIcon,
  potStatusBadge,
  potTypeLabels,
} from '@/features/finance/utils'
import { toast } from '@/hooks/use-toast'
import { cn, formatCurrency, formatDate } from '@/lib/utils'
import { AmountCell } from './finance-ui'

/**
 * One pot in detail: what it holds, what has gone through it, and what can be
 * done with it.
 *
 * A pot that has seen money is archived rather than deleted — past months have
 * to keep explaining themselves.
 */
export function PotDetailDrawer({
  potId,
  onOpenChange,
  onEdit,
  onSpend,
  onAllocate,
}: {
  potId: string | null
  onOpenChange: (open: boolean) => void
  onEdit: (pot: Pot) => void
  onSpend: (pot: Pot) => void
  onAllocate: (pot: Pot) => void
}) {
  const detail = usePot(potId)
  const refresh = useRefreshFinance()
  const [confirmOpen, setConfirmOpen] = useState(false)

  const archive = useMutation({
    mutationFn: (id: string) => updatePot(id, { status: 'archived' }),
    onSuccess: () => {
      refresh()
      toast.success('Pot archived. Its history stays on file.')
      onOpenChange(false)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const remove = useMutation({
    mutationFn: (id: string) => deletePot(id),
    onSuccess: () => {
      refresh()
      toast.success('Pot removed.')
      setConfirmOpen(false)
      onOpenChange(false)
    },
    onError: (err: Error) => {
      toast.error(err.message)
      setConfirmOpen(false)
    },
  })

  const pot = detail.data
  const Icon = potIcon(pot?.icon ?? 'Wallet')
  const accent = accentOf(pot?.color ?? 'primary')
  const savings = pot?.type === 'savings' && pot.targetAmount > 0
  const level = pot ? potFillLevel(pot) : 0
  const untouched = !!pot && pot.transactions.length === 0

  return (
    <>
      <Drawer open={!!potId} onOpenChange={onOpenChange}>
        <DrawerContent side="right" className="w-full overflow-y-auto sm:max-w-md">
          {detail.isLoading || !pot ? (
            <div className="space-y-3">
              <Skeleton className="h-20 rounded-lg" />
              <Skeleton className="h-32 rounded-lg" />
              <Skeleton className="h-48 rounded-lg" />
            </div>
          ) : (
            <>
              <DrawerHeader>
                <div className="flex items-center gap-3">
                  <span
                    className={cn('flex size-10 items-center justify-center rounded-lg', accent.chip)}
                  >
                    <Icon className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <DrawerTitle className="truncate">{pot.name}</DrawerTitle>
                    <DrawerDescription>
                      {potTypeLabels[pot.type]}
                      {pot.status !== 'active' && ` · ${potStatusBadge(pot.status).label}`}
                    </DrawerDescription>
                  </div>
                </div>
                {pot.description && (
                  <p className="pt-1 text-sm text-muted-foreground">{pot.description}</p>
                )}
              </DrawerHeader>

              {/* The same pot the card showed, opened — so it is drawn the same
                  way: money filling the box from the bottom to its real level. */}
              <div className="relative overflow-hidden rounded-lg rounded-b-[1.75rem] border border-border">
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0 bottom-0 transition-[height] duration-700 ease-out"
                  style={{ height: `${level}%` }}
                >
                  <div
                    className={cn(
                      'absolute inset-x-0 top-0 h-0.5',
                      pot.overspent ? 'bg-destructive/60' : accent.line
                    )}
                  />
                  <div
                    className={cn('size-full', pot.overspent ? 'bg-destructive/10' : accent.fill)}
                  />
                </div>

                <div className="relative p-4">
                  <p className="text-xs text-muted-foreground">
                    {savings ? 'Saved so far' : 'Left to spend'}
                  </p>
                  <p
                    className={cn(
                      'text-2xl font-bold tabular-nums',
                      pot.overspent && 'text-destructive'
                    )}
                  >
                    {formatCurrency(pot.available)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {pot.allocated > 0 || pot.targetAmount > 0
                      ? `${Math.round(level)}% full`
                      : 'Nothing in here yet'}
                  </p>
                  <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                    <Figure label="Put in" value={formatCurrency(pot.allocated)} />
                    <Figure label="Spent" value={formatCurrency(pot.spent)} />
                    <Figure
                      label={savings ? 'Target' : 'Share of house'}
                      value={savings ? formatCurrency(pot.targetAmount) : `${pot.share}%`}
                    />
                  </dl>
                  {pot.targetDate && (
                    <p className="mt-3 text-xs text-muted-foreground">
                      Needed by {formatDate(pot.targetDate)}
                    </p>
                  )}
                  {pot.overspent && (
                    <p className="mt-3 rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
                      This pot has been spent past what was put into it.
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" size="sm" onClick={() => onAllocate(pot)}>
                  <ArrowLeftRight className="size-4" /> Add money
                </Button>
                <Button variant="outline" size="sm" onClick={() => onSpend(pot)}>
                  <ArrowUpRight className="size-4" /> Spend
                </Button>
                <Button variant="outline" size="sm" onClick={() => onEdit(pot)}>
                  <Pencil className="size-4" /> Edit
                </Button>
                {pot.isSystemPot ? (
                  <Button variant="outline" size="sm" disabled>
                    <Archive className="size-4" /> Always on
                  </Button>
                ) : untouched ? (
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-destructive"
                    onClick={() => setConfirmOpen(true)}
                  >
                    <Trash2 className="size-4" /> Delete
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    loading={archive.isPending}
                    disabled={pot.status === 'archived'}
                    onClick={() => archive.mutate(pot.id)}
                  >
                    <Archive className="size-4" /> Archive
                  </Button>
                )}
              </div>

              <div>
                <p className="mb-2 text-sm font-semibold">Movement history</p>
                {pot.transactions.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border py-6 text-center text-sm text-muted-foreground">
                    Nothing has gone through this pot yet.
                  </p>
                ) : (
                  <ul className="divide-y divide-border">
                    {pot.transactions.map((row) => {
                      // Read the row from this pot's point of view: money that
                      // arrived here is "in", even on an internal transfer.
                      const inbound = row.toPotId === pot.id
                      return (
                        <li key={row.id} className="flex items-center justify-between gap-3 py-2.5">
                          <div className="min-w-0">
                            <p className="truncate text-sm">
                              {row.description || row.categoryName || 'Movement'}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              {formatDate(row.date)}
                              {row.direction === 'internal' &&
                                ` · ${inbound ? `from ${row.fromPotName}` : `to ${row.toPotName}`}`}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            {row.status === 'voided' && <Badge variant="secondary">Reversed</Badge>}
                            <AmountCell
                              amount={row.amount}
                              direction={inbound ? 'in' : 'out'}
                              voided={row.status === 'voided'}
                            />
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            </>
          )}
        </DrawerContent>
      </Drawer>

      <ConfirmDeleteModal
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        onConfirm={() => pot && remove.mutate(pot.id)}
        loading={remove.isPending}
        title="Delete this pot?"
        itemLabel={pot?.name}
        description="This pot has never held money, so nothing is lost. Pots with history are archived instead."
      />
    </>
  )
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-muted/50 p-2">
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      <dd className="text-sm font-semibold tabular-nums">{value}</dd>
    </div>
  )
}
