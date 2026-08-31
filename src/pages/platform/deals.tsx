import { useMemo, useState } from 'react'
import { CheckCircle2, Handshake, Pencil, Plus, RotateCcw, Send, Trash2 } from 'lucide-react'
import { PageContainer } from '@/components/layout/page-container'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { ReasonDialog } from '@/components/ui/reason-dialog'
import { ExportMenu } from '@/components/ui/export-menu'
import { exportFilename, isoDate, type ExportColumn } from '@/lib/export'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { ErrorState } from '@/pages/admin/components/admin-ui'
import {
  useDeals,
  useDeleteDeal,
  useOrgs,
  usePlans,
  useReopenDeal,
  useUpdateDeal,
} from '@/features/platform/queries'
import type { Deal, DealStatus } from '@/features/platform/types'
import { cn, formatCurrency, formatDate } from '@/lib/utils'
import { StatusPill } from './components/platform-ui'
import { DealFormModal } from './components/deal-form-modal'
import { AcceptDealModal } from './components/accept-deal-modal'

/** The pipeline, left to right. Accepted deals leave the board. */
const COLUMNS: { status: DealStatus; label: string; hint: string }[] = [
  { status: 'draft', label: 'Drafting', hint: 'Being put together' },
  { status: 'sent', label: 'With the customer', hint: 'Waiting on them' },
  { status: 'accepted', label: 'Closed won', hint: 'Live on these terms' },
  { status: 'declined', label: 'Closed lost', hint: 'Declined or expired' },
]

/**
 * Deals — where a price becomes an agreement.
 *
 * Laid out as a board because the useful question is "what stage is everything
 * at", not "what was created most recently".
 */
export function PlatformDealsPage() {
  const { data: deals, isLoading, isError, refetch } = useDeals()
  const { data: plans = [] } = usePlans()
  const { data: orgs = [] } = useOrgs()

  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<Deal | null>(null)
  const [accepting, setAccepting] = useState<Deal | null>(null)
  const [deleting, setDeleting] = useState<Deal | null>(null)
  const [reopening, setReopening] = useState<Deal | null>(null)

  const update = useUpdateDeal()
  const remove = useDeleteDeal(() => setDeleting(null))
  const reopen = useReopenDeal(() => setReopening(null))

  const columns = useMemo(() => {
    const grouped = new Map<DealStatus, Deal[]>(COLUMNS.map((c) => [c.status, []]))
    for (const deal of deals ?? []) {
      // Declined and expired share a column — both are simply closed lost.
      const key: DealStatus = deal.status === 'expired' ? 'declined' : deal.status
      grouped.get(key)?.push(deal)
    }
    return grouped
  }, [deals])

  const pipeline = (deals ?? [])
    .filter((d) => d.status === 'draft' || d.status === 'sent')
    .reduce((sum, d) => sum + (d.dealPrice ?? 0), 0)
  const won = (deals ?? [])
    .filter((d) => d.status === 'accepted')
    .reduce((sum, d) => sum + (d.dealPrice ?? 0), 0)

  return (
    <PageContainer
      title="Deals"
      description="Quotes, negotiations and the terms each customer was actually sold."
      actions={
        <div className="flex gap-2">
          <ExportMenu
            rows={deals ?? []}
            columns={DEAL_COLUMNS}
            meta={{ filename: exportFilename('tenantflow-deals'), title: 'Deals pipeline' }}
          />
          <Button size="sm" onClick={() => setCreating(true)}>
            <Plus /> New deal
          </Button>
        </div>
      }
    >
      {isError ? (
        <ErrorState onRetry={refetch} />
      ) : isLoading ? (
        <div className="grid gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-72 rounded-lg" />
          ))}
        </div>
      ) : (deals ?? []).length === 0 ? (
        <EmptyState
          icon={Handshake}
          title="No deals yet"
          description="Every enquiry from your website lands here as a draft. You can also start one by hand."
          action={
            <Button onClick={() => setCreating(true)}>
              <Plus /> New deal
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          <Card>
            <CardContent className="flex flex-wrap gap-6 p-4">
              <Stat label="Open pipeline" value={formatCurrency(pipeline)} />
              <Stat label="Closed won" value={formatCurrency(won)} />
              <Stat
                label="Open deals"
                value={String(
                  (deals ?? []).filter((d) => d.status === 'draft' || d.status === 'sent').length
                )}
              />
            </CardContent>
          </Card>

          <div className="grid items-start gap-4 lg:grid-cols-4">
            {COLUMNS.map((column) => {
              const items = columns.get(column.status) ?? []
              return (
                <div key={column.status} className="space-y-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-semibold">{column.label}</h2>
                      <p className="text-xs text-muted-foreground">{column.hint}</p>
                    </div>
                    <Badge variant="secondary">{items.length}</Badge>
                  </div>

                  <div className="space-y-2">
                    {items.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground">
                        Nothing here
                      </div>
                    ) : (
                      items.map((deal) => (
                        <DealCard
                          key={deal.id}
                          deal={deal}
                          onEdit={() => setEditing(deal)}
                          onSend={() =>
                            update.mutate({ id: deal.id, input: { status: 'sent' } })
                          }
                          onAccept={() => setAccepting(deal)}
                          onReopen={() => setReopening(deal)}
                          onDelete={() => setDeleting(deal)}
                        />
                      ))
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {creating && (
        <DealFormModal key="new-deal" open onOpenChange={setCreating} deal={null} plans={plans} orgs={orgs} />
      )}
      {editing && (
        <DealFormModal
          key={editing.id}
          open
          onOpenChange={(open) => !open && setEditing(null)}
          deal={editing}
          plans={plans}
          orgs={orgs}
        />
      )}
      {accepting && (
        <AcceptDealModal
          key={accepting.id}
          deal={accepting}
          onOpenChange={(open) => !open && setAccepting(null)}
        />
      )}

      <ReasonDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        onConfirm={(reason) => deleting && remove.mutate({ id: deleting.id, reason })}
        loading={remove.isPending}
        title="Delete this deal?"
        itemLabel={deleting ? `${deleting.code} — ${deleting.title}` : undefined}
        description="The quote and its terms are removed from the pipeline."
        consequences={
          deleting?.status === 'accepted'
            ? [
                'This deal provisioned a live account — the workspace and its subscription are left untouched.',
                'The record of what was agreed will be gone.',
              ]
            : undefined
        }
        actionLabel="Delete deal"
      />

      <ReasonDialog
        open={!!reopening}
        onOpenChange={(open) => !open && setReopening(null)}
        onConfirm={(reason) => reopening && reopen.mutate({ id: reopening.id, reason })}
        loading={reopen.isPending}
        variant="default"
        title="Reopen this accepted deal?"
        itemLabel={reopening ? `${reopening.code} — ${reopening.title}` : undefined}
        description="It goes back to Sent so the terms can be edited."
        consequences={[
          'The customer keeps their current plan and price until you accept it again.',
        ]}
        actionLabel="Reopen deal"
        reasonLabel="Why are the terms changing?"
      />
    </PageContainer>
  )
}

function DealCard({
  deal,
  onEdit,
  onSend,
  onAccept,
  onReopen,
  onDelete,
}: {
  deal: Deal
  onEdit: () => void
  onSend: () => void
  onAccept: () => void
  onReopen: () => void
  onDelete: () => void
}) {
  const expired =
    deal.validUntil && new Date(deal.validUntil).getTime() < Date.now() && deal.status !== 'accepted'
  const discount =
    deal.listPrice && deal.dealPrice !== undefined && deal.listPrice > 0
      ? Math.round(((deal.listPrice - deal.dealPrice) / deal.listPrice) * 100)
      : 0

  return (
    <Card className={cn('group', expired && 'border-warning/40')}>
      <CardContent className="space-y-2.5 p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{deal.title}</p>
            <p className="font-mono text-[11px] text-muted-foreground">{deal.code}</p>
          </div>
          <StatusPill status={expired ? 'expired' : deal.status} />
        </div>

        <p className="truncate text-xs text-muted-foreground">
          {deal.orgName || deal.prospect.business || deal.prospect.name || 'Unnamed prospect'}
          {deal.prospect.unitCount > 0 && ` · ${deal.prospect.unitCount} units`}
        </p>

        <div className="flex flex-wrap items-baseline gap-1.5">
          <span className="text-base font-bold tabular-nums">
            {formatCurrency(deal.dealPrice ?? 0)}
          </span>
          <span className="text-xs text-muted-foreground">
            /{deal.billingCycle === 'yearly' ? 'yr' : 'mo'}
          </span>
          {discount > 0 && (
            <Badge variant="success" className="text-[10px]">
              {discount}% off
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap gap-1">
          <Badge variant="outline" className="text-[10px]">
            {deal.planName}
          </Badge>
          {deal.extraFeatures.length > 0 && (
            <Badge variant="info" className="text-[10px]">
              +{deal.extraFeatures.length} modules
            </Badge>
          )}
          {deal.trialDays > 0 && (
            <Badge variant="secondary" className="text-[10px]">
              {deal.trialDays}d trial
            </Badge>
          )}
        </div>

        {deal.validUntil && deal.status !== 'accepted' && (
          <p className="text-[11px] text-muted-foreground">
            {expired ? 'Expired' : 'Valid until'} {formatDate(deal.validUntil)}
          </p>
        )}
        {deal.acceptedAt && (
          <p className="text-[11px] text-muted-foreground">
            Closed {formatDate(deal.acceptedAt)}
          </p>
        )}

        {deal.status === 'accepted' ? (
          <div className="flex flex-wrap gap-1 border-t border-border pt-2">
            <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={onReopen}>
              <RotateCcw /> Reopen
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="ml-auto size-7 text-muted-foreground hover:text-destructive"
              onClick={onDelete}
            >
              <Trash2 className="size-3.5" />
              <span className="sr-only">Delete</span>
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-1 border-t border-border pt-2">
            <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={onEdit}>
              <Pencil /> Edit
            </Button>
            {deal.status === 'draft' && (
              <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={onSend}>
                <Send /> Send
              </Button>
            )}
            {deal.isOpen && (
              <Button size="sm" className="h-7 px-2 text-xs" onClick={onAccept}>
                <CheckCircle2 /> Accept
              </Button>
            )}
            <Button
              size="icon"
              variant="ghost"
              className="ml-auto size-7 text-muted-foreground hover:text-destructive"
              onClick={onDelete}
            >
              <Trash2 className="size-3.5" />
              <span className="sr-only">Delete</span>
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

const DEAL_COLUMNS: ExportColumn<Deal>[] = [
  { header: 'Code', value: (d) => d.code },
  { header: 'Title', value: (d) => d.title, width: 30 },
  { header: 'Stage', value: (d) => d.status },
  { header: 'Customer', value: (d) => d.orgName || d.prospect.business || d.prospect.name, width: 24 },
  { header: 'Contact', value: (d) => d.prospect.name },
  { header: 'Email', value: (d) => d.prospect.email, width: 26 },
  { header: 'Phone', value: (d) => d.prospect.phone },
  { header: 'Units', value: (d) => d.prospect.unitCount, numeric: true },
  { header: 'Plan', value: (d) => d.planName ?? '' },
  { header: 'Cycle', value: (d) => d.billingCycle },
  { header: 'List price', value: (d) => d.listPrice ?? 0, numeric: true },
  { header: 'Deal price', value: (d) => d.dealPrice ?? 0, numeric: true },
  { header: 'Trial days', value: (d) => d.trialDays, numeric: true },
  { header: 'Valid until', value: (d) => isoDate(d.validUntil) },
  { header: 'Created', value: (d) => isoDate(d.createdAt) },
  { header: 'Accepted', value: (d) => isoDate(d.acceptedAt) },
]

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-lg font-bold tracking-tight tabular-nums">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  )
}
