import { useEffect, useState } from 'react'
import { Building2, Zap } from 'lucide-react'
import { EmptyState } from '@/components/ui/empty-state'
import { FormField } from '@/components/ui/form-field'
import { PageContainer } from '@/components/layout/page-container'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useProperties } from '@/features/admin/queries'
import { ErrorState } from './components/admin-ui'
import { MetersCard } from './components/meters-card'
import { MonthlyBilling } from './components/monthly-billing'
import { UtilityConfigCard } from './components/utility-config-card'

/**
 * Utility billing for one property at a time: how it bills (setup) and this
 * month's bill (monthly billing).
 */
export function AdminUtilitiesPage() {
  const properties = useProperties()
  const [propertyId, setPropertyId] = useState('')

  useEffect(() => {
    if (!propertyId && properties.data?.length) setPropertyId(properties.data[0].id)
  }, [properties.data, propertyId])

  return (
    <PageContainer
      title="Utilities"
      description="Electricity, water and common charges — meter to bill."
    >
      {properties.isError ? (
        <ErrorState onRetry={properties.refetch} />
      ) : properties.isLoading ? (
        <Skeleton className="h-[400px] rounded-lg" />
      ) : (properties.data?.length ?? 0) === 0 ? (
        <EmptyState
          icon={Building2}
          title="Add a property first"
          description="Utility billing works per property — create one, add its units, then set up meters."
        />
      ) : (
        <div className="space-y-4">
          <FormField label="Property" className="max-w-sm">
            <Select value={propertyId} onValueChange={setPropertyId}>
              <SelectTrigger>
                <SelectValue placeholder="Select a property" />
              </SelectTrigger>
              <SelectContent>
                {(properties.data ?? []).map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          {propertyId && (
            <Tabs defaultValue="billing">
              <TabsList>
                <TabsTrigger value="billing">
                  <Zap className="size-4" /> Monthly billing
                </TabsTrigger>
                <TabsTrigger value="setup">Setup</TabsTrigger>
              </TabsList>

              <TabsContent value="billing">
                <MonthlyBilling propertyId={propertyId} />
              </TabsContent>

              <TabsContent value="setup" className="space-y-4">
                <UtilityConfigCard propertyId={propertyId} />
                <MetersCard propertyId={propertyId} />
              </TabsContent>
            </Tabs>
          )}
        </div>
      )}
    </PageContainer>
  )
}
