import { Suspense } from 'react'
import { Outlet } from 'react-router-dom'
import type { NavSection } from '@/config/navigation'
import { Sidebar } from './sidebar'
import { BottomNav } from './bottom-nav'
import { TopNavbar } from './top-navbar'
import { useAuthStore } from '@/stores/auth-store'
import { useAuth } from '@/features/auth/use-auth'
import { WorkspaceLock } from '@/features/entitlements/feature-gate'
import { BrandingProvider } from '@/features/entitlements/branding'
import { filterNavByFeatures, useEntitlements } from '@/features/entitlements/use-entitlements'
import { PageLoading } from './page-loading'

interface DashboardLayoutProps {
  sections: NavSection[]
  /** Base path of this portal (e.g. "/app", "/admin" or "/platform"). */
  basePath?: string
  sidebarFooter?: React.ReactNode
  /**
   * Skip plan gating. The super-admin console runs the plan system rather than
   * being subject to it.
   */
  unrestricted?: boolean
}

/**
 * App shell for authenticated areas:
 *   ┌──────────────────────────────┐
 *   │ Sidebar │ TopNavbar           │
 *   │ (lg+)   ├─────────────────────┤
 *   │         │ <Outlet/> content   │
 *   │         ├─────────────────────┤
 *   │         │ BottomNav (mobile)  │
 *   └──────────────────────────────┘
 *
 * The navigation is filtered to what the workspace's plan includes, so an
 * owner only ever sees the product they are actually paying for.
 */
export function DashboardLayout({
  sections,
  basePath = '/app',
  sidebarFooter,
  unrestricted,
}: DashboardLayoutProps) {
  const user = useAuthStore((s) => s.user)
  const { signOut } = useAuth()
  const { has, active, lockReason } = useEntitlements()

  // Cheap enough to redo each render — a couple of dozen items — and far
  // easier to reason about than memoizing on a predicate that changes identity.
  const visibleSections = unrestricted ? sections : filterNavByFeatures(sections, has)

  const roleSubtitle =
    user?.role === 'superadmin' ? 'Platform' : user?.role === 'admin' ? 'Owner' : user?.occupation

  const navbarUser = user
    ? {
        name: user.name,
        email: user.email,
        avatarUrl: user.avatarUrl,
        subtitle: roleSubtitle,
        basePath,
      }
    : undefined

  if (!unrestricted && !active && lockReason) {
    return <WorkspaceLock reason={lockReason} />
  }

  return (
    <BrandingProvider>
      <div className="flex min-h-dvh bg-background">
        <Sidebar sections={visibleSections} footer={sidebarFooter} />
        <div className="flex min-w-0 flex-1 flex-col">
          <TopNavbar sections={visibleSections} user={navbarUser} onSignOut={signOut} />
          {/* Clears the mobile bottom nav, home indicator included. */}
          <main className="flex-1 pb-[calc(4.75rem+env(safe-area-inset-bottom))] lg:pb-0">
            {/* Pages heavy enough to load on demand (the charting ones) resolve
                here. The shell — sidebar, navbar, tabs — is already painted, so
                the fallback only ever stands in for the content area. */}
            <Suspense fallback={<PageLoading />}>
              <Outlet />
            </Suspense>
          </main>
        </div>
        <BottomNav sections={visibleSections} />
      </div>
    </BrandingProvider>
  )
}
