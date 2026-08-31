import { useMemo } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Building2, ChevronRight, Plus, Search } from 'lucide-react'
import { PageContainer } from '@/components/layout/page-container'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Input } from '@/components/ui/input'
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
import { ExportMenu } from '@/components/ui/export-menu'
import { exportFilename, isoDate, type ExportColumn } from '@/lib/export'
import type { OrgRow } from '@/features/platform/types'
import { ErrorState } from '@/pages/admin/components/admin-ui'
import { useOrgs, usePlans } from '@/features/platform/queries'
import { formatCurrency, formatDate } from '@/lib/utils'
import { StatusPill } from './components/platform-ui'
import { OwnerFormModal } from './components/owner-form-modal'

type Filter = 'all' | 'active' | 'trialing' | 'past_due' | 'suspended'

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'active', label: 'Paying' },
  { key: 'trialing', label: 'Trials' },
  { key: 'past_due', label: 'Past due' },
  { key: 'suspended', label: 'Suspended' },
]

/**
 * Every workspace you sell, and the door into each one.
 *
 * The row is deliberately dense — plan, status, money and portfolio size on one
 * line — because the question this page answers is usually "who is worth what,
 * and who needs attention".
 */
export function PlatformCustomersPage() {
  const { data: orgs, isLoading, isError, refetch } = useOrgs()
  const { data: plans = [] } = usePlans()
  const navigate = useNavigate()

  // Search and filter live in the URL so that coming back from a customer
  // returns you to the list you were actually looking at.
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const filter = (params.get('filter') as Filter) ?? 'all'
  const creating = params.get('new') === '1'

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }
  const setQuery = (value: string) => setParam('q', value || null)
  const setFilter = (value: Filter) => setParam('filter', value === 'all' ? null : value)
  const setCreating = (open: boolean) => setParam('new', open ? '1' : null)

  /** Open a customer, carrying the current list state so Back can restore it. */
  const openOrg = (orgId: string) => {
    const carry = new URLSearchParams()
    if (query) carry.set('q', query)
    if (filter !== 'all') carry.set('filter', filter)
    navigate({
      pathname: `/platform/customers/${orgId}`,
      search: carry.toString() ? `?${carry}` : '',
    })
  }

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return (orgs ?? []).filter((org) => {
      if (filter === 'suspended' && org.status !== 'suspended') return false
      if (filter !== 'all' && filter !== 'suspended' && org.subscriptionStatus !== filter) {
        return false
      }
      if (!needle) return true
      return [org.name, org.ownerName, org.ownerEmail, org.ownerPhone, org.planName]
        .join(' ')
        .toLowerCase()
        .includes(needle)
    })
  }, [orgs, query, filter])

  const totals = useMemo(
    () => ({
      mrr: rows.reduce((sum, o) => sum + o.mrr, 0),
      units: rows.reduce((sum, o) => sum + o.units, 0),
      tenants: rows.reduce((sum, o) => sum + o.tenants, 0),
    }),
    [rows]
  )

  return (
    <PageContainer
      title="Customers"
      description="Every owner workspace on the platform, and what each one is worth."
      actions={
        <div className="flex gap-2">
          <ExportMenu
            rows={rows}
            columns={CUSTOMER_COLUMNS}
            meta={{
              filename: exportFilename('tenantflow-customers'),
              title: 'Customers',
              subtitle:
                filter === 'all' && !query
                  ? undefined
                  : `Filtered${query ? ` by "${query}"` : ''}${filter !== 'all' ? ` · ${filter}` : ''}`,
            }}
          />
          <Button size="sm" onClick={() => setCreating(true)}>
            <Plus /> Add owner
          </Button>
        </div>
      }
    >
      {isError ? (
        <ErrorState onRetry={refetch} />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Input
              leadingIcon={<Search />}
              placeholder="Search by workspace, owner or plan…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="sm:max-w-sm"
            />
            <div className="flex flex-wrap gap-1.5">
              {FILTERS.map((f) => (
                <Button
                  key={f.key}
                  size="sm"
                  variant={filter === f.key ? 'default' : 'outline'}
                  onClick={() => setFilter(f.key)}
                >
                  {f.label}
                </Button>
              ))}
            </div>
          </div>

          {rows.length > 0 && (
            <Card>
              <CardContent className="flex flex-wrap gap-6 p-4">
                <Summary label="Workspaces shown" value={String(rows.length)} />
                <Summary label="Combined MRR" value={formatCurrency(totals.mrr)} />
                <Summary label="Units managed" value={String(totals.units)} />
                <Summary label="Tenants served" value={String(totals.tenants)} />
              </CardContent>
            </Card>
          )}

          {isLoading ? (
            <Skeleton className="h-80 rounded-lg" />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={Building2}
              title={query || filter !== 'all' ? 'Nothing matches' : 'No customers yet'}
              description={
                query || filter !== 'all'
                  ? 'Try a different search or filter.'
                  : 'Provision your first owner — their workspace, login and plan are created together.'
              }
              action={
                !query && filter === 'all' ? (
                  <Button onClick={() => setCreating(true)}>
                    <Plus /> Add owner
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <TableWrapper>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Workspace</TableHead>
                    <TableHead>Plan</TableHead>
                    <TableHead>Portfolio</TableHead>
                    <TableHead className="text-right">MRR</TableHead>
                    <TableHead className="text-right">Since</TableHead>
                    <TableHead className="w-16" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((org) => (
                    <TableRow
                      key={org.id}
                      className="cursor-pointer"
                      onClick={() => openOrg(org.id)}
                    >
                      <TableCell>
                        <p className="font-medium">{org.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {org.ownerName}
                          {org.ownerEmail ? ` · ${org.ownerEmail}` : ''}
                        </p>
                        {org.tags.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {org.tags.map((tag) => (
                              <Badge key={tag} variant="outline" className="text-[10px]">
                                {tag}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="secondary">{org.planName}</Badge>
                          <StatusPill
                            status={
                              org.status === 'suspended' ? 'suspended' : org.subscriptionStatus
                            }
                          />
                        </div>
                        {org.subscriptionStatus === 'trialing' && org.trialEndsAt && (
                          <p className="mt-1 text-xs text-muted-foreground">
                            Trial ends {formatDate(org.trialEndsAt)}
                          </p>
                        )}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {org.units} units · {org.tenants} tenants
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {org.mrr > 0 ? formatCurrency(org.mrr) : '—'}
                        <span className="block text-xs font-normal text-muted-foreground">
                          {org.billingCycle === 'yearly' ? 'billed yearly' : 'billed monthly'}
                        </span>
                      </TableCell>
                      <TableCell className="text-right text-sm text-muted-foreground">
                        {formatDate(org.onboardedAt)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" variant="ghost" asChild>
                          <Link
                            to={`/platform/customers/${org.id}`}
                            onClick={(e) => e.stopPropagation()}
                          >
                            Manage <ChevronRight />
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableWrapper>
          )}
        </div>
      )}

      <OwnerFormModal open={creating} onOpenChange={setCreating} plans={plans} />
    </PageContainer>
  )
}

const CUSTOMER_COLUMNS: ExportColumn<OrgRow>[] = [
  { header: 'Workspace', value: (o) => o.name, width: 26 },
  { header: 'Owner', value: (o) => o.ownerName, width: 22 },
  { header: 'Email', value: (o) => o.ownerEmail, width: 28 },
  { header: 'Phone', value: (o) => o.ownerPhone },
  { header: 'Plan', value: (o) => o.planName },
  { header: 'Subscription', value: (o) => o.subscriptionStatus },
  { header: 'Workspace status', value: (o) => o.status },
  { header: 'Cycle', value: (o) => o.billingCycle },
  { header: 'MRR', value: (o) => o.mrr, numeric: true },
  { header: 'Units', value: (o) => o.units, numeric: true },
  { header: 'Tenants', value: (o) => o.tenants, numeric: true },
  { header: 'Trial ends', value: (o) => isoDate(o.trialEndsAt) },
  { header: 'Onboarded', value: (o) => isoDate(o.onboardedAt) },
  { header: 'Tags', value: (o) => o.tags.join(', ') },
]

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-lg font-bold tracking-tight tabular-nums">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  )
}
