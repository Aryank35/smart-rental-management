import { api } from '@/lib/api-client'
import type {
  AuditEntry,
  Catalog,
  Deal,
  ExpenseCadence,
  FinanceOverview,
  OrgDeletionImpact,
  PlatformExpense,
  Invoice,
  LandingData,
  LimitOverrides,
  LimitSet,
  OrgDetail,
  OrgRow,
  OwnerCredentials,
  Plan,
  PlatformOverview,
  PlatformSettings,
} from './types'

/** Super-admin API. Every path here is behind the `superadmin` role. */

const BASE = '/platform'

/* --------------------------------- reads --------------------------------- */

export const getOverview = () => api.get<PlatformOverview>(`${BASE}/overview`)
export const getCatalog = () => api.get<Catalog>(`${BASE}/catalog`)

export const getPlans = async () => (await api.get<{ plans: Plan[] }>(`${BASE}/plans`)).plans
export const getOrgs = async () => (await api.get<{ orgs: OrgRow[] }>(`${BASE}/orgs`)).orgs
export const getOrg = (id: string) => api.get<OrgDetail>(`${BASE}/orgs/${id}`)
export const getDeals = async () => (await api.get<{ deals: Deal[] }>(`${BASE}/deals`)).deals
export const getInvoices = async () =>
  (await api.get<{ invoices: Invoice[] }>(`${BASE}/invoices`)).invoices
export const getSettings = async () =>
  (await api.get<{ settings: PlatformSettings }>(`${BASE}/settings`)).settings
export const getAudit = async (params?: { action?: string; orgId?: string; limit?: number }) => {
  const query = new URLSearchParams()
  if (params?.action) query.set('action', params.action)
  if (params?.orgId) query.set('orgId', params.orgId)
  if (params?.limit) query.set('limit', String(params.limit))
  const suffix = query.toString() ? `?${query}` : ''
  return (await api.get<{ logs: AuditEntry[] }>(`${BASE}/audit${suffix}`)).logs
}

/* --------------------------------- plans --------------------------------- */

export type PlanInput = Omit<Plan, 'id' | 'customers' | 'limits'> & { limits: LimitSet }

export const createPlan = async (input: PlanInput) =>
  (await api.post<{ plan: Plan }>(`${BASE}/plans`, input)).plan

export const updatePlan = async (id: string, input: Partial<PlanInput>) =>
  (await api.put<{ plan: Plan }>(`${BASE}/plans/${id}`, input)).plan

export const duplicatePlan = async (id: string) =>
  (await api.post<{ plan: Plan }>(`${BASE}/plans/${id}/duplicate`)).plan

export const deletePlan = (id: string, reason: string) =>
  api.delete<{ ok: true }>(`${BASE}/plans/${id}`, { body: { reason } })

/* ------------------------------ organizations ---------------------------- */

export interface CreateOwnerInput {
  ownerName: string
  orgName: string
  email: string
  phone: string
  password: string
  planId?: string
  billingCycle: 'monthly' | 'yearly'
  trialDays?: number
  dealId?: string
  city?: string
  tags?: string[]
  internalNotes?: string
  activateNow?: boolean
}

export const createOwner = (input: CreateOwnerInput) =>
  api.post<{
    org: { id: string; name: string }
    credentials: OwnerCredentials
  }>(`${BASE}/orgs`, input)

export const updateOrg = (id: string, input: Record<string, unknown>) =>
  api.put<{ ok: true }>(`${BASE}/orgs/${id}`, input)

export const suspendOrg = (id: string, reason: string) =>
  api.post<{ ok: true }>(`${BASE}/orgs/${id}/suspend`, { reason })

export const restoreOrg = (id: string) => api.post<{ ok: true }>(`${BASE}/orgs/${id}/restore`)

export const resetOwnerPassword = (id: string, password: string) =>
  api.post<{ credentials: OwnerCredentials }>(`${BASE}/orgs/${id}/owner-password`, { password })

export interface SubscriptionInput {
  planId?: string
  status?: string
  billingCycle?: 'monthly' | 'yearly'
  basePrice?: number
  discountPercent?: number
  discountAmount?: number
  customPrice?: number | null
  setupFee?: number
  discountMonths?: number
  quantity?: number
  extraFeatures?: string[]
  blockedFeatures?: string[]
  limitOverrides?: LimitOverrides
  trialEndsAt?: string | null
  currentPeriodEnd?: string | null
  notes?: string
  repriceFromPlan?: boolean
}

export const updateSubscription = (orgId: string, input: SubscriptionInput) =>
  api.put<{ ok: true; effectivePrice: number }>(`${BASE}/orgs/${orgId}/subscription`, input)

export const generateInvoice = async (orgId: string) =>
  (await api.post<{ invoice: Invoice }>(`${BASE}/orgs/${orgId}/invoice`)).invoice

/* --------------------------------- deals --------------------------------- */

export type DealInput = Omit<
  Deal,
  'id' | 'code' | 'createdAt' | 'acceptedAt' | 'isOpen' | 'planName' | 'orgName' | 'listPrice' | 'dealPrice'
>

export const createDeal = async (input: Partial<DealInput>) =>
  (await api.post<{ deal: Deal }>(`${BASE}/deals`, input)).deal

export const updateDeal = async (id: string, input: Partial<DealInput>) =>
  (await api.put<{ deal: Deal }>(`${BASE}/deals/${id}`, input)).deal

export const deleteDeal = (id: string, reason: string) =>
  api.delete<{ ok: true }>(`${BASE}/deals/${id}`, { body: { reason } })

export interface AcceptDealInput {
  createOwner?: boolean
  ownerName?: string
  ownerEmail?: string
  ownerPhone?: string
  password?: string
  orgName?: string
}

export const acceptDeal = (id: string, input: AcceptDealInput) =>
  api.post<{ ok: true; orgId: string | null; credentials: OwnerCredentials | null }>(
    `${BASE}/deals/${id}/accept`,
    input
  )

/* -------------------------------- invoices ------------------------------- */

export interface InvoiceInput {
  orgId: string
  period: string
  lines: { label: string; quantity: number; unitAmount: number }[]
  discount?: number
  taxPercent?: number
  dueAt?: string | null
  notes?: string
}

export const createInvoice = async (input: InvoiceInput) =>
  (await api.post<{ invoice: Invoice }>(`${BASE}/invoices`, input)).invoice

export const updateInvoice = async (
  id: string,
  input: Partial<InvoiceInput> & { lines?: InvoiceInput['lines'] }
) => (await api.put<{ invoice: Invoice }>(`${BASE}/invoices/${id}`, input)).invoice

/** Undo a recorded payment. The reason is kept on the invoice. */
export const reverseInvoicePayment = (id: string, reason: string) =>
  api.post<{ ok: true }>(`${BASE}/invoices/${id}/reverse`, { reason })

export const markInvoicePaid = (
  id: string,
  input: { method: string; reference?: string; paidAt?: string | null }
) => api.post<{ ok: true }>(`${BASE}/invoices/${id}/paid`, input)

export const voidInvoice = (id: string) => api.post<{ ok: true }>(`${BASE}/invoices/${id}/void`)


/* ---------------------------- platform finance --------------------------- */

export const getFinanceOverview = (months = 12) =>
  api.get<FinanceOverview>(`${BASE}/finance/overview?months=${months}`)

export const getExpenses = async () =>
  (await api.get<{ expenses: PlatformExpense[]; categories: string[] }>(`${BASE}/finance/expenses`))

export interface ExpenseInput {
  label: string
  category: string
  vendor?: string
  amount: number
  cadence: ExpenseCadence
  incurredAt?: string | null
  startsOn?: string | null
  endsOn?: string | null
  active?: boolean
  notes?: string
  reason?: string
}

export const createExpense = async (input: ExpenseInput) =>
  (await api.post<{ expense: PlatformExpense }>(`${BASE}/finance/expenses`, input)).expense

export const updateExpense = async (id: string, input: Partial<ExpenseInput>) =>
  (await api.put<{ expense: PlatformExpense }>(`${BASE}/finance/expenses/${id}`, input)).expense

export const deleteExpense = (id: string, reason: string) =>
  api.delete<{ ok: true }>(`${BASE}/finance/expenses/${id}`, { body: { reason } })

/* ------------------------- deletion & reopening -------------------------- */

export const getOrgDeletionImpact = (id: string) =>
  api.get<OrgDeletionImpact>(`${BASE}/orgs/${id}/deletion-impact`)

export const deleteOrg = (id: string, input: { reason: string; confirmName: string }) =>
  api.delete<{ ok: true; name: string; summary: string }>(`${BASE}/orgs/${id}`, { body: input })

export const reopenDeal = async (id: string, reason: string) =>
  (await api.post<{ deal: Deal }>(`${BASE}/deals/${id}/reopen`, { reason })).deal

export const deleteInvoice = (id: string, reason: string) =>
  api.delete<{ ok: true }>(`${BASE}/invoices/${id}`, { body: { reason } })

export const pruneAudit = (input: { reason: string; beforeDays: number }) =>
  api.post<{ ok: true; removed: number }>(`${BASE}/audit/prune`, input)

export const resetLanding = (reason: string) =>
  api.post<{ ok: true }>(`${BASE}/settings/reset-landing`, { reason })

/* -------------------------------- settings ------------------------------- */

export const updateSettings = async (input: Partial<PlatformSettings> & { defaultPlanId?: string | null }) =>
  (await api.put<{ settings: PlatformSettings }>(`${BASE}/settings`, input)).settings

/* --------------------------- public (no auth) ---------------------------- */

export const getLanding = () => api.get<LandingData>('/public/landing', { auth: false })

export interface LeadInput {
  name: string
  business?: string
  email: string
  phone?: string
  unitCount?: number
  planSlug?: string
  message?: string
}

export const submitLead = (input: LeadInput) =>
  api.post<{ ok: true; reference: string }>('/public/leads', input, { auth: false })
