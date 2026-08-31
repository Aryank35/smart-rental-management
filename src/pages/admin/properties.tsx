import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Building2, DoorOpen, Home, Plus, Search } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Input } from '@/components/ui/input'
import { PageContainer } from '@/components/layout/page-container'
import { ExportMenu } from '@/components/ui/export-menu'
import { exportFilename } from '@/lib/export'
import { PROPERTY_COLUMNS } from '@/features/admin/export-columns'
import { Skeleton } from '@/components/ui/skeleton'
import { useProperties } from '@/features/admin/queries'
import { propertyTypeLabels } from '@/features/admin/utils'
import { ErrorState, StatCard } from './components/admin-ui'
import { PropertyFormModal } from './components/property-form-modal'

export function AdminPropertiesPage() {
  const properties = useProperties()
  const [modalOpen, setModalOpen] = useState(false)
  const [query, setQuery] = useState('')

  const stats = useMemo(() => {
    const rows = properties.data ?? []
    return {
      properties: rows.length,
      units: rows.reduce((s, p) => s + p.unitCount, 0),
      occupied: rows.reduce((s, p) => s + p.occupiedCount, 0),
      vacant: rows.reduce((s, p) => s + p.vacantCount, 0),
    }
  }, [properties.data])

  const filtered = useMemo(() => {
    const rows = properties.data ?? []
    const q = query.trim().toLowerCase()
    if (!q) return rows
    return rows.filter((p) => [p.name, p.addressLine, p.city, p.type].join(' ').toLowerCase().includes(q))
  }, [properties.data, query])

  return (
    <PageContainer
      title="Properties"
      description="Manage your buildings and their units."
      actions={
        <div className="flex gap-2">
          <ExportMenu
            rows={properties.data ?? []}
            columns={PROPERTY_COLUMNS}
            meta={{
              filename: exportFilename('properties'),
              title: 'Properties',
            }}
          />
          <Button onClick={() => setModalOpen(true)}>
            <Plus className="size-4" />
            Add property
          </Button>
        </div>
      }
    >
      {properties.isError ? (
        <ErrorState onRetry={properties.refetch} />
      ) : properties.isLoading || !properties.data ? (
        <PropertiesSkeleton />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Properties" value={stats.properties} icon={Building2} />
            <StatCard label="Total units" value={stats.units} icon={Home} />
            <StatCard
              label="Occupied"
              value={stats.occupied}
              icon={DoorOpen}
              iconClassName="bg-success/10 text-success"
            />
            <StatCard
              label="Vacant"
              value={stats.vacant}
              icon={DoorOpen}
              iconClassName="bg-warning/10 text-warning"
            />
          </div>

          {properties.data.length === 0 ? (
            <EmptyState
              icon={Building2}
              title="No properties yet"
              description="Add your first building to start assigning units and tenants."
              action={<Button onClick={() => setModalOpen(true)}>Add property</Button>}
            />
          ) : (
            <div className="space-y-4">
              <div className="max-w-sm">
                <Input
                  placeholder="Search properties…"
                  leadingIcon={<Search />}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
              {filtered.length === 0 ? (
                <EmptyState icon={Search} title="No matching properties" description="Try a different search." className="py-12" />
              ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((p) => (
                <Link key={p.id} to={`/admin/properties/${p.id}`}>
                  <Card className="h-full transition-colors hover:border-primary/40 hover:bg-accent/40">
                    <CardContent className="p-5">
                      <div className="flex items-start justify-between gap-3">
                        <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                          <Building2 className="size-5" />
                        </span>
                        <Badge variant="secondary">{propertyTypeLabels[p.type]}</Badge>
                      </div>
                      <h3 className="mt-3 truncate font-semibold">{p.name}</h3>
                      <p className="mt-1 truncate text-sm text-muted-foreground">
                        {p.addressLine}, {p.city}
                      </p>
                      <div className="mt-4 flex items-center gap-4 text-sm">
                        <span className="font-medium">{p.unitCount} units</span>
                        <span className="text-success">{p.occupiedCount} occupied</span>
                        <span className="text-warning">{p.vacantCount} vacant</span>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              ))}
              </div>
              )}
            </div>
          )}
        </div>
      )}

      <PropertyFormModal open={modalOpen} onOpenChange={setModalOpen} />
    </PageContainer>
  )
}

function PropertiesSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-[112px] rounded-lg" />
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-[168px] rounded-lg" />
        ))}
      </div>
    </div>
  )
}
