import { useQuery } from '@tanstack/react-query'
import { ScrollText } from 'lucide-react'
import { PageContainer } from '@/components/layout/page-container'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { ExportMenu } from '@/components/ui/export-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { FeatureGate } from '@/features/entitlements/feature-gate'
import { api } from '@/lib/api-client'
import { exportFilename, isoDate, type ExportColumn } from '@/lib/export'
import { formatCurrency, formatDate, relativeTime } from '@/lib/utils'

interface ActivityEntry {
  id: string
  action: string
  at: string | null
  byName: string
  reason: string
  details: string
  receiptNo: string
  billType: string
  period: string
  amount: number
  tenantName: string
}

const ACTION_LABEL: Record<string, string> = {
  'marked-paid': 'Payment recorded',
  'marked-unpaid': 'Payment reversed',
  edited: 'Bill edited',
  created: 'Bill raised',
}

/**
 * Every correction made to a payment, with who made it and why.
 *
 * The data has always been recorded on each bill; there was simply nowhere to
 * read it, which made the audit trail a promise rather than a feature. Now it
 * has a page — and it exports, because the usual reason to want an audit trail
 * is to hand it to somebody else.
 */
export function AdminActivityPage() {
  return (
    <PageContainer
      title="Activity"
      description="Every correction made to a payment — who did it, when, and why."
    >
      <FeatureGate
        feature="AUDIT_LOG"
        title="The audit trail is not in your plan"
        description="See every payment correction and edit with its reason attached. Ask us to switch it on."
      >
        <ActivityBody />
      </FeatureGate>
    </PageContainer>
  )
}

function ActivityBody() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin-activity'],
    queryFn: async () =>
      (await api.get<{ entries: ActivityEntry[] }>('/admin/activity')).entries,
  })

  const entries = data ?? []

  if (isLoading) return <Skeleton className="h-96 rounded-lg" />

  if (entries.length === 0) {
    return (
      <EmptyState
        icon={ScrollText}
        title="Nothing recorded yet"
        description="When a payment is corrected or reversed, it appears here with the reason given."
      />
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {entries.length} correction{entries.length === 1 ? '' : 's'} on record.
        </p>
        <ExportMenu
          rows={entries}
          columns={ACTIVITY_COLUMNS}
          meta={{ filename: exportFilename('activity'), title: 'Payment corrections' }}
        />
      </div>

      <Card>
        <CardContent className="divide-y divide-border p-0">
          {entries.map((entry) => (
            <div key={entry.id} className="flex flex-wrap items-start gap-3 p-4">
              <Badge
                variant={entry.action === 'marked-unpaid' ? 'destructive' : 'secondary'}
                className="shrink-0"
              >
                {ACTION_LABEL[entry.action] ?? entry.action}
              </Badge>

              <div className="min-w-0 flex-1">
                <p className="text-sm">
                  <span className="font-medium">{entry.tenantName}</span>
                  {' — '}
                  {entry.billType} for {entry.period},{' '}
                  <span className="tabular-nums">{formatCurrency(entry.amount)}</span>
                </p>
                {entry.details && (
                  <p className="mt-0.5 text-xs text-muted-foreground">{entry.details}</p>
                )}
                {entry.reason && (
                  <p className="mt-1 text-xs">
                    <span className="text-muted-foreground">Reason: </span>
                    {entry.reason}
                  </p>
                )}
              </div>

              <div className="shrink-0 text-right">
                <p className="text-xs text-muted-foreground">{entry.byName || 'System'}</p>
                {entry.at && (
                  <p className="text-xs text-muted-foreground/70">{relativeTime(entry.at)}</p>
                )}
                <p className="font-mono text-[10px] text-muted-foreground/60">{entry.receiptNo}</p>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}

const ACTIVITY_COLUMNS: ExportColumn<ActivityEntry>[] = [
  { header: 'When', value: (e) => (e.at ? formatDate(e.at) : ''), width: 16 },
  { header: 'Date', value: (e) => isoDate(e.at) },
  { header: 'Action', value: (e) => ACTION_LABEL[e.action] ?? e.action, width: 20 },
  { header: 'Tenant', value: (e) => e.tenantName, width: 22 },
  { header: 'Receipt', value: (e) => e.receiptNo, width: 18 },
  { header: 'Type', value: (e) => e.billType },
  { header: 'Period', value: (e) => e.period },
  { header: 'Amount', value: (e) => e.amount, numeric: true },
  { header: 'By', value: (e) => e.byName, width: 20 },
  { header: 'Reason', value: (e) => e.reason, width: 40 },
  { header: 'Details', value: (e) => e.details, width: 40 },
]
