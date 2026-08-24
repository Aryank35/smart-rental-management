import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { SlidersHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { FormField } from '@/components/ui/form-field'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { saveUtilityConfig, type UtilityConfigPayload } from '@/features/utility/api'
import { useUtilityConfig, utilityKeys } from '@/features/utility/queries'
import type { BillingMethod, ComponentMode, UtilityConfig } from '@/features/utility/types'
import { toast } from '@/hooks/use-toast'

const METHOD_LABELS: Record<BillingMethod, string> = {
  fixed: 'Fixed amount',
  submeter: 'Sub-meter based',
  'submeter-water-common': 'Sub-meter + water + common',
  'submeter-fixed-water-common': 'Sub-meter + fixed water + fixed common',
  custom: 'Custom',
}

const METHOD_HINTS: Record<BillingMethod, string> = {
  fixed: 'Every tenant pays the same electricity amount each month.',
  submeter: 'Electricity from each tenant’s sub-meter. No water or common charge.',
  'submeter-water-common': 'Electricity, water and common charges all measured by meter.',
  'submeter-fixed-water-common': 'Metered electricity with flat water and common charges.',
  custom: 'Choose how each of the three charges is calculated.',
}

const MODE_LABELS: Record<ComponentMode, string> = {
  metered: 'Meter based',
  fixed: 'Fixed',
  none: 'Not applicable',
}

type Draft = UtilityConfigPayload

/** The five methods are presets over the same three component settings. */
function applyPreset(method: BillingMethod, draft: Draft): Draft {
  switch (method) {
    case 'fixed':
      return {
        ...draft,
        method,
        electricity: { ...draft.electricity, mode: 'fixed' },
        water: { ...draft.water, mode: 'none' },
        common: { ...draft.common, mode: 'none' },
      }
    case 'submeter':
      return {
        ...draft,
        method,
        electricity: { ...draft.electricity, mode: 'metered' },
        water: { ...draft.water, mode: 'none' },
        common: { ...draft.common, mode: 'none' },
      }
    case 'submeter-water-common':
      return {
        ...draft,
        method,
        electricity: { ...draft.electricity, mode: 'metered' },
        water: { ...draft.water, mode: 'metered' },
        common: { ...draft.common, mode: 'metered' },
      }
    case 'submeter-fixed-water-common':
      return {
        ...draft,
        method,
        electricity: { ...draft.electricity, mode: 'metered' },
        water: { ...draft.water, mode: 'fixed' },
        common: { ...draft.common, mode: 'fixed' },
      }
    default:
      return { ...draft, method }
  }
}

function toDraft(config: UtilityConfig): Draft {
  return {
    method: config.method,
    electricity: { ...config.electricity },
    water: { ...config.water },
    common: { ...config.common },
    dueDayOfMonth: config.dueDayOfMonth,
  }
}

export function UtilityConfigCard({ propertyId }: { propertyId: string }) {
  const queryClient = useQueryClient()
  const config = useUtilityConfig(propertyId)
  const [draft, setDraft] = useState<Draft | null>(null)

  useEffect(() => {
    if (config.data) setDraft(toDraft(config.data))
  }, [config.data])

  const mutation = useMutation({
    mutationFn: (input: Draft) => saveUtilityConfig(propertyId, input),
    onSuccess: (saved) => {
      queryClient.setQueryData(utilityKeys.config(propertyId), saved)
      toast.success('Billing configuration saved. It applies to future billing periods.')
    },
    onError: (err: Error) => toast.error(err.message),
  })

  if (config.isLoading || !draft) {
    return <Skeleton className="h-[320px] rounded-lg" />
  }

  const isCustom = draft.method === 'custom'
  const set = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch })

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <SlidersHorizontal className="size-4" /> Billing configuration
        </CardTitle>
        <CardDescription>
          How this property charges electricity, water and common costs. Changes apply to future
          periods — bills already finalized keep the numbers they were issued with.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <FormField label="Billing method" hint={METHOD_HINTS[draft.method]}>
          <Select
            value={draft.method}
            onValueChange={(v) => setDraft(applyPreset(v as BillingMethod, draft))}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(METHOD_LABELS).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>

        {/* Electricity — only the fields this mode needs are shown. */}
        <section className="space-y-3 rounded-lg border border-border p-3">
          <div className="flex items-center justify-between gap-3">
            <h4 className="text-sm font-semibold">Electricity</h4>
            {isCustom ? (
              <ModeSelect
                value={draft.electricity.mode}
                onChange={(mode) => set({ electricity: { ...draft.electricity, mode } })}
              />
            ) : (
              <span className="text-xs text-muted-foreground">
                {MODE_LABELS[draft.electricity.mode]}
              </span>
            )}
          </div>

          {draft.electricity.mode === 'fixed' && (
            <FormField label="Fixed amount per tenant (₹)" htmlFor="e-fixed">
              <Input
                id="e-fixed"
                type="number"
                value={draft.electricity.fixedAmount}
                onChange={(e) =>
                  set({
                    electricity: { ...draft.electricity, fixedAmount: Number(e.target.value) },
                  })
                }
              />
            </FormField>
          )}

          {draft.electricity.mode === 'metered' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField
                label="Rate per unit"
                hint="Derived divides the provider’s bill by the main meter units"
              >
                <Select
                  value={draft.electricity.rateSource}
                  onValueChange={(v) =>
                    set({
                      electricity: {
                        ...draft.electricity,
                        rateSource: v as 'derived' | 'manual',
                      },
                    })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="derived">Derived from the main bill</SelectItem>
                    <SelectItem value="manual">Fixed rate I set</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
              {draft.electricity.rateSource === 'manual' && (
                <FormField label="Rate (₹ / unit)" htmlFor="e-rate">
                  <Input
                    id="e-rate"
                    type="number"
                    step="0.01"
                    value={draft.electricity.manualRate}
                    onChange={(e) =>
                      set({
                        electricity: { ...draft.electricity, manualRate: Number(e.target.value) },
                      })
                    }
                  />
                </FormField>
              )}
            </div>
          )}
        </section>

        {/* Water */}
        <section className="space-y-3 rounded-lg border border-border p-3">
          <div className="flex items-center justify-between gap-3">
            <h4 className="text-sm font-semibold">Water</h4>
            {isCustom ? (
              <ModeSelect
                value={draft.water.mode}
                onChange={(mode) => set({ water: { ...draft.water, mode } })}
              />
            ) : (
              <span className="text-xs text-muted-foreground">{MODE_LABELS[draft.water.mode]}</span>
            )}
          </div>

          {draft.water.mode === 'fixed' && (
            <FormField label="Fixed amount per tenant (₹)" htmlFor="w-fixed">
              <Input
                id="w-fixed"
                type="number"
                value={draft.water.fixedAmount}
                onChange={(e) =>
                  set({ water: { ...draft.water, fixedAmount: Number(e.target.value) } })
                }
              />
            </FormField>
          )}

          {draft.water.mode === 'metered' && (
            <FormField
              label="How the water bill is split"
              hint="Sub-meter splitting needs a water sub-meter on every unit"
            >
              <Select
                value={draft.water.allocation}
                onValueChange={(v) =>
                  set({ water: { ...draft.water, allocation: v as 'equal' | 'submeter' } })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="equal">Equally between tenants</SelectItem>
                  <SelectItem value="submeter">By each tenant’s water sub-meter</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          )}
        </section>

        {/* Common charges */}
        <section className="space-y-3 rounded-lg border border-border p-3">
          <div className="flex items-center justify-between gap-3">
            <h4 className="text-sm font-semibold">Common charges</h4>
            {isCustom ? (
              <ModeSelect
                value={draft.common.mode}
                onChange={(mode) => set({ common: { ...draft.common, mode } })}
              />
            ) : (
              <span className="text-xs text-muted-foreground">
                {MODE_LABELS[draft.common.mode]}
              </span>
            )}
          </div>

          {draft.common.mode === 'fixed' && (
            <FormField label="Fixed amount per tenant (₹)" htmlFor="c-fixed">
              <Input
                id="c-fixed"
                type="number"
                value={draft.common.fixedAmount}
                onChange={(e) =>
                  set({ common: { ...draft.common, fixedAmount: Number(e.target.value) } })
                }
              />
            </FormField>
          )}
          {draft.common.mode === 'metered' && (
            <p className="text-xs text-muted-foreground">
              Enter the common meter reading and amount each month; it is split equally between
              tenants.
            </p>
          )}
        </section>

        <FormField label="Bills due on day" htmlFor="due-day" hint="Day of the month, 1–28">
          <Input
            id="due-day"
            type="number"
            min={1}
            max={28}
            className="max-w-[120px]"
            value={draft.dueDayOfMonth}
            onChange={(e) => set({ dueDayOfMonth: Number(e.target.value) })}
          />
        </FormField>

        <div className="flex justify-end">
          <Button loading={mutation.isPending} onClick={() => mutation.mutate(draft)}>
            Save configuration
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

function ModeSelect({
  value,
  onChange,
}: {
  value: ComponentMode
  onChange: (mode: ComponentMode) => void
}) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as ComponentMode)}>
      <SelectTrigger className="h-8 w-[160px] text-xs">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {Object.entries(MODE_LABELS).map(([mode, label]) => (
          <SelectItem key={mode} value={mode}>
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
