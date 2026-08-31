import { useCatalog, useUpdateSubscription } from '@/features/platform/queries'
import type { LimitOverrides, OrgDetail, Plan } from '@/features/platform/types'
import { LimitAccessList } from '../limit-access-list'
import { ModuleAccessList } from '../module-access-list'
import { SaveBar, useDirtyForm } from './form-state'

/**
 * Exactly what this customer can reach.
 *
 * Two lists, in the order the questions get asked: which parts of the product
 * are switched on, and how far each of them stretches.
 */
export function AccessTab({ data, plans }: { data: OrgDetail; plans: Plan[] }) {
  const { data: catalog } = useCatalog()
  const sub = data.subscription
  const plan = plans.find((p) => p.id === sub?.planId)

  const form = useDirtyForm({
    added: sub?.extraFeatures ?? [],
    blocked: sub?.blockedFeatures ?? [],
    limits: (sub?.limitOverrides ?? {}) as LimitOverrides,
  })
  const update = useUpdateSubscription(() => form.commit())

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <div>
          <h3 className="text-sm font-semibold">Modules</h3>
          <p className="text-xs text-muted-foreground">
            Leave a module on <span className="font-medium">Plan</span> to follow the package they
            bought. Use <span className="font-medium">On</span> to hand them something extra, or{' '}
            <span className="font-medium">Off</span> to withhold something the plan includes.
          </p>
        </div>

        <ModuleAccessList
          catalog={catalog}
          planFeatures={plan?.features ?? []}
          planName={plan?.name ?? 'current'}
          value={{ added: form.value.added, blocked: form.value.blocked }}
          onChange={(next) => form.patch({ added: next.added, blocked: next.blocked })}
        />
      </section>

      <section className="space-y-3">
        <div>
          <h3 className="text-sm font-semibold">Limits</h3>
          <p className="text-xs text-muted-foreground">
            How far this customer can grow. Each ceiling follows the plan until you override it.
          </p>
        </div>

        <LimitAccessList
          limits={catalog?.limits}
          value={form.value.limits}
          onChange={(next) => form.patch({ limits: next })}
          planLimits={plan?.limits}
          usage={data.usage}
        />
      </section>

      <SaveBar
        dirty={form.dirty}
        saving={update.isPending}
        onSave={() =>
          update.mutate({
            orgId: data.org.id,
            input: {
              extraFeatures: form.value.added,
              blockedFeatures: form.value.blocked,
              limitOverrides: form.value.limits,
            },
          })
        }
        onReset={form.reset}
        label="Save access"
      />
    </div>
  )
}
