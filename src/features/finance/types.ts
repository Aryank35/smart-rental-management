/**
 * House money — pots, the ledger, debts and plans.
 *
 * Every figure here is calculated on the server (services/finance-ledger.ts)
 * and rendered as sent. Nothing in the UI adds money up, so the screens can
 * never disagree with the books.
 */

export type PotType = 'main' | 'expense' | 'savings' | 'owner' | 'emergency'
export type PotStatus = 'active' | 'paused' | 'completed' | 'archived'

export type TransactionType =
  | 'income'
  | 'expense'
  | 'transfer'
  | 'owner_withdrawal'
  | 'debt'
  | 'debt_settlement'

/** Which way the money went: in from outside, out of the house, or pot to pot. */
export type TransactionDirection = 'in' | 'out' | 'internal'

export type Scope = 'common' | 'property' | 'tenant' | 'owner'
export type PaymentMethod = 'Cash' | 'Bank' | 'UPI' | 'Card' | 'Net Banking' | 'Other'
export type ReferenceType =
  | 'manual'
  | 'bill'
  | 'billing-run'
  | 'collection'
  | 'debt'
  | 'opening-balance'

export type DebtDirection = 'receivable' | 'payable'
export type DebtStatus = 'pending' | 'partial' | 'settled' | 'cancelled'
export type Recurrence = 'none' | 'monthly' | 'quarterly' | 'half-yearly' | 'yearly'
export type PlanStatus = 'planned' | 'recorded' | 'cancelled'

/* ---------------------------------- pots ---------------------------------- */

export interface Pot {
  id: string
  name: string
  description: string
  type: PotType
  propertyId: string | null
  categoryId: string | null
  /** Everything ever put into this pot, however it arrived. */
  allocated: number
  spent: number
  available: number
  targetAmount: number
  /** How far a savings pot has come, 0–100. Null when it has no target. */
  targetProgress: number | null
  /** How much of what was put in has been used, 0–100+. */
  spendProgress: number
  overspent: boolean
  targetDate: string | null
  icon: string
  color: string
  status: PotStatus
  isSystemPot: boolean
  sortOrder: number
}

export interface PotDetail extends Pot {
  /** This pot's slice of all house money, as a percentage. */
  share: number
  transactions: Transaction[]
}

/* ------------------------------ transactions ------------------------------ */

export interface TransactionAudit {
  action: string
  at: string | null
  byName: string
  reason: string
  details: string
}

export interface Transaction {
  id: string
  type: TransactionType
  direction: TransactionDirection
  amount: number
  date: string
  fromPotId: string | null
  fromPotName: string | null
  toPotId: string | null
  toPotName: string | null
  categoryId: string | null
  categoryName: string
  scope: Scope
  tenantId: string | null
  tenantName: string | null
  propertyId: string | null
  propertyName: string | null
  paymentMethod: PaymentMethod
  description: string
  referenceType: ReferenceType
  referenceId: string | null
  /** Synced rows are corrected where they came from, not in the ledger. */
  editable: boolean
  recoverable: boolean
  debtId: string | null
  receiptUrl: string
  status: 'active' | 'voided'
  voidedAt: string | null
  voidReason: string
  lastAudit: TransactionAudit | null
  /** House balance as at this row — only present when sorted by date. */
  runningBalance: number | null
}

export interface TransactionPage {
  page: number
  pageSize: number
  total: number
  pageCount: number
  rows: Transaction[]
}

/* ------------------------------- categories ------------------------------- */

export interface FinanceCategory {
  id: string
  name: string
  kind: 'income' | 'expense'
  key: string
  icon: string
  isSystem: boolean
  status: 'active' | 'archived'
}

/* --------------------------------- debts ---------------------------------- */

export interface DebtSettlement {
  id: string
  amount: number
  date: string | null
  paymentMethod: PaymentMethod
  note: string
}

export interface Debt {
  id: string
  direction: DebtDirection
  tenantId: string | null
  partyName: string
  amount: number
  settledAmount: number
  outstanding: number
  categoryId: string | null
  categoryName: string
  propertyId: string | null
  description: string
  dueDate: string | null
  status: DebtStatus
  sourceTransactionId: string | null
  settlements: DebtSettlement[]
  createdAt: string | null
}

export interface DebtList {
  receivable: number
  payable: number
  rows: Debt[]
}

/* ---------------------------- planned expenses ---------------------------- */

export interface PlannedExpense {
  id: string
  name: string
  description: string
  expectedAmount: number
  dueMonth: string
  potId: string | null
  potName: string
  categoryId: string | null
  categoryName: string
  propertyId: string | null
  recurrence: Recurrence
  status: PlanStatus
  recordedTransactionId: string | null
  recordedAt: string | null
}

export interface PlannedExpenseList {
  totalPlanned: number
  rows: PlannedExpense[]
}

/* -------------------------------- overview -------------------------------- */

export interface HouseSummary {
  totalCash: number
  unallocated: number
  allocated: number
  totalIncome: number
  totalExpenses: number
  totalOwnerWithdrawals: number
  receivable: number
  payable: number
}

export interface MonthlyStatement {
  month: string
  openingBalance: number
  income: number
  expenses: number
  ownerWithdrawals: number
  /** Income less running costs. Owner withdrawals are not a cost. */
  operatingProfit: number
  netCashFlow: number
  closingBalance: number
}

export interface AllocationSlice {
  potId: string
  name: string
  type: PotType
  amount: number
  share: number
}

export interface FinanceAlert {
  level: 'info' | 'warning' | 'danger'
  code: string
  message: string
  potId?: string
}

/** The self-check: total cash must equal what the pots say they hold. */
export interface Reconciliation {
  balanced: boolean
  totalCash: number
  potTotal: number
  difference: number
}

export interface FinanceOverview {
  month: string
  summary: HouseSummary
  thisMonth: MonthlyStatement
  pots: Pot[]
  allocation: AllocationSlice[]
  alerts: FinanceAlert[]
  upcomingPlanned: PlannedExpense[]
  recentTransactions: Transaction[]
  reconciliation: Reconciliation
  /** True before the owner has set anything up, so the UI can offer to. */
  needsSetup: boolean
}

/* --------------------------------- reports -------------------------------- */

export interface CategoryTotal {
  categoryId: string | null
  name: string
  amount: number
  share: number
}

export interface FinanceReports {
  month: string
  months: string[]
  statement: MonthlyStatement & {
    receivable: number
    payable: number
    allocated: number
    unallocated: number
    incomeByCategory: CategoryTotal[]
    expensesByCategory: CategoryTotal[]
  }
  cashFlow: MonthlyStatement[]
  expensesByCategory: CategoryTotal[]
  incomeByCategory: CategoryTotal[]
  allocation: AllocationSlice[]
}
