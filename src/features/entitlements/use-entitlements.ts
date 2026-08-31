import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useAuthStore } from '@/stores/auth-store'
import { getEntitlements } from '@/features/auth/api'
import type { NavSection } from '@/config/navigation'

/**
 * What this workspace is allowed to do — the client half of the plan system.
 *
 * The session carries a copy so the first paint is already correct; this hook
 * refreshes it in the background so a change made in the super-admin console
 * reaches the owner without them signing out and in again.
 */
export function useEntitlements() {
  const stored = useAuthStore((s) => s.entitlements)
  const setEntitlements = useAuthStore((s) => s.setEntitlements)
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const role = useAuthStore((s) => s.user?.role)

  const { data } = useQuery({
    queryKey: ['entitlements'],
    queryFn: getEntitlements,
    enabled: isAuthenticated && role !== 'superadmin',
    staleTime: 60_000,
    refetchOnWindowFocus: true,
  })

  useEffect(() => {
    if (data) setEntitlements(data)
  }, [data, setEntitlements])

  const entitlements = data ?? stored
  const features = entitlements?.features ?? []

  return {
    entitlements,
    /** No entitlements at all (super admin, or not loaded) means "allow". */
    has: (feature?: string) => !feature || !entitlements || features.includes(feature),
    features,
    limits: entitlements?.limits ?? {},
    usage: entitlements?.usage ?? {},
    /** False when the workspace is suspended, lapsed or past its trial. */
    active: entitlements?.active ?? true,
    lockReason: entitlements?.lockReason ?? null,
    planName: entitlements?.planName ?? '',
    /** How close a given limit is to being hit, 0–1. Unlimited reads as 0. */
    pressure: (key: string) => {
      const cap = entitlements?.limits?.[key]
      const used = entitlements?.usage?.[key] ?? 0
      if (cap === undefined || cap < 0) return 0
      return cap === 0 ? 1 : Math.min(1, used / cap)
    },
  }
}

/**
 * Drop navigation items the plan does not include, along with any section
 * that empties out as a result. Hiding beats disabling here: a landlord should
 * see the product they bought, not a wall of padlocks.
 */
export function filterNavByFeatures(
  sections: NavSection[],
  has: (feature?: string) => boolean
): NavSection[] {
  return sections
    .map((section) => ({ ...section, items: section.items.filter((item) => has(item.feature)) }))
    .filter((section) => section.items.length > 0)
}
