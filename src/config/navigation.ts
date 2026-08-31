import {
  Bell,
  Building2,
  Contact,
  CreditCard,
  FileSignature,
  FileText,
  Gauge,
  HandCoins,
  Import,
  Handshake,
  LayoutDashboard,
  ListTodo,
  MessageSquareWarning,
  PiggyBank,
  Receipt,
  ScrollText,
  Settings,
  Terminal,
  SlidersHorizontal,
  Tags,
  Users,
  Wallet,
  Zap,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  label: string
  to: string
  icon: LucideIcon
  /**
   * Catalog feature key. When set, the item is hidden unless the workspace's
   * plan includes it (see `filterNavByFeatures`). Items with no key are part
   * of every plan.
   */
  feature?: string
  /** Show this item in the mobile bottom navigation (max ~5). */
  mobile?: boolean
}

export interface NavSection {
  title?: string
  items: NavItem[]
}

/** Tenant portal navigation (Phases 3–9). */
export const tenantNav: NavSection[] = [
  {
    items: [
      { label: 'Dashboard', to: '/app', icon: LayoutDashboard, mobile: true },
      { label: 'Rent', to: '/app/rent', icon: Wallet, feature: 'RENT_MANAGEMENT', mobile: true },
      { label: 'Bills', to: '/app/bills', icon: Zap, feature: 'BILLING', mobile: true },
      {
        label: 'Complaints',
        to: '/app/complaints',
        icon: MessageSquareWarning,
        feature: 'COMPLAINT_MANAGEMENT',
        mobile: true,
      },
    ],
  },
  {
    title: 'More',
    items: [
      { label: 'Notices', to: '/app/notices', icon: Bell, feature: 'NOTICES' },
      { label: 'Collections', to: '/app/collections', icon: HandCoins, feature: 'COLLECTIONS' },
      { label: 'Agreement', to: '/app/agreement', icon: FileSignature, feature: 'AGREEMENTS' },
      { label: 'Documents', to: '/app/documents', icon: FileText, feature: 'DOCUMENTS' },
      { label: 'Payments', to: '/app/payments', icon: Receipt, feature: 'BILLING' },
      { label: 'Settings', to: '/app/settings', icon: Settings },
    ],
  },
]

/** Admin (landlord) portal navigation (Phases 10–22). */
export const adminNav: NavSection[] = [
  {
    items: [
      { label: 'Dashboard', to: '/admin', icon: LayoutDashboard, mobile: true },
      { label: 'Properties', to: '/admin/properties', icon: Building2, mobile: true },
      { label: 'Tenants', to: '/admin/tenants', icon: Users, mobile: true },
      { label: 'Billing', to: '/admin/billing', icon: CreditCard, feature: 'BILLING', mobile: true },
      { label: 'Finance', to: '/admin/finance', icon: PiggyBank, feature: 'FINANCE', mobile: true },
      { label: 'Utilities', to: '/admin/utilities', icon: Zap, feature: 'UTILITY_BILLING' },
    ],
  },
  {
    title: 'Operations',
    items: [
      { label: 'To-do', to: '/admin/tasks', icon: ListTodo, feature: 'TASKS' },
      { label: 'Payments', to: '/admin/payments', icon: Receipt, feature: 'BILLING' },
      {
        label: 'Complaints',
        to: '/admin/complaints',
        icon: MessageSquareWarning,
        feature: 'COMPLAINT_MANAGEMENT',
      },
      { label: 'Notices', to: '/admin/notices', icon: Bell, feature: 'NOTICES' },
      { label: 'Collections', to: '/admin/collections', icon: HandCoins, feature: 'COLLECTIONS' },
      { label: 'Staff', to: '/admin/staff', icon: Contact, feature: 'STAFF' },
      { label: 'Agreements', to: '/admin/agreements', icon: FileSignature, feature: 'AGREEMENTS' },
      { label: 'Documents', to: '/admin/documents', icon: FileText, feature: 'DOCUMENTS' },
      { label: 'Activity', to: '/admin/activity', icon: ScrollText, feature: 'AUDIT_LOG' },
      { label: 'Settings', to: '/admin/settings', icon: Settings },
    ],
  },
  {
    title: 'Data',
    items: [
      { label: 'Import', to: '/admin/import', icon: Import, feature: 'BULK_IMPORT' },
      { label: 'API access', to: '/admin/developers', icon: Terminal, feature: 'API_ACCESS' },
    ],
  },
]

/**
 * Super-admin console navigation — the business behind the product.
 * Never filtered by entitlements: the platform owner holds everything.
 */
export const platformNav: NavSection[] = [
  {
    items: [
      { label: 'Overview', to: '/platform', icon: Gauge, mobile: true },
      { label: 'Customers', to: '/platform/customers', icon: Building2, mobile: true },
      { label: 'Deals', to: '/platform/deals', icon: Handshake, mobile: true },
      { label: 'Plans', to: '/platform/plans', icon: Tags, mobile: true },
      { label: 'Revenue', to: '/platform/revenue', icon: Receipt, mobile: true },
      { label: 'Finance', to: '/platform/finance', icon: PiggyBank },
    ],
  },
  {
    title: 'Product',
    items: [
      { label: 'Feature catalog', to: '/platform/features', icon: SlidersHorizontal },
      { label: 'Storefront', to: '/platform/storefront', icon: Wallet },
      { label: 'Activity log', to: '/platform/activity', icon: ScrollText },
      { label: 'Settings', to: '/platform/settings', icon: Settings },
    ],
  },
]
