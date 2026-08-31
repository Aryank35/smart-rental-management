import { useState } from 'react'
import { ScrollText } from 'lucide-react'
import { PageContainer } from '@/components/layout/page-container'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { ExportMenu } from '@/components/ui/export-menu'
import { exportFilename, type ExportColumn } from '@/lib/export'
import type { AuditEntry } from '@/features/platform/types'
import { ErrorState } from '@/pages/admin/components/admin-ui'
import { useAudit } from '@/features/platform/queries'
import { formatDate, relativeTime } from '@/lib/utils'

const SCOPES: { key: string; label: string }[] = [
  { key: '', label: 'Everything' },
  { key: 'org', label: 'Customers' },
  { key: 'subscription', label: 'Subscriptions' },
  { key: 'plan', label: 'Plans' },
  { key: 'deal', label: 'Deals' },
  { key: 'invoice', label: 'Invoices' },
  { key: 'settings', label: 'Settings' },
]

/**
 * Everything done from this console, in order.
 *
 * The audit trail exists for the awkward conversation six months from now:
 * who changed this price, who suspended that account, and when.
 */
export function PlatformActivityPage() {
  const [scope, setScope] = useState('')
  const { data: logs, isLoading, isError, refetch } = useAudit({ action: scope || undefined })

  const grouped = groupByDay(logs ?? [])

  return (
    <PageContainer
      title="Activity log"
      description="Every change made to a customer, a plan or a price — with who made it."
      actions={
        <ExportMenu
          rows={logs ?? []}
          columns={AUDIT_COLUMNS}
          meta={{ filename: exportFilename('tenantflow-activity'), title: 'Activity log' }}
        />
      }
    >
      {isError ? (
        <ErrorState onRetry={refetch} />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {SCOPES.map((s) => (
              <Button
                key={s.key}
                size="sm"
                variant={scope === s.key ? 'default' : 'outline'}
                onClick={() => setScope(s.key)}
              >
                {s.label}
              </Button>
            ))}
          </div>

          {isLoading ? (
            <Skeleton className="h-96 rounded-lg" />
          ) : (logs ?? []).length === 0 ? (
            <EmptyState
              icon={ScrollText}
              title="Nothing recorded yet"
              description="Provisioning, suspensions, price changes and accepted deals all land here."
            />
          ) : (
            <div className="space-y-5">
              {grouped.map(([day, entries]) => (
                <div key={day}>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {day}
                  </p>
                  <Card>
                    <CardContent className="divide-y divide-border p-0">
                      {entries.map((entry) => (
                        <div key={entry.id} className="flex items-start gap-3 p-3.5">
                          <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm leading-snug">{entry.summary || entry.action}</p>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {entry.actorName || 'System'} · {relativeTime(entry.at)}
                            </p>
                          </div>
                          <Badge variant="outline" className="shrink-0 font-mono text-[10px]">
                            {entry.action}
                          </Badge>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </PageContainer>
  )
}

const AUDIT_COLUMNS: ExportColumn<AuditEntry>[] = [
  { header: 'When', value: (l) => l.at },
  { header: 'Action', value: (l) => l.action, width: 22 },
  { header: 'By', value: (l) => l.actorName, width: 20 },
  { header: 'Target', value: (l) => l.targetLabel, width: 24 },
  { header: 'Summary', value: (l) => l.summary, width: 60 },
]

/** Group entries under a date heading, newest day first. */
function groupByDay<T extends { at: string }>(entries: T[]): [string, T[]][] {
  const map = new Map<string, T[]>()
  for (const entry of entries) {
    const key = formatDate(entry.at)
    const bucket = map.get(key)
    if (bucket) bucket.push(entry)
    else map.set(key, [entry])
  }
  return [...map.entries()]
}
