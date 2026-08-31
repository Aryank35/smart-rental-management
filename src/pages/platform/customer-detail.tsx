import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  Building2,
  FileText,
  Palette,
  Receipt,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { PageContainer } from '@/components/layout/page-container'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ErrorState } from '@/pages/admin/components/admin-ui'
import { useOrg, usePlans } from '@/features/platform/queries'
import { formatCurrency, formatDate } from '@/lib/utils'
import { StatusPill } from './components/platform-ui'
import { PlanTab } from './components/customer/plan-tab'
import { AccessTab } from './components/customer/access-tab'
import { AccountTab } from './components/customer/account-tab'
import { BrandingTab } from './components/customer/branding-tab'
import { InvoicesTab } from './components/customer/invoices-tab'

const TABS = [
  { value: 'plan', label: 'Plan & price', icon: Receipt },
  { value: 'access', label: 'Access', icon: ShieldCheck },
  { value: 'account', label: 'Account', icon: Building2 },
  { value: 'branding', label: 'Branding', icon: Palette },
  { value: 'invoices', label: 'Invoices', icon: FileText },
] as const

/**
 * One customer, on a page of their own.
 *
 * This was a side drawer, which meant five substantial forms competing for a
 * 768px column. A route gives the forms room to breathe, makes the browser's
 * back button work, and — because the tab is in the URL — lets a link point at
 * the exact screen someone is being asked to look at.
 */
export function PlatformCustomerDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const { data, isLoading, isError, refetch } = useOrg(id)
  const { data: plans = [] } = usePlans()

  const tab = TABS.some((t) => t.value === params.get('tab'))
    ? (params.get('tab') as string)
    : 'plan'

  const setTab = (next: string) => {
    const query = new URLSearchParams(params)
    query.set('tab', next)
    setParams(query, { replace: true })
  }

  /** Back to the list, keeping whatever search and filter were in play. */
  const backToList = () => {
    const query = new URLSearchParams()
    const q = params.get('q')
    const filter = params.get('filter')
    if (q) query.set('q', q)
    if (filter) query.set('filter', filter)
    navigate({ pathname: '/platform/customers', search: query.toString() ? `?${query}` : '' })
  }

  if (isError) {
    return (
      <PageContainer title="Customer">
        <ErrorState onRetry={refetch} message="We couldn’t load this customer." />
      </PageContainer>
    )
  }

  if (isLoading || !data) {
    return (
      <PageContainer title="Customer" size="full">
        <div className="space-y-4">
          <Skeleton className="h-28 rounded-lg" />
          <Skeleton className="h-10 w-96 rounded-lg" />
          <Skeleton className="h-96 rounded-lg" />
        </div>
      </PageContainer>
    )
  }

  const sub = data.subscription

  return (
    <PageContainer size="full" className="max-w-6xl">
      <button
        type="button"
        onClick={backToList}
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> All customers
      </button>

      {/* The facts that decide what you do next, kept together at the top so no
          tab has to repeat them. */}
      <Card className="mb-5">
        <CardContent className="flex flex-col gap-5 p-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-xl font-bold tracking-tight sm:text-2xl">
                {data.org.name}
              </h1>
              <StatusPill status={data.org.status} />
              {sub && data.org.status === 'active' && <StatusPill status={sub.status} />}
            </div>

            <p className="mt-1 text-sm text-muted-foreground">
              {data.owner
                ? `${data.owner.name} · ${data.owner.email || data.owner.phone}`
                : 'No owner login on this workspace'}
              {' · '}
              Since {formatDate(data.org.onboardedAt)}
            </p>

            {data.org.tags.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {data.org.tags.map((tag) => (
                  <Badge key={tag} variant="outline" className="text-[10px]">
                    {tag}
                  </Badge>
                ))}
              </div>
            )}
          </div>

          <div className="grid shrink-0 grid-cols-2 gap-x-8 gap-y-3 sm:grid-cols-4 lg:text-right">
            <HeaderStat
              label={sub?.billingCycle === 'yearly' ? 'Per year' : 'Per month'}
              value={sub ? formatCurrency(sub.effectivePrice) : '—'}
              hint={sub?.planName}
            />
            <HeaderStat
              label="Modules"
              value={`${data.entitlements.features.length}`}
              hint={
                (sub?.extraFeatures.length ?? 0) + (sub?.blockedFeatures.length ?? 0) > 0
                  ? 'customised'
                  : 'from plan'
              }
            />
            <HeaderStat
              label="Units"
              value={`${data.usage.units ?? 0}`}
              hint={limitHint(data.entitlements.limits.units)}
            />
            <HeaderStat
              label="Tenants"
              value={`${data.usage.tenants ?? 0}`}
              hint={limitHint(data.entitlements.limits.tenants)}
            />
          </div>
        </CardContent>
      </Card>

      {data.org.status !== 'active' && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning/40 bg-warning/10 p-4">
          <p className="text-sm">
            <span className="font-medium">This workspace is suspended.</span> The owner and their
            tenants can read their records but cannot change anything.
          </p>
          <Button size="sm" variant="outline" onClick={() => setTab('account')}>
            Restore access
          </Button>
        </div>
      )}

      {!sub && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 p-4">
          <p className="text-sm text-muted-foreground">
            This workspace has no subscription, so it runs on the default limits and nothing is
            being billed.
          </p>
          <Button size="sm" onClick={() => setTab('plan')}>
            Put them on a plan
          </Button>
        </div>
      )}

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1">
          {TABS.map(({ value, label, icon: Icon }) => (
            <TabsTrigger key={value} value={value}>
              <Icon /> {label}
              {value === 'invoices' && data.invoices.length > 0 && (
                <span className="ml-1 text-xs text-muted-foreground">
                  {data.invoices.length}
                </span>
              )}
            </TabsTrigger>
          ))}
        </TabsList>

        {/* forceMount keeps each tab's edits alive while you look at another —
            switching tabs to check a limit should not discard a half-typed
            price. Radix ties its own `hidden` to whether a panel is mounted,
            which forceMount makes permanently true, so the panel that is not
            selected is hidden explicitly here. The native attribute is used
            rather than a utility class so this cannot be undone by a styling
            change. */}
        <TabsContent value="plan" forceMount hidden={tab !== 'plan'}>
          <PlanTab data={data} plans={plans} />
        </TabsContent>
        <TabsContent value="access" forceMount hidden={tab !== 'access'}>
          <AccessTab data={data} plans={plans} />
        </TabsContent>
        <TabsContent value="account" forceMount hidden={tab !== 'account'}>
          <AccountTab data={data} />
        </TabsContent>
        <TabsContent value="branding" forceMount hidden={tab !== 'branding'}>
          <BrandingTab data={data} />
        </TabsContent>
        <TabsContent value="invoices" forceMount hidden={tab !== 'invoices'}>
          <InvoicesTab data={data} />
        </TabsContent>
      </Tabs>

      {data.deals.length > 0 && (
        <Card className="mt-6">
          <CardContent className="p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <Users className="size-4" /> Deals with this customer
            </h2>
            <ul className="mt-3 space-y-2">
              {data.deals.map((deal) => (
                <li
                  key={deal.id}
                  className="flex flex-wrap items-center gap-2 rounded-md border border-border px-3 py-2 text-sm"
                >
                  <span className="font-mono text-xs text-muted-foreground">{deal.code}</span>
                  <span className="min-w-0 flex-1 truncate">{deal.title}</span>
                  <StatusPill status={deal.status} />
                  <Link
                    to="/platform/deals"
                    className="text-xs text-primary underline-offset-2 hover:underline"
                  >
                    Open
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </PageContainer>
  )
}

function HeaderStat({
  label,
  value,
  hint,
}: {
  label: string
  value: string
  hint?: string
}) {
  return (
    <div>
      <p className="text-lg font-bold tracking-tight tabular-nums">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
      {hint && <p className="text-[11px] text-muted-foreground/70">{hint}</p>}
    </div>
  )
}

function limitHint(cap: number) {
  return cap < 0 ? 'of unlimited' : `of ${cap}`
}
