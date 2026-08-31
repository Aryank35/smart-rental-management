/** Types for the super-admin console — the commercial side of the product. */

export type FeatureGroupKey = 'core' | 'money' | 'operations' | 'growth' | 'platform'

export interface FeatureDef {
  key: string
  label: string
  description: string
  group: FeatureGroupKey
  always?: boolean
  defaultOn?: boolean
}

export interface FeatureGroupDef {
  key: FeatureGroupKey
  label: string
  description: string
}

export type LimitKey = 'properties' | 'units' | 'tenants' | 'staff' | 'adminSeats' | 'storageMb'

export interface LimitDef {
  key: LimitKey
  label: string
  noun: string
  description: string
  fallback: number
}

export interface Catalog {
  groups: FeatureGroupDef[]
  features: FeatureDef[]
  limits: LimitDef[]
}

export type LimitSet = Record<LimitKey, number>
/** null on a key means "inherit from the plan". */
export type LimitOverrides = Partial<Record<LimitKey, number | null>>

export type BillingCycle = 'monthly' | 'yearly'
export type BillingModel = 'flat' | 'per-unit' | 'per-tenant'
export type PlanAccent = 'primary' | 'info' | 'success' | 'warning' | 'destructive'

export interface Plan {
  id: string
  name: string
  slug: string
  tagline: string
  description: string
  billingModel: BillingModel
  currency: string
  monthlyPrice: number
  yearlyPrice: number
  unitPrice: number
  setupFee: number
  trialDays: number
  features: string[]
  limits: LimitSet
  highlights: string[]
  badge: string
  accent: PlanAccent
  isPublic: boolean
  isDefault: boolean
  status: 'active' | 'archived'
  sortOrder: number
  /** Live customers on this plan — present on the console listing only. */
  customers?: number
}

export type SubscriptionStatus =
  | 'trialing'
  | 'active'
  | 'past_due'
  | 'suspended'
  | 'cancelled'
  | 'expired'
  | 'none'

export interface OrgRow {
  id: string
  name: string
  status: 'active' | 'suspended' | 'archived'
  tags: string[]
  onboardedAt: string
  ownerName: string
  ownerEmail: string
  ownerPhone: string
  planName: string
  subscriptionStatus: SubscriptionStatus
  billingCycle: BillingCycle
  trialEndsAt: string | null
  mrr: number
  units: number
  tenants: number
}

export interface OrgSubscription {
  id: string
  planId: string
  planName: string
  status: SubscriptionStatus
  billingCycle: BillingCycle
  basePrice: number
  discountPercent: number
  discountAmount: number
  customPrice: number | null
  setupFee: number
  discountMonths: number
  quantity: number
  effectivePrice: number
  mrr: number
  extraFeatures: string[]
  blockedFeatures: string[]
  limitOverrides: LimitOverrides
  startedAt: string | null
  trialEndsAt: string | null
  currentPeriodEnd: string | null
  notes: string
}

export interface OrgDetail {
  org: {
    id: string
    name: string
    status: 'active' | 'suspended' | 'archived'
    tags: string[]
    internalNotes: string
    onboardedAt: string
    ownerContact: { name: string; email: string; phone: string; city: string }
    branding: {
      displayName: string
      logoUrl: string
      primaryColor: string
      accentColor: string
      supportNote: string
    }
    settings: {
      currency: string
      dueDayOfMonth: number
      penaltyPerDay: number
      graceDays: number
      supportEmail: string
      supportPhone: string
      allowTenantSelfPayment: boolean
      tenantPaymentMethods: string[]
    }
  }
  owner: { id: string; name: string; email: string; phone: string; status: string } | null
  subscription: OrgSubscription | null
  entitlements: { features: string[]; limits: LimitSet }
  usage: Partial<Record<LimitKey, number>>
  invoices: Invoice[]
  deals: Deal[]
}

export type DealStatus = 'draft' | 'sent' | 'accepted' | 'declined' | 'expired'
export type DealPricingMode = 'plan' | 'percent' | 'flat' | 'custom'

export interface Deal {
  id: string
  code: string
  title: string
  orgId: string | null
  orgName?: string
  prospect: {
    name: string
    business: string
    email: string
    phone: string
    city: string
    unitCount: number
  }
  planId: string
  planName?: string
  billingCycle: BillingCycle
  pricing: {
    mode: DealPricingMode
    percentOff: number
    amountOff: number
    customPrice: number
    setupFee: number
    durationMonths: number
  }
  trialDays: number
  extraFeatures: string[]
  blockedFeatures: string[]
  limitOverrides: LimitOverrides
  validUntil: string | null
  status: DealStatus
  terms: string
  notes: string
  createdAt: string
  acceptedAt: string | null
  isOpen: boolean
  listPrice?: number
  dealPrice?: number
}

export type InvoiceStatus = 'draft' | 'due' | 'paid' | 'overdue' | 'void'

export interface Invoice {
  id: string
  number: string
  orgId: string
  orgName: string
  period: string
  lines: { label: string; quantity: number; unitAmount: number; amount: number }[]
  subtotal: number
  discount: number
  taxPercent: number
  tax: number
  total: number
  currency: string
  status: InvoiceStatus
  issuedAt: string | null
  dueAt: string | null
  paidAt: string | null
  method: string
  reference: string
  notes: string
  /** Corrections made after the invoice was issued, oldest first. */
  audit: InvoiceAuditEntry[]
}

export interface InvoiceAuditEntry {
  action: 'issued' | 'edited' | 'paid' | 'payment-corrected' | 'reversed' | 'voided'
  at: string | null
  byName: string
  reason: string
  details: string
}


/* ---------------------------- platform finance --------------------------- */

export type ExpenseCadence = 'once' | 'monthly' | 'yearly'

export interface PlatformExpense {
  id: string
  label: string
  category: string
  vendor: string
  amount: number
  currency: string
  cadence: ExpenseCadence
  /** What this costs in an average month; a yearly cost spread over twelve. */
  monthlyCost: number
  incurredAt: string | null
  startsOn: string | null
  endsOn: string | null
  active: boolean
  notes: string
  audit: InvoiceAuditEntry[]
}

export interface FinanceOverview {
  stats: {
    mrr: number
    arr: number
    committedTrialMrr: number
    burn: number
    netMonthly: number
    grossMargin: number
    cashCollected: number
    outstanding: number
    /** Null while profitable — runway is only meaningful when losing money. */
    runwayMonths: number | null
    customers: number
    breakEvenCustomers: number
    projectedGrowth: number
  }
  series: { month: string; revenue: number; billed: number; costs: number; profit: number }[]
  projection: { month: string; revenue: number; costs: number; profit: number }[]
  byCategory: { category: string; monthly: number; oneOff: number; count: number }[]
  currency: string
}

export interface OrgDeletionImpact {
  name: string
  tally: { label: string; count: number }[]
}

export interface AuditEntry {
  id: string
  actorName: string
  action: string
  targetType: string
  targetId: string
  targetLabel: string
  summary: string
  meta: Record<string, unknown>
  at: string
}

export interface PlatformOverview {
  stats: {
    mrr: number
    arr: number
    trialMrr: number
    customers: number
    trials: number
    totalOrgs: number
    suspended: number
    outstanding: number
    overdueCount: number
    pipelineValue: number
    openDeals: number
    churnRate: number
    arpu: number
  }
  reach: {
    properties: number
    units: number
    tenants: number
    tenantUsers: number
    rentProcessed: number
  }
  revenueByMonth: { month: string; collected: number; billed: number }[]
  signupsByMonth: { month: string; owners: number }[]
  byPlan: { planId: string; name: string; accent: string; customers: number; mrr: number }[]
  topOrgs: {
    orgId: string
    name: string
    planName: string
    status: string
    mrr: number
  }[]
  recentActivity: AuditEntry[]
}

export type SignupMode = 'invite-only' | 'open' | 'trial'

export interface PlatformSettings {
  product: {
    name: string
    tagline: string
    supportEmail: string
    supportPhone: string
    salesEmail: string
  }
  signupMode: SignupMode
  defaultPlanId: string | null
  defaultTrialDays: number
  currency: string
  billing: {
    invoicePrefix: string
    taxPercent: number
    graceDays: number
    autoSuspendOnOverdue: boolean
    paymentInstructions: string
  }
  landing: {
    headline: string
    subheadline: string
    primaryCta: string
    secondaryCta: string
    showPricing: boolean
    announcement: string
    stats: { label: string; value: string; suffix: string }[]
    testimonials: { quote: string; name: string; role: string; location: string }[]
    faqs: { question: string; answer: string }[]
  }
}

/** Handed back once, at provisioning, for the super admin to pass on. */
export interface OwnerCredentials {
  identifier: string
  password: string
}

export interface LandingData {
  settings: PlatformSettings
  plans: Plan[]
  catalog: Catalog
  liveStats: { owners: number; units: number; tenants: number; rentProcessed: number }
}
