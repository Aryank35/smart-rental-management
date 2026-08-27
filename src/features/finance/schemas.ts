import { z } from 'zod'

/** House money never runs to crores here, and never below zero. */
const amount = z.coerce.number().positive('Enter an amount greater than zero').max(100000000)
const optionalAmount = z.coerce.number().min(0).max(100000000)

export const potSchema = z.object({
  name: z.string().trim().min(2, 'Give the pot a name').max(50),
  description: z.string().trim().max(300).optional(),
  type: z.enum(['expense', 'savings', 'owner', 'emergency']),
  categoryId: z.string().optional(),
  targetAmount: optionalAmount.optional(),
  targetDate: z.string().optional(),
  icon: z.string().trim().max(40).optional(),
  color: z.string().trim().max(20).optional(),
  initialAllocation: optionalAmount.optional(),
})
export type PotInput = z.infer<typeof potSchema>

export const allocateSchema = z.object({
  fromPotId: z.string().min(1, 'Choose where the money comes from'),
  toPotId: z.string().min(1, 'Choose where the money goes'),
  amount,
  date: z.string().optional(),
  note: z.string().trim().max(200).optional(),
})
export type AllocateInput = z.infer<typeof allocateSchema>

/** Income, expense and owner withdrawal all share this shape. */
export const movementSchema = z.object({
  amount,
  date: z.string().optional(),
  potId: z.string().optional(),
  categoryId: z.string().optional(),
  scope: z.enum(['common', 'property', 'tenant', 'owner']).optional(),
  tenantId: z.string().optional(),
  propertyId: z.string().optional(),
  paymentMethod: z.enum(['Cash', 'Bank', 'UPI', 'Card', 'Net Banking', 'Other']).optional(),
  description: z.string().trim().max(300).optional(),
  recoverable: z.boolean().optional(),
  plannedExpenseId: z.string().optional(),
})
export type MovementInput = z.infer<typeof movementSchema>

export const debtSchema = z
  .object({
    direction: z.enum(['receivable', 'payable']),
    tenantId: z.string().optional(),
    partyName: z.string().trim().max(80).optional(),
    amount,
    categoryId: z.string().optional(),
    description: z.string().trim().max(300).optional(),
    dueDate: z.string().optional(),
  })
  .refine((v) => !!v.tenantId || (v.partyName ?? '').trim().length >= 2, {
    message: 'Choose a tenant or type who this is with',
    path: ['partyName'],
  })
export type DebtInput = z.infer<typeof debtSchema>

export const settleSchema = z.object({
  amount,
  date: z.string().optional(),
  paymentMethod: z.enum(['Cash', 'Bank', 'UPI', 'Card', 'Net Banking', 'Other']).optional(),
  potId: z.string().optional(),
  note: z.string().trim().max(200).optional(),
})
export type SettleInput = z.infer<typeof settleSchema>

export const plannedSchema = z.object({
  name: z.string().trim().min(2, 'Give the plan a name').max(80),
  description: z.string().trim().max(300).optional(),
  expectedAmount: amount,
  dueMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Choose the month this is expected in'),
  potId: z.string().optional(),
  categoryId: z.string().optional(),
  recurrence: z.enum(['none', 'monthly', 'quarterly', 'half-yearly', 'yearly']).optional(),
})
export type PlannedInput = z.infer<typeof plannedSchema>

export const openingBalanceSchema = z.object({
  amount: optionalAmount,
  date: z.string().optional(),
  note: z.string().trim().max(200).optional(),
})
export type OpeningBalanceInput = z.infer<typeof openingBalanceSchema>

export const voidSchema = z.object({
  reason: z.string().trim().min(4, 'Say why this is being reversed').max(300),
})
export type VoidInput = z.infer<typeof voidSchema>
