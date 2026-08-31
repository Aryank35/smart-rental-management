import { Link } from 'react-router-dom'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  AlertTriangle,
  Building2,
  Handshake,
  IndianRupee,
  Repeat,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react'
import { PageContainer } from '@/components/layout/page-container'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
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
import { ErrorState } from '@/pages/admin/components/admin-ui'
import { useOverview } from '@/features/platform/queries'
import { formatCurrency, relativeTime } from '@/lib/utils'
import { ChartTooltip, chartCursor, legendProps } from '@/lib/chart'
import { Metric, Panel, StatusPill, compactMoney } from './components/platform-ui'

/** Accent tokens a plan can carry, resolved to a chart-safe colour. */
const ACCENT_FILL: Record<string, string> = {
  primary: 'hsl(var(--primary))',
  info: 'hsl(var(--info))',
  success: 'hsl(var(--success))',
  warning: 'hsl(var(--warning))',
  destructive: 'hsl(var(--destructive))',
}

export function PlatformOverviewPage() {
  const { data, isLoading, isError, refetch } = useOverview()

  return (
    <PageContainer
      title="Platform overview"
      description="Recurring revenue, customers and pipeline across every workspace you sell."
      actions={
        <Button asChild size="sm">
          <Link to="/platform/customers">Add an owner</Link>
        </Button>
      }
    >
      {isError ? (
        <ErrorState onRetry={refetch} />
      ) : isLoading || !data ? (
        <OverviewSkeleton />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Metric
              label="Monthly recurring revenue"
              value={formatCurrency(data.stats.mrr)}
              hint={`${formatCurrency(data.stats.arr)} annualised`}
              icon={Repeat}
              tone="success"
            />
            <Metric
              label="Paying customers"
              value={data.stats.customers}
              hint={`${data.stats.trials} on trial · ${formatCurrency(data.stats.arpu)} average`}
              icon={Building2}
            />
            <Metric
              label="Open pipeline"
              value={formatCurrency(data.stats.pipelineValue)}
              hint={`${data.stats.openDeals} deal${data.stats.openDeals === 1 ? '' : 's'} in play`}
              icon={Handshake}
              tone="info"
            />
            <Metric
              label="Outstanding"
              value={formatCurrency(data.stats.outstanding)}
              hint={`${data.stats.overdueCount} invoice${data.stats.overdueCount === 1 ? '' : 's'} overdue`}
              icon={Wallet}
              tone={data.stats.overdueCount > 0 ? 'destructive' : 'default'}
            />
          </div>

          {/* What the product is actually doing out in the world. The scale
              running through the platform is the strongest thing you can put
              in front of a prospect, so it lives on the front page. */}
          <Card>
            <CardContent className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-5">
              <ReachStat label="Workspaces" value={data.stats.totalOrgs} />
              <ReachStat label="Properties managed" value={data.reach.properties} />
              <ReachStat label="Units under management" value={data.reach.units} />
              <ReachStat label="Tenants served" value={data.reach.tenants} />
              <ReachStat label="Rent processed" value={compactMoney(data.reach.rentProcessed)} />
            </CardContent>
          </Card>

          <div className="grid items-start gap-5 lg:grid-cols-5">
            <Panel
              title="Revenue collected"
              description="Billed versus collected, month by month."
              className="lg:col-span-3"
            >
              <div className="h-[280px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.revenueByMonth} margin={{ top: 8, right: 8, left: -8 }}>
                    <defs>
                      <linearGradient id="collected" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="hsl(var(--success))" stopOpacity={0.35} />
                        <stop offset="100%" stopColor="hsl(var(--success))" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-border" vertical={false} />
                    <XAxis
                      dataKey="month"
                      tickLine={false}
                      axisLine={false}
                      minTickGap={24}
                      className="text-xs"
                      stroke="hsl(var(--muted-foreground))"
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      width={56}
                      className="text-xs"
                      stroke="hsl(var(--muted-foreground))"
                      tickFormatter={(v) => compactMoney(Number(v))}
                    />
                    <Tooltip
                      content={
                        <ChartTooltip formatValue={(v) => formatCurrency(v)} />
                      }
                    />
                    {/* Two series always carry a legend — identity must never
                        rest on colour alone. */}
                    <Legend {...legendProps} />
                    <Area
                      type="monotone"
                      dataKey="billed"
                      name="Billed"
                      stroke="hsl(var(--muted-foreground))"
                      strokeDasharray="4 4"
                      fill="none"
                    />
                    <Area
                      type="monotone"
                      dataKey="collected"
                      name="Collected"
                      stroke="hsl(var(--success))"
                      strokeWidth={2}
                      fill="url(#collected)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Panel>

            <Panel
              title="Revenue by plan"
              description="Where the recurring revenue comes from."
              className="lg:col-span-2"
            >
              {data.byPlan.every((p) => p.customers === 0) ? (
                <EmptyState
                  icon={IndianRupee}
                  title="No customers yet"
                  description="Provision your first owner to start the chart."
                  className="py-8"
                />
              ) : (
                <>
                  <div className="h-[180px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={data.byPlan.filter((p) => p.customers > 0)}
                          dataKey="customers"
                          nameKey="name"
                          innerRadius={48}
                          outerRadius={72}
                          paddingAngle={2}
                          strokeWidth={0}
                        >
                          {data.byPlan
                            .filter((p) => p.customers > 0)
                            .map((p) => (
                              <Cell
                                key={p.planId}
                                fill={ACCENT_FILL[p.accent] ?? ACCENT_FILL.primary}
                              />
                            ))}
                        </Pie>
                        <Tooltip
                          content={
                            <ChartTooltip
                              hideLabel
                              formatValue={(v) => `${v} customer${v === 1 ? '' : 's'}`}
                            />
                          }
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <ul className="mt-3 space-y-2">
                    {data.byPlan.map((plan) => (
                      <li key={plan.planId} className="flex items-center gap-2 text-sm">
                        <span
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ background: ACCENT_FILL[plan.accent] ?? ACCENT_FILL.primary }}
                        />
                        <span className="min-w-0 flex-1 truncate">{plan.name}</span>
                        <span className="text-xs text-muted-foreground">{plan.customers}</span>
                        <span className="w-20 text-right font-medium tabular-nums">
                          {compactMoney(plan.mrr)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </Panel>
          </div>

          <div className="grid items-start gap-5 lg:grid-cols-5">
            <Panel
              title="New owners"
              description="Workspaces provisioned each month."
              className="lg:col-span-2"
            >
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.signupsByMonth} margin={{ top: 8, right: 8, left: -20 }}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-border" vertical={false} />
                    <XAxis
                      dataKey="month"
                      tickLine={false}
                      axisLine={false}
                      className="text-xs"
                      stroke="hsl(var(--muted-foreground))"
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      allowDecimals={false}
                      className="text-xs"
                      stroke="hsl(var(--muted-foreground))"
                    />
                    <Tooltip
                      cursor={chartCursor}
                      content={
                        <ChartTooltip
                          formatValue={(v) => `${v} owner${v === 1 ? '' : 's'}`}
                          formatName={() => 'onboarded'}
                        />
                      }
                    />
                    <Bar dataKey="owners" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} maxBarSize={32} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>

            <Panel
              title="Top accounts"
              description="Your largest customers by monthly value."
              className="lg:col-span-3"
              contentClassName="pt-0"
            >
              {data.topOrgs.length === 0 ? (
                <EmptyState
                  icon={Building2}
                  title="No accounts yet"
                  description="Provisioned owners appear here, ranked by what they pay."
                  className="py-8"
                />
              ) : (
                <TableWrapper>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Workspace</TableHead>
                        <TableHead>Plan</TableHead>
                        <TableHead className="text-right">MRR</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.topOrgs.map((org) => (
                        <TableRow key={org.orgId}>
                          <TableCell>
                            <Link
                              to={`/platform/customers?org=${org.orgId}`}
                              className="font-medium hover:underline"
                            >
                              {org.name}
                            </Link>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <Badge variant="secondary">{org.planName}</Badge>
                              <StatusPill status={org.status} />
                            </div>
                          </TableCell>
                          <TableCell className="text-right font-medium tabular-nums">
                            {formatCurrency(org.mrr)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableWrapper>
              )}
            </Panel>
          </div>

          <div className="grid items-start gap-5 lg:grid-cols-2">
            <Panel title="Health" description="What needs your attention this week.">
              <ul className="space-y-2.5">
                <HealthRow
                  icon={AlertTriangle}
                  tone={data.stats.overdueCount > 0 ? 'destructive' : 'muted'}
                  label="Overdue invoices"
                  value={`${data.stats.overdueCount}`}
                  to="/platform/revenue"
                />
                <HealthRow
                  icon={Building2}
                  tone={data.stats.suspended > 0 ? 'warning' : 'muted'}
                  label="Suspended workspaces"
                  value={`${data.stats.suspended}`}
                  to="/platform/customers"
                />
                <HealthRow
                  icon={Users}
                  tone="muted"
                  label="Trials running"
                  value={`${data.stats.trials}`}
                  to="/platform/customers"
                />
                <HealthRow
                  icon={TrendingUp}
                  tone="muted"
                  label="Churn to date"
                  value={`${data.stats.churnRate}%`}
                />
              </ul>
            </Panel>

            <Panel title="Recent activity" description="Every change made from this console.">
              {data.recentActivity.length === 0 ? (
                <EmptyState
                  title="Nothing yet"
                  description="Plan edits, suspensions and accepted deals show up here."
                  className="py-8"
                />
              ) : (
                <ul className="space-y-3">
                  {data.recentActivity.map((entry) => (
                    <li key={entry.id} className="flex items-start gap-3">
                      <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
                      <div className="min-w-0">
                        <p className="text-sm leading-snug">{entry.summary || entry.action}</p>
                        <p className="text-xs text-muted-foreground">
                          {entry.actorName} · {relativeTime(entry.at)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </div>
      )}
    </PageContainer>
  )
}

function ReachStat({ label, value }: { label: string; value: string | number }) {
  return (
    <div>
      <p className="text-xl font-bold tracking-tight tabular-nums">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  )
}

function HealthRow({
  icon: Icon,
  tone,
  label,
  value,
  to,
}: {
  icon: typeof AlertTriangle
  tone: 'destructive' | 'warning' | 'muted'
  label: string
  value: string
  to?: string
}) {
  const toneClass =
    tone === 'destructive'
      ? 'bg-destructive/10 text-destructive'
      : tone === 'warning'
        ? 'bg-warning/10 text-warning'
        : 'bg-muted text-muted-foreground'

  const body = (
    <div className="flex items-center gap-3 rounded-md border border-border px-3 py-2.5 transition-colors hover:bg-accent/50">
      <span className={`flex size-8 items-center justify-center rounded-md ${toneClass}`}>
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1 text-sm">{label}</span>
      <span className="font-semibold tabular-nums">{value}</span>
    </div>
  )

  return <li>{to ? <Link to={to}>{body}</Link> : body}</li>
}

function OverviewSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-[112px] rounded-lg" />
        ))}
      </div>
      <Skeleton className="h-[92px] rounded-lg" />
      <div className="grid gap-5 lg:grid-cols-5">
        <Skeleton className="h-[360px] rounded-lg lg:col-span-3" />
        <Skeleton className="h-[360px] rounded-lg lg:col-span-2" />
      </div>
    </div>
  )
}
