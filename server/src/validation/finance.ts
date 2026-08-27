import { z } from 'zod'

/** House money never runs to crores here, and never below zero. */
const amount = z.coerce.number().min(0).max(100000000)
const positiveAmount = z.coerce.number().positive('Enter an amount greater than zero').max(100000000)
const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier')
const optionalId = objectId.nullable().optional()
const monthKey = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use a YYYY-MM month')

const paymentMethod = z.enum(['Cash', 'Bank', 'UPI', 'Card', 'Net Banking', 'Other'])
const scope = z.enum(['common', 'property', 'tenant', 'owner'])
const potType = z.enum(['expense', 'savings', 'owner', 'emergency'])

/* ---------------------------------- pots ---------------------------------- */

export const createPotSchema = z.object({
  name: z.string().trim().min(2, 'Give the pot a name').max(50),
  description: z.string().trim().max(300).optional().default(''),
  type: potType.default('expense'),
  propertyId: optionalId,
  categoryId: optionalId,
  targetAmount: amount.optional().default(0),
  targetDate: z.coerce.date().nullable().optional(),
  icon: z.string().trim().max(40).optional().default('Wallet'),
  color: z.string().trim().max(20).optional().default('primary'),
  /** Money to move from the Main Pot as soon as the pot exists. */
  initialAllocation: amount.optional().default(0),
})

export const updatePotSchema = z.object({
  name: z.string().trim().min(2).max(50).optional(),
  description: z.string().trim().max(300).optional(),
  type: potType.optional(),
  propertyId: optionalId,
  categoryId: optionalId,
  targetAmount: amount.optional(),
  targetDate: z.coerce.date().nullable().optional(),
  icon: z.string().trim().max(40).optional(),
  color: z.string().trim().max(20).optional(),
  status: z.enum(['active', 'paused', 'completed', 'archived']).optional(),
  sortOrder: z.coerce.number().int().min(-1).max(999).optional(),
})

/* ------------------------------- allocation ------------------------------- */

export const allocateSchema = z.object({
  /** Omit to move money out of the Main Pot. */
  fromPotId: optionalId,
  toPotId: objectId,
  amount: positiveAmount,
  date: z.coerce.date().optional(),
  note: z.string().trim().max(200).optional().default(''),
})

/* ------------------------------ transactions ------------------------------ */

const transactionBase = {
  amount: positiveAmount,
  date: z.coerce.date().optional(),
  potId: optionalId,
  categoryId: optionalId,
  propertyId: optionalId,
  scope: scope.optional(),
  tenantId: optionalId,
  paymentMethod: paymentMethod.optional(),
  description: z.string().trim().max(300).optional().default(''),
  receiptUrl: z.string().trim().max(2000).optional().default(''),
}

export const createIncomeSchema = z.object(transactionBase)

export const createExpenseSchema = z.object({
  ...transactionBase,
  /** A tenant expense the owner intends to get back, raised as a receivable. */
  recoverable: z.boolean().optional().default(false),
  /** Marks a planned expense as recorded once this expense is saved. */
  plannedExpenseId: optionalId,
})

export const createWithdrawalSchema = z.object({
  ...transactionBase,
  note: z.string().trim().max(300).optional(),
})

export const updateTransactionSchema = z.object({
  amount: positiveAmount.optional(),
  date: z.coerce.date().optional(),
  potId: optionalId,
  categoryId: optionalId,
  propertyId: optionalId,
  scope: scope.optional(),
  tenantId: optionalId,
  paymentMethod: paymentMethod.optional(),
  description: z.string().trim().max(300).optional(),
  receiptUrl: z.string().trim().max(2000).optional(),
})

export const voidTransactionSchema = z.object({
  reason: z.string().trim().min(4, 'Give a reason for reversing this').max(300),
})

/** Everything the transaction list can be narrowed by. */
export const transactionQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).optional().default(25),
  type: z.enum(['income', 'expense', 'transfer', 'owner_withdrawal', 'debt', 'debt_settlement']).optional(),
  potId: objectId.optional(),
  categoryId: objectId.optional(),
  tenantId: objectId.optional(),
  propertyId: objectId.optional(),
  scope: scope.optional(),
  paymentMethod: paymentMethod.optional(),
  month: monthKey.optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  search: z.string().trim().max(120).optional(),
  /** Voided rows are hidden unless asked for. */
  includeVoided: z.coerce.boolean().optional().default(false),
  sort: z.enum(['date', 'amount']).optional().default('date'),
  order: z.enum(['asc', 'desc']).optional().default('desc'),
})

/* ------------------------------- categories ------------------------------- */

export const createCategorySchema = z.object({
  name: z.string().trim().min(2, 'Give the category a name').max(50),
  kind: z.enum(['income', 'expense']),
  icon: z.string().trim().max(40).optional().default('Tag'),
})

export const updateCategorySchema = z.object({
  name: z.string().trim().min(2).max(50).optional(),
  icon: z.string().trim().max(40).optional(),
  status: z.enum(['active', 'archived']).optional(),
})

/* ---------------------------------- debts --------------------------------- */

export const createDebtSchema = z
  .object({
    direction: z.enum(['receivable', 'payable']),
    tenantId: optionalId,
    partyName: z.string().trim().max(80).optional().default(''),
    amount: positiveAmount,
    categoryId: optionalId,
    propertyId: optionalId,
    description: z.string().trim().max(300).optional().default(''),
    dueDate: z.coerce.date().nullable().optional(),
  })
  .refine((v) => !!v.tenantId || v.partyName.trim().length >= 2, {
    message: 'Choose a tenant or type who this is with',
    path: ['partyName'],
  })

export const updateDebtSchema = z.object({
  partyName: z.string().trim().min(2).max(80).optional(),
  amount: positiveAmount.optional(),
  categoryId: optionalId,
  description: z.string().trim().max(300).optional(),
  dueDate: z.coerce.date().nullable().optional(),
  status: z.enum(['pending', 'partial', 'settled', 'cancelled']).optional(),
})

export const settleDebtSchema = z.object({
  amount: positiveAmount,
  date: z.coerce.date().optional(),
  paymentMethod: paymentMethod.optional(),
  /** Which pot a payable is paid out of; ignored for a receivable. */
  potId: optionalId,
  note: z.string().trim().max(200).optional().default(''),
})

/* ---------------------------- planned expenses ---------------------------- */

export const createPlannedSchema = z.object({
  name: z.string().trim().min(2, 'Give the plan a name').max(80),
  description: z.string().trim().max(300).optional().default(''),
  expectedAmount: positiveAmount,
  dueMonth: monthKey,
  potId: optionalId,
  categoryId: optionalId,
  propertyId: optionalId,
  recurrence: z.enum(['none', 'monthly', 'quarterly', 'half-yearly', 'yearly']).optional().default('none'),
})

export const updatePlannedSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(300).optional(),
  expectedAmount: positiveAmount.optional(),
  dueMonth: monthKey.optional(),
  potId: optionalId,
  categoryId: optionalId,
  recurrence: z.enum(['none', 'monthly', 'quarterly', 'half-yearly', 'yearly']).optional(),
  status: z.enum(['planned', 'recorded', 'cancelled']).optional(),
})

/* --------------------------------- reports -------------------------------- */

export const overviewQuerySchema = z.object({
  month: monthKey.optional(),
  propertyId: objectId.optional(),
})

export const reportQuerySchema = z.object({
  months: z.coerce.number().int().min(1).max(24).optional().default(6),
  month: monthKey.optional(),
  propertyId: objectId.optional(),
})

/** Recording where the house started, before the app was keeping the books. */
export const openingBalanceSchema = z.object({
  amount: amount,
  date: z.coerce.date().optional(),
  note: z.string().trim().max(200).optional().default(''),
})
