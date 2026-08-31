/**
 * The product catalog — every capability that can be switched on for an
 * organization, and every ceiling that can be placed on one.
 *
 * This is the single source of truth: the super-admin plan builder renders from
 * it, the entitlement service enforces against it, and the public pricing page
 * builds its comparison matrix from it. Shipping a new TenantFlow module means
 * adding one entry here — nothing else needs to learn about it.
 */

export type FeatureGroup = 'core' | 'money' | 'operations' | 'growth' | 'platform'

export interface FeatureDef {
  key: string
  label: string
  /** Owner-facing sentence — this is what appears on the pricing page. */
  description: string
  group: FeatureGroup
  /** Part of every plan and not switchable; the product needs it to function. */
  always?: boolean
  /** Suggested state when a brand-new plan is drafted. */
  defaultOn?: boolean
}

export const FEATURE_GROUPS: { key: FeatureGroup; label: string; description: string }[] = [
  { key: 'core', label: 'Core', description: 'The foundation every workspace runs on' },
  { key: 'money', label: 'Money', description: 'Rent, bills, utilities and the ledger' },
  { key: 'operations', label: 'Operations', description: 'Day-to-day running of the portfolio' },
  { key: 'growth', label: 'Growth', description: 'Insight, reach and automation' },
  { key: 'platform', label: 'Platform', description: 'Branding, integrations and support' },
]

export const FEATURES: FeatureDef[] = [
  // ---------------------------------------------------------------- core ---
  {
    key: 'PROPERTIES',
    label: 'Properties & units',
    description: 'Buildings, flats, rooms and their occupancy status.',
    group: 'core',
    always: true,
  },
  {
    key: 'TENANTS',
    label: 'Tenant management',
    description: 'Onboard tenants, issue logins, track agreements and deposits.',
    group: 'core',
    always: true,
  },
  {
    key: 'TENANT_PORTAL',
    label: 'Tenant portal',
    description: 'A private app where tenants see dues, bills and notices.',
    group: 'core',
    defaultOn: true,
  },
  {
    key: 'DASHBOARD_ANALYTICS',
    label: 'Owner dashboard',
    description: 'Collections, occupancy and outstanding dues at a glance.',
    group: 'core',
    defaultOn: true,
  },

  // --------------------------------------------------------------- money ---
  {
    key: 'RENT_MANAGEMENT',
    label: 'Rent management',
    description: 'Monthly rent cycles, due dates, grace periods and penalties.',
    group: 'money',
    defaultOn: true,
  },
  {
    key: 'BILLING',
    label: 'Billing & invoicing',
    description: 'Raise one-off charges, generate rent in bulk, issue receipts.',
    group: 'money',
    defaultOn: true,
  },
  {
    key: 'UTILITY_BILLING',
    label: 'Utility metering',
    description: 'Sub-meter readings with slab, flat or custom electricity rates.',
    group: 'money',
    defaultOn: true,
  },
  {
    key: 'ONLINE_PAYMENTS',
    label: 'Online rent collection',
    description: 'Tenants pay by UPI, card or net banking from their portal.',
    group: 'money',
  },
  {
    key: 'FINANCE',
    label: 'Finance workspace',
    description: 'Pots, ledger, debts and planned expenses for the whole business.',
    group: 'money',
  },
  {
    key: 'COLLECTIONS',
    label: 'Group collections',
    description: 'Split shared costs across tenants and track who has paid.',
    group: 'money',
  },

  // ---------------------------------------------------------- operations ---
  {
    key: 'COMPLAINT_MANAGEMENT',
    label: 'Complaints & maintenance',
    description: 'Tenants raise issues; you triage, assign and close them.',
    group: 'operations',
    defaultOn: true,
  },
  {
    key: 'NOTICES',
    label: 'Notices & announcements',
    description: 'Broadcast to a building, a property or every tenant at once.',
    group: 'operations',
    defaultOn: true,
  },
  {
    key: 'TASKS',
    label: 'To-do & workflows',
    description: 'A running task list fed automatically by overdue rent and complaints.',
    group: 'operations',
  },
  {
    key: 'STAFF',
    label: 'Staff directory',
    description: 'Caretakers, electricians and plumbers with their contact details.',
    group: 'operations',
  },
  {
    key: 'DOCUMENTS',
    label: 'Document vault',
    description: 'Agreements, ID proofs and receipts shared with the right tenant.',
    group: 'operations',
  },
  {
    key: 'AGREEMENTS',
    label: 'Online agreements',
    description: 'Draft a rental agreement, sign it, and have the tenant accept it in their portal.',
    group: 'operations',
  },

  // -------------------------------------------------------------- growth ---
  {
    key: 'REPORTS',
    label: 'Reports & exports',
    description: 'Month-on-month profit and loss, collection reports and CSV exports.',
    group: 'growth',
  },
  {
    key: 'BULK_IMPORT',
    label: 'Bulk import',
    description: 'Move an existing portfolio in from a spreadsheet in one pass.',
    group: 'growth',
  },
  {
    key: 'NOTIFICATIONS',
    label: 'Automated reminders',
    description: 'Due-date and overdue nudges sent without you lifting a finger.',
    group: 'growth',
  },
  {
    key: 'AUDIT_LOG',
    label: 'Audit trail',
    description: 'Every payment correction and edit, with who did it and why.',
    group: 'growth',
  },

  // ------------------------------------------------------------ platform ---
  {
    key: 'WHITE_LABEL',
    label: 'White-label branding',
    description: 'Your logo, your colours, your business name across the app.',
    group: 'platform',
  },
  {
    key: 'API_ACCESS',
    label: 'API access',
    description: 'Programmatic access for accounting and CRM integrations.',
    group: 'platform',
  },
  {
    key: 'PRIORITY_SUPPORT',
    label: 'Priority support',
    description: 'A named contact and a same-business-day response promise.',
    group: 'platform',
  },
  {
    key: 'DEDICATED_ONBOARDING',
    label: 'Guided onboarding',
    description: 'We set the workspace up with you and migrate your data.',
    group: 'platform',
  },
]

export const FEATURE_KEYS = FEATURES.map((f) => f.key)
const featureIndex = new Map(FEATURES.map((f) => [f.key, f]))

export function getFeature(key: string) {
  return featureIndex.get(key)
}

/** Features nobody can switch off — folded into every entitlement set. */
export const ALWAYS_ON_FEATURES = FEATURES.filter((f) => f.always).map((f) => f.key)

/** The set a freshly drafted plan starts from. */
export const DEFAULT_PLAN_FEATURES = FEATURES.filter((f) => f.always || f.defaultOn).map(
  (f) => f.key
)

/* --------------------------------- limits -------------------------------- */

export type LimitKey = 'properties' | 'units' | 'tenants' | 'staff' | 'adminSeats' | 'storageMb'

export interface LimitDef {
  key: LimitKey
  label: string
  /** Unit shown after the number, e.g. "12 properties". */
  noun: string
  description: string
  /** Value used when a plan leaves it unset. */
  fallback: number
}

/** A limit of -1 means unlimited, everywhere in the system. */
export const UNLIMITED = -1

export const LIMITS: LimitDef[] = [
  {
    key: 'properties',
    label: 'Properties',
    noun: 'properties',
    description: 'Buildings the owner can register.',
    fallback: 3,
  },
  {
    key: 'units',
    label: 'Units',
    noun: 'units',
    description: 'Rentable flats or rooms across all properties.',
    fallback: 25,
  },
  {
    key: 'tenants',
    label: 'Active tenants',
    noun: 'tenants',
    description: 'Tenants holding a live agreement at any one time.',
    fallback: 25,
  },
  {
    key: 'staff',
    label: 'Staff records',
    noun: 'staff',
    description: 'Caretakers and vendors in the directory.',
    fallback: 5,
  },
  {
    key: 'adminSeats',
    label: 'Admin seats',
    noun: 'seats',
    description: 'People who can sign in to the owner console.',
    fallback: 1,
  },
  {
    key: 'storageMb',
    label: 'Document storage',
    noun: 'MB',
    description: 'Space for agreements, ID proofs and receipts.',
    fallback: 200,
  },
]

export const LIMIT_KEYS = LIMITS.map((l) => l.key)
const limitIndex = new Map(LIMITS.map((l) => [l.key, l]))

export function getLimit(key: string) {
  return limitIndex.get(key as LimitKey)
}

export type LimitSet = Record<LimitKey, number>

/** Every limit at its catalog fallback — where all limit maths starts. */
export function fallbackLimits(): LimitSet {
  return LIMITS.reduce((acc, l) => {
    acc[l.key] = l.fallback
    return acc
  }, {} as LimitSet)
}

/** Normalize a partial or loosely-typed limit map into a complete one. */
export function normalizeLimits(input?: Record<string, unknown> | null): LimitSet {
  const out = fallbackLimits()
  if (!input) return out
  for (const l of LIMITS) {
    const raw = input[l.key]
    if (raw === null || raw === undefined || raw === '') continue
    const n = Number(raw)
    if (Number.isFinite(n)) out[l.key] = n < 0 ? UNLIMITED : Math.floor(n)
  }
  return out
}

export function isUnlimited(value: number) {
  return value === UNLIMITED || !Number.isFinite(value)
}

/** Keep only keys the catalog knows about — user input never widens the set. */
export function sanitizeFeatures(keys?: unknown): string[] {
  if (!Array.isArray(keys)) return []
  return [...new Set(keys.filter((k): k is string => typeof k === 'string' && featureIndex.has(k)))]
}
