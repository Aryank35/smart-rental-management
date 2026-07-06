import { CalendarDays, HandCoins, Users } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { PageContainer } from '@/components/layout/page-container'
import { Skeleton } from '@/components/ui/skeleton'
import { useTenantCollections } from '@/features/tenant/queries'
import type { CollectionCategory, TenantCollection } from '@/features/tenant/types'
import { cn, formatCurrency, formatDate } from '@/lib/utils'

const CATEGORY_LABELS: Record<CollectionCategory, string> = {
  festival: 'Festival',
  puja: 'Puja',
  party: 'Party',
  purchase: 'Purchase',
  maintenance: 'Maintenance',
  welfare: 'Welfare',
  other: 'Other',
}

export function TenantCollectionsPage() {
  const collections = useTenantCollections()

  return (
    <PageContainer
      title="Collections"
      description="Contributions for community events, celebrations, and shared expenses."
    >
      {collections.isError ? (
        <Alert variant="destructive">
          <AlertTitle>Couldn't load collections</AlertTitle>
          <AlertDescription className="flex items-center justify-between gap-4">
            Please try again in a moment.
            <Button size="sm" variant="outline" onClick={() => collections.refetch()}>
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      ) : collections.isLoading || !collections.data ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 2 }).map((_, i) => (
            <Skeleton key={i} className="h-[220px] rounded-lg" />
          ))}
        </div>
      ) : collections.data.length === 0 ? (
        <EmptyState
          icon={HandCoins}
          title="No collections yet"
          description="When your owner starts a collection for an event or a shared purchase, it'll appear here."
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {collections.data.map((c) => (
            <CollectionCard key={c.id} collection={c} />
          ))}
        </div>
      )}
    </PageContainer>
  )
}

function CollectionCard({ collection: c }: { collection: TenantCollection }) {
  const hasTarget = c.expectedTotal > 0
  const pct = hasTarget ? Math.min(100, Math.round((c.collectedTotal / c.expectedTotal) * 100)) : 0

  return (
    <Card>
      <CardContent className="flex h-full flex-col gap-4 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-semibold">{c.title}</h3>
            <Badge variant="secondary" className="mt-1">
              {CATEGORY_LABELS[c.category]}
            </Badge>
          </div>
          {c.status !== 'open' && (
            <Badge variant={c.status === 'cancelled' ? 'destructive' : 'secondary'}>
              {c.status === 'cancelled' ? 'Cancelled' : 'Closed'}
            </Badge>
          )}
        </div>

        {c.description && <p className="text-sm text-muted-foreground">{c.description}</p>}

        <YourContribution collection={c} />

        {/* Overall progress */}
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-2 text-sm">
            <span className="font-semibold tabular-nums">{formatCurrency(c.collectedTotal)}</span>
            <span className="text-xs text-muted-foreground">
              {hasTarget ? `of ${formatCurrency(c.expectedTotal)} · ${pct}%` : 'collected so far'}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-secondary">
            <div
              className={cn(
                'h-full rounded-full',
                hasTarget && c.collectedTotal >= c.expectedTotal ? 'bg-success' : 'bg-primary'
              )}
              style={{ width: `${hasTarget ? pct : c.collectedTotal > 0 ? 100 : 0}%` }}
            />
          </div>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Users className="size-3.5" />
            {c.paidCount}/{c.participantCount} contributed
          </p>
        </div>

        {/* Shared contributor list (only when the owner allows it) */}
        {c.entries && c.entries.length > 0 && (
          <div className="space-y-1.5 border-t border-border pt-3">
            <p className="text-xs font-medium text-muted-foreground">Contributors</p>
            {c.entries.map((e) => (
              <div key={e.id} className="flex items-center justify-between gap-2 text-sm">
                <span className={cn('min-w-0 truncate', e.isMe && 'font-medium')}>
                  {e.name}
                  {e.isMe && ' (You)'}
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className="tabular-nums text-muted-foreground">
                    {e.status === 'paid'
                      ? formatCurrency(e.paidAmount)
                      : e.expectedAmount > 0
                        ? formatCurrency(e.expectedAmount)
                        : '—'}
                  </span>
                  <Badge variant={e.status === 'paid' ? 'success' : 'warning'}>
                    {e.status === 'paid' ? 'Paid' : 'Pending'}
                  </Badge>
                </span>
              </div>
            ))}
          </div>
        )}

        {c.dueDate && (
          <p className="mt-auto flex items-center gap-1.5 pt-1 text-xs text-muted-foreground">
            <CalendarDays className="size-3.5" /> Collect by {formatDate(c.dueDate)}
          </p>
        )}
      </CardContent>
    </Card>
  )
}

function YourContribution({ collection: c }: { collection: TenantCollection }) {
  const mine = c.myContribution
  const paid = mine?.status === 'paid'

  let heading: string
  let sub: string
  if (paid) {
    heading = `You contributed ${formatCurrency(mine!.paidAmount)}`
    sub = mine!.paidOn
      ? `Recorded ${formatDate(mine!.paidOn)}${mine!.method ? ` · ${mine!.method}` : ''}`
      : 'Thank you!'
  } else if (mine && mine.expectedAmount > 0) {
    heading = `Please contribute ${formatCurrency(mine.expectedAmount)}`
    sub = 'Your manager will record it once received.'
  } else {
    heading = 'Contribute any amount you’re comfortable with'
    sub = 'Your manager will record it once received.'
  }

  return (
    <div
      className={cn(
        'rounded-lg border p-3',
        paid ? 'border-success/30 bg-success/[0.06]' : 'border-warning/30 bg-warning/[0.06]'
      )}
    >
      <p className={cn('text-sm font-semibold', paid ? 'text-success' : 'text-warning')}>
        {heading}
      </p>
      <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>
    </div>
  )
}
