import { lazy } from 'react'
import { createBrowserRouter, Navigate } from 'react-router-dom'
import { AuthLayout } from '@/components/layout/auth-layout'
import { DashboardLayout } from '@/components/layout/dashboard-layout'
import { adminNav, platformNav, tenantNav } from '@/config/navigation'
import { ProtectedRoute, PublicOnlyRoute } from '@/features/auth/protected-route'
import { LoginPage } from '@/pages/auth/login'
import { RegisterPage } from '@/pages/auth/register'
import { ForgotPasswordPage } from '@/pages/auth/forgot-password'
import { ProfileSetupPage } from '@/pages/auth/profile-setup'
import { ShowcasePage } from '@/pages/showcase'
import { HomeRoute } from '@/features/pwa/home-route'
import { LaunchPage } from '@/features/pwa/launch'
import { PlatformCustomersPage } from '@/pages/platform/customers'
import { PlatformCustomerDetailPage } from '@/pages/platform/customer-detail'
import { PlatformPlansPage } from '@/pages/platform/plans'
import { PlatformDealsPage } from '@/pages/platform/deals'
import { PlatformRevenuePage } from '@/pages/platform/revenue'
import { PlatformFeaturesPage } from '@/pages/platform/features'
import { PlatformStorefrontPage } from '@/pages/platform/storefront'
import { PlatformSettingsPage } from '@/pages/platform/settings'
import { PlatformActivityPage } from '@/pages/platform/activity'
import { TenantDashboardPage } from '@/pages/tenant/dashboard'
import { RentPage } from '@/pages/tenant/rent'
import { BillsPage } from '@/pages/tenant/bills'
import { ComplaintsPage } from '@/pages/tenant/complaints'
import { TenantNoticesPage } from '@/pages/tenant/notices'
import { TenantDocumentsPage } from '@/pages/tenant/documents'
import { TenantAgreementPage } from '@/pages/tenant/agreement'
import { TenantPaymentsPage } from '@/pages/tenant/payments'
import { TenantCollectionsPage } from '@/pages/tenant/collections'
import { TenantSettingsPage } from '@/pages/tenant/settings'
import { AdminPropertiesPage } from '@/pages/admin/properties'
import { AdminPropertyDetailPage } from '@/pages/admin/property-detail'
import { AdminTenantsPage } from '@/pages/admin/tenants'
import { AdminBillingPage } from '@/pages/admin/billing'
import { AdminUtilitiesPage } from '@/pages/admin/utilities'
import { FinanceLayout } from '@/pages/admin/finance/layout'
import { FinanceOverviewPage } from '@/pages/admin/finance/overview'
import { FinancePotsPage } from '@/pages/admin/finance/pots'
import { FinanceTransactionsPage } from '@/pages/admin/finance/transactions'
import { FinanceDebtsPage } from '@/pages/admin/finance/debts'
import { FinancePlannedPage } from '@/pages/admin/finance/planned'
import { AdminPaymentsPage } from '@/pages/admin/payments'
import { AdminComplaintsPage } from '@/pages/admin/complaints'
import { AdminNoticesPage } from '@/pages/admin/notices'
import { AdminStaffPage } from '@/pages/admin/staff'
import { AdminTasksPage } from '@/pages/admin/tasks'
import { AdminCollectionsPage } from '@/pages/admin/collections'
import { AdminCollectionDetailPage } from '@/pages/admin/collection-detail'
import { AdminDocumentsPage } from '@/pages/admin/documents'
import { AdminAgreementsPage } from '@/pages/admin/agreements'
import { AdminImportPage } from '@/pages/admin/import'
import { AdminDevelopersPage } from '@/pages/admin/developers'
import { AdminActivityPage } from '@/pages/admin/activity'
import { AdminSettingsPage } from '@/pages/admin/settings'

/*
 * Loaded on demand rather than with the app.
 *
 * These four are the only screens that draw charts, and the charting library is
 * a few hundred kilobytes on its own. Statically imported it rode along in
 * every first load — including a tenant's phone, which never opens any of
 * them. They resolve into the Suspense boundary in DashboardLayout.
 */
const AdminDashboardPage = lazy(() =>
  import('@/pages/admin/dashboard').then((m) => ({ default: m.AdminDashboardPage }))
)
const FinanceReportsPage = lazy(() =>
  import('@/pages/admin/finance/reports').then((m) => ({ default: m.FinanceReportsPage }))
)
const PlatformOverviewPage = lazy(() =>
  import('@/pages/platform/overview').then((m) => ({ default: m.PlatformOverviewPage }))
)
const PlatformFinancePage = lazy(() =>
  import('@/pages/platform/finance').then((m) => ({ default: m.PlatformFinancePage }))
)

export const router = createBrowserRouter([
  // Public marketing site in a browser tab; the installed app redirects to
  // the launcher instead. See HomeRoute.
  { path: '/', element: <HomeRoute /> },

  // Where the installed app opens (the manifest's start_url): waits for the
  // API, then lands on the right dashboard for the signed-in role.
  { path: '/launch', element: <LaunchPage /> },

  // Design system showcase (Phase 1 deliverable) — public.
  {
    element: <DashboardLayout sections={tenantNav} basePath="/app" />,
    children: [{ path: '/components', element: <ShowcasePage /> }],
  },

  // Auth — redirect signed-in users away.
  {
    element: <PublicOnlyRoute />,
    children: [
      {
        element: <AuthLayout />,
        children: [
          { path: '/login', element: <LoginPage /> },
          { path: '/register', element: <RegisterPage /> },
          { path: '/forgot-password', element: <ForgotPasswordPage /> },
        ],
      },
    ],
  },

  // Profile setup — authenticated, runs before entering the app.
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <AuthLayout />,
        children: [{ path: '/profile-setup', element: <ProfileSetupPage /> }],
      },
    ],
  },

  // Tenant portal.
  {
    element: <ProtectedRoute role="tenant" />,
    children: [
      {
        element: <DashboardLayout sections={tenantNav} basePath="/app" />,
        children: [
          { path: '/app', element: <TenantDashboardPage /> },
          { path: '/app/rent', element: <RentPage /> },
          { path: '/app/bills', element: <BillsPage /> },
          { path: '/app/complaints', element: <ComplaintsPage /> },
          { path: '/app/notices', element: <TenantNoticesPage /> },
          { path: '/app/collections', element: <TenantCollectionsPage /> },
          { path: '/app/agreement', element: <TenantAgreementPage /> },
          { path: '/app/documents', element: <TenantDocumentsPage /> },
          { path: '/app/payments', element: <TenantPaymentsPage /> },
          { path: '/app/settings', element: <TenantSettingsPage /> },
        ],
      },
    ],
  },

  // Admin portal.
  {
    element: <ProtectedRoute role="admin" />,
    children: [
      {
        element: <DashboardLayout sections={adminNav} basePath="/admin" />,
        children: [
          { path: '/admin', element: <AdminDashboardPage /> },
          { path: '/admin/properties', element: <AdminPropertiesPage /> },
          { path: '/admin/properties/:id', element: <AdminPropertyDetailPage /> },
          { path: '/admin/tenants', element: <AdminTenantsPage /> },
          { path: '/admin/billing', element: <AdminBillingPage /> },
          { path: '/admin/utilities', element: <AdminUtilitiesPage /> },
          {
            path: '/admin/finance',
            element: <FinanceLayout />,
            children: [
              { index: true, element: <FinanceOverviewPage /> },
              { path: 'pots', element: <FinancePotsPage /> },
              { path: 'transactions', element: <FinanceTransactionsPage /> },
              { path: 'debts', element: <FinanceDebtsPage /> },
              { path: 'planned', element: <FinancePlannedPage /> },
              { path: 'reports', element: <FinanceReportsPage /> },
            ],
          },
          { path: '/admin/payments', element: <AdminPaymentsPage /> },
          { path: '/admin/complaints', element: <AdminComplaintsPage /> },
          { path: '/admin/notices', element: <AdminNoticesPage /> },
          { path: '/admin/collections', element: <AdminCollectionsPage /> },
          { path: '/admin/collections/:id', element: <AdminCollectionDetailPage /> },
          { path: '/admin/staff', element: <AdminStaffPage /> },
          { path: '/admin/tasks', element: <AdminTasksPage /> },
          { path: '/admin/agreements', element: <AdminAgreementsPage /> },
          { path: '/admin/documents', element: <AdminDocumentsPage /> },
          { path: '/admin/activity', element: <AdminActivityPage /> },
          { path: '/admin/import', element: <AdminImportPage /> },
          { path: '/admin/developers', element: <AdminDevelopersPage /> },
          { path: '/admin/settings', element: <AdminSettingsPage /> },
        ],
      },
    ],
  },

  // Super-admin console — the business behind the product.
  {
    element: <ProtectedRoute role="superadmin" />,
    children: [
      {
        element: <DashboardLayout sections={platformNav} basePath="/platform" unrestricted />,
        children: [
          { path: '/platform', element: <PlatformOverviewPage /> },
          { path: '/platform/customers', element: <PlatformCustomersPage /> },
          { path: '/platform/customers/:id', element: <PlatformCustomerDetailPage /> },
          { path: '/platform/deals', element: <PlatformDealsPage /> },
          { path: '/platform/plans', element: <PlatformPlansPage /> },
          { path: '/platform/revenue', element: <PlatformRevenuePage /> },
          { path: '/platform/finance', element: <PlatformFinancePage /> },
          { path: '/platform/features', element: <PlatformFeaturesPage /> },
          { path: '/platform/storefront', element: <PlatformStorefrontPage /> },
          { path: '/platform/activity', element: <PlatformActivityPage /> },
          { path: '/platform/settings', element: <PlatformSettingsPage /> },
        ],
      },
    ],
  },

  { path: '*', element: <Navigate to="/" replace /> },
])
