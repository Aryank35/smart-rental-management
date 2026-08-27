import { api } from '@/lib/api-client'
import type {
  Debt,
  DebtDirection,
  DebtList,
  FinanceCategory,
  FinanceOverview,
  FinanceReports,
  PaymentMethod,
  PlannedExpense,
  PlannedExpenseList,
  Pot,
  PotDetail,
  PotType,
  Recurrence,
  Scope,
  Transaction,
  TransactionPage,
  TransactionType,
} from './types'

/* -------------------------------- overview -------------------------------- */

export const getFinanceOverview = (month?: string) =>
  api.get<FinanceOverview>(`/admin/finance/overview${month ? `?month=${month}` : ''}`)

export const getFinanceReports = (params: { months?: number; month?: string } = {}) => {
  const search = new URLSearchParams()
  if (params.months) search.set('months', String(params.months))
  if (params.month) search.set('month', params.month)
  const qs = search.toString()
  return api.get<FinanceReports>(`/admin/finance/reports${qs ? `?${qs}` : ''}`)
}

/* ---------------------------------- pots ---------------------------------- */

export const getPots = () => api.get<Pot[]>('/admin/finance/pots')

export const getPot = (id: string) => api.get<PotDetail>(`/admin/finance/pots/${id}`)

export interface PotPayload {
  name: string
  description?: string
  type: Exclude<PotType, 'main'>
  categoryId?: string | null
  targetAmount?: number
  targetDate?: string | null
  icon?: string
  color?: string
  /** Money moved out of the Main Pot as soon as the pot exists. */
  initialAllocation?: number
}

export const createPot = (input: PotPayload) => api.post<Pot>('/admin/finance/pots', input)

export const updatePot = (
  id: string,
  input: Partial<PotPayload> & { status?: Pot['status']; sortOrder?: number }
) => api.patch<Pot>(`/admin/finance/pots/${id}`, input)

export const deletePot = (id: string) => api.delete<void>(`/admin/finance/pots/${id}`)

/** Create the suggested starter pots, skipping any the owner already has. */
export const setupDefaultPots = () =>
  api.post<{ created: number; pots: Pot[] }>('/admin/finance/pots/setup-defaults')

/* ------------------------------- allocation ------------------------------- */

export interface AllocatePayload {
  /** Omit to move money out of the Main Pot. */
  fromPotId?: string | null
  toPotId: string
  amount: number
  date?: string
  note?: string
}

export const allocateMoney = (input: AllocatePayload) =>
  api.post<{ transaction: Transaction; from: Pot; to: Pot }>('/admin/finance/allocate', input)

/* ------------------------------ transactions ------------------------------ */

export interface TransactionFilters {
  page?: number
  pageSize?: number
  type?: TransactionType
  potId?: string
  categoryId?: string
  tenantId?: string
  propertyId?: string
  scope?: Scope
  paymentMethod?: PaymentMethod
  month?: string
  from?: string
  to?: string
  search?: string
  includeVoided?: boolean
  sort?: 'date' | 'amount'
  order?: 'asc' | 'desc'
}

/** Drop blanks so an untouched filter never narrows the query. */
export function transactionQueryString(filters: TransactionFilters) {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === null || value === '' || value === false) continue
    search.set(key, String(value))
  }
  return search.toString()
}

export const getTransactions = (filters: TransactionFilters = {}) => {
  const qs = transactionQueryString(filters)
  return api.get<TransactionPage>(`/admin/finance/transactions${qs ? `?${qs}` : ''}`)
}

export interface MovementPayload {
  amount: number
  date?: string
  potId?: string | null
  categoryId?: string | null
  propertyId?: string | null
  scope?: Scope
  tenantId?: string | null
  paymentMethod?: PaymentMethod
  description?: string
  receiptUrl?: string
}

export const createIncome = (input: MovementPayload) =>
  api.post<Transaction>('/admin/finance/income', input)

export interface ExpensePayload extends MovementPayload {
  /** A tenant expense the owner means to get back — raises a receivable. */
  recoverable?: boolean
  /** Marks a plan as recorded once this expense is saved. */
  plannedExpenseId?: string | null
}

export const createExpense = (input: ExpensePayload) =>
  api.post<{ transaction: Transaction; debt: Debt | null }>('/admin/finance/expenses', input)

export const createWithdrawal = (input: MovementPayload) =>
  api.post<Transaction>('/admin/finance/withdrawals', input)

export const setOpeningBalance = (input: { amount: number; date?: string; note?: string }) =>
  api.post<Transaction>('/admin/finance/opening-balance', input)

export const updateTransaction = (id: string, input: MovementPayload) =>
  api.patch<Transaction>(`/admin/finance/transactions/${id}`, input)

export const voidTransaction = (id: string, reason: string) =>
  api.post<Transaction>(`/admin/finance/transactions/${id}/void`, { reason })

/* ------------------------------- categories ------------------------------- */

export const getFinanceCategories = () =>
  api.get<FinanceCategory[]>('/admin/finance/categories')

export const createFinanceCategory = (input: {
  name: string
  kind: 'income' | 'expense'
  icon?: string
}) => api.post<FinanceCategory>('/admin/finance/categories', input)

export const updateFinanceCategory = (
  id: string,
  input: { name?: string; icon?: string; status?: 'active' | 'archived' }
) => api.patch<FinanceCategory>(`/admin/finance/categories/${id}`, input)

/* --------------------------------- debts ---------------------------------- */

export const getDebts = () => api.get<DebtList>('/admin/finance/debts')

export interface DebtPayload {
  direction: DebtDirection
  tenantId?: string | null
  partyName?: string
  amount: number
  categoryId?: string | null
  propertyId?: string | null
  description?: string
  dueDate?: string | null
}

export const createDebt = (input: DebtPayload) => api.post<Debt>('/admin/finance/debts', input)

export const updateDebt = (
  id: string,
  input: Partial<Omit<DebtPayload, 'direction'>> & { status?: Debt['status'] }
) => api.patch<Debt>(`/admin/finance/debts/${id}`, input)

export const settleDebt = (
  id: string,
  input: {
    amount: number
    date?: string
    paymentMethod?: PaymentMethod
    /** Which pot a payable is paid out of; ignored for a receivable. */
    potId?: string | null
    note?: string
  }
) => api.post<{ debt: Debt; transaction: Transaction }>(`/admin/finance/debts/${id}/settle`, input)

/* ---------------------------- planned expenses ---------------------------- */

export const getPlannedExpenses = () => api.get<PlannedExpenseList>('/admin/finance/planned')

export interface PlannedPayload {
  name: string
  description?: string
  expectedAmount: number
  dueMonth: string
  potId?: string | null
  categoryId?: string | null
  propertyId?: string | null
  recurrence?: Recurrence
}

export const createPlannedExpense = (input: PlannedPayload) =>
  api.post<PlannedExpense>('/admin/finance/planned', input)

export const updatePlannedExpense = (
  id: string,
  input: Partial<PlannedPayload> & { status?: PlannedExpense['status'] }
) => api.patch<PlannedExpense>(`/admin/finance/planned/${id}`, input)

export const deletePlannedExpense = (id: string) =>
  api.delete<void>(`/admin/finance/planned/${id}`)
