import { Fragment, useState } from 'react'
import { Check, Minus, SlidersHorizontal } from 'lucide-react'
import { PageContainer } from '@/components/layout/page-container'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { TableWrapper } from '@/components/ui/table'
import { useCatalog, usePlans } from '@/features/platform/queries'
import { cn } from '@/lib/utils'
import { formatLimitValue } from './components/platform-ui'

/**
 * The product, laid out against the price list.
 *
 * This is the view that answers "what am I actually selling, and what is the
 * reason to move up a tier" — the same question a prospect asks, seen from
 * your side of the table.
 */
export function PlatformFeaturesPage() {
  const { data: catalog, isLoading } = useCatalog()
  const { data: plans = [] } = usePlans()
  const [query, setQuery] = useState('')

  const sellable = plans
    .filter((p) => p.status === 'active')
    .sort((a, b) => a.sortOrder - b.sortOrder || a.monthlyPrice - b.monthlyPrice)

  const needle = query.trim().toLowerCase()

  return (
    <PageContainer
      title="Feature catalog"
      description="Every module the product can switch on, and which plans include it."
    >
      {isLoading || !catalog ? (
        <Skeleton className="h-96 rounded-lg" />
      ) : sellable.length === 0 ? (
        <EmptyState
          icon={SlidersHorizontal}
          title="No active plans"
          description="Create a plan to see the comparison matrix."
        />
      ) : (
        <div className="space-y-5">
          <Input
            placeholder="Search modules…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="sm:max-w-sm"
          />

          <Card>
            <CardContent className="p-0">
              <TableWrapper>
                <table className="w-full min-w-[640px] border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="sticky left-0 bg-card p-3 text-left font-semibold">Module</th>
                      {sellable.map((plan) => (
                        <th key={plan.id} className="p-3 text-center font-semibold">
                          <span className="block">{plan.name}</span>
                          <span className="block text-xs font-normal text-muted-foreground">
                            {plan.features.length} modules
                          </span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {catalog.groups.map((group) => {
                      const features = catalog.features.filter(
                        (f) =>
                          f.group === group.key &&
                          (!needle ||
                            f.label.toLowerCase().includes(needle) ||
                            f.description.toLowerCase().includes(needle))
                      )
                      if (features.length === 0) return null

                      return (
                        <Fragment key={group.key}>
                          <tr className="bg-muted/50">
                            <td
                              colSpan={sellable.length + 1}
                              className="sticky left-0 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                            >
                              {group.label}
                            </td>
                          </tr>
                          {features.map((feature) => (
                            <tr key={feature.key} className="border-b border-border last:border-0">
                              <td className="sticky left-0 bg-card p-3">
                                <span className="flex flex-wrap items-center gap-1.5 font-medium">
                                  {feature.label}
                                  {feature.always && (
                                    <Badge variant="secondary" className="text-[10px]">
                                      Always on
                                    </Badge>
                                  )}
                                </span>
                                <span className="mt-0.5 block max-w-md text-xs text-muted-foreground">
                                  {feature.description}
                                </span>
                              </td>
                              {sellable.map((plan) => {
                                const included =
                                  feature.always || plan.features.includes(feature.key)
                                return (
                                  <td key={plan.id} className="p-3 text-center">
                                    {included ? (
                                      <Check className="mx-auto size-4 text-success" />
                                    ) : (
                                      <Minus className="mx-auto size-4 text-muted-foreground/40" />
                                    )}
                                  </td>
                                )
                              })}
                            </tr>
                          ))}
                        </Fragment>
                      )
                    })}

                    <tr className="bg-muted/50">
                      <td
                        colSpan={sellable.length + 1}
                        className="sticky left-0 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                      >
                        Limits
                      </td>
                    </tr>
                    {catalog.limits.map((limit) => (
                      <tr key={limit.key} className="border-b border-border last:border-0">
                        <td className="sticky left-0 bg-card p-3">
                          <span className="font-medium">{limit.label}</span>
                          <span className="mt-0.5 block text-xs text-muted-foreground">
                            {limit.description}
                          </span>
                        </td>
                        {sellable.map((plan) => {
                          const value = plan.limits[limit.key]
                          return (
                            <td
                              key={plan.id}
                              className={cn(
                                'p-3 text-center tabular-nums',
                                value < 0 && 'font-semibold text-success'
                              )}
                            >
                              {formatLimitValue(value)}
                            </td>
                          )
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrapper>
            </CardContent>
          </Card>

          <p className="text-xs text-muted-foreground">
            Modules are defined in the product catalog on the server. Adding one there makes it
            available to every plan, deal and per-customer override without further work.
          </p>
        </div>
      )}
    </PageContainer>
  )
}
