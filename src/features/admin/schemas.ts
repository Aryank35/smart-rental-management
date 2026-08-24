import { z } from 'zod'

const phoneRegex = /^[6-9]\d{9}$/
const phone = z
  .string()
  .trim()
  .transform((v) => v.replace(/^(\+91|0)/, '').replace(/\s|-/g, ''))
  .pipe(z.string().regex(phoneRegex, 'Enter a valid 10-digit mobile number'))

export const propertySchema = z.object({
  name: z.string().trim().min(2, 'Name is required').max(80),
  type: z.enum(['apartment', 'independent-house', 'pg', 'commercial']),
  addressLine: z.string().trim().min(3, 'Address is required').max(160),
  city: z.string().trim().min(2, 'City is required').max(60),
  state: z.string().trim().max(60).optional(),
  pincode: z.string().trim().max(10).optional(),
  notes: z.string().trim().max(500).optional(),
})
export type PropertyInput = z.infer<typeof propertySchema>

export const unitSchema = z.object({
  label: z.string().trim().min(1, 'Unit label is required').max(30),
  floor: z.coerce.number().int().min(-2).max(200),
  bedrooms: z.coerce.number().int().min(0).max(20),
  bathrooms: z.coerce.number().int().min(0).max(20),
  sizeSqft: z.coerce.number().min(0).max(100000),
  rentAmount: z.coerce.number().min(0, 'Rent is required').max(10000000),
  depositAmount: z.coerce.number().min(0).max(10000000),
  furnished: z.enum(['unfurnished', 'semi-furnished', 'fully-furnished']),
  amenities: z.array(z.string()).max(30),
})
export type UnitInput = z.infer<typeof unitSchema>

export const tenantSchema = z.object({
  name: z.string().trim().min(2, 'Name is required').max(60),
  /** Optional — the admin can add it later from the tenant's details. */
  email: z.string().trim().email('Enter a valid email').optional().or(z.literal('')),
  phone,
  password: z
    .string()
    .min(8, 'At least 8 characters')
    .regex(/[A-Za-z]/, 'Include a letter')
    .regex(/\d/, 'Include a number'),
  unitId: z.string().min(1, 'Select a unit'),
  monthlyRent: z.coerce.number().min(0).max(10000000).optional(),
  agreementMonths: z.coerce.number().int().min(1).max(120),
  occupation: z.string().trim().max(80).optional(),
  /** Electricity sub-meter on the unit — optional, addable later in Utilities. */
  subMeterLabel: z.string().trim().max(40).optional(),
  /** Baseline reading: the starting point, never charged as consumption. */
  initialReading: z.coerce.number().min(0).max(100000000).optional(),
})
export type TenantInput = z.infer<typeof tenantSchema>

/**
 * Everything about an onboarded tenant that the admin can still change:
 * contact details, the unit they occupy, the money, the dates, and their
 * login password. Leave the password blank to keep the current one.
 */
export const tenantUpdateSchema = z
  .object({
    name: z.string().trim().min(2, 'Name is required').max(60),
    email: z.string().trim().email('Enter a valid email').optional().or(z.literal('')),
    phone,
    occupation: z.string().trim().max(80).optional().or(z.literal('')),
    /** Blank only for the odd tenancy with no unit attached; never cleared here. */
    unitId: z.string().optional(),
    monthlyRent: z.coerce.number().min(0, 'Rent is required').max(10000000),
    securityDeposit: z.coerce.number().min(0).max(10000000),
    movedInAt: z.string().min(1, 'Move-in date is required'),
    agreementEndsAt: z.string().min(1, 'Agreement end date is required'),
    password: z.string().optional().or(z.literal('')),
  })
  .superRefine((d, ctx) => {
    if (new Date(d.agreementEndsAt) <= new Date(d.movedInAt)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['agreementEndsAt'],
        message: 'Must be after the move-in date',
      })
    }
    if (!d.password) return
    if (d.password.length < 8) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['password'], message: 'At least 8 characters' })
    } else if (!/[A-Za-z]/.test(d.password) || !/\d/.test(d.password)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['password'],
        message: 'Include a letter and a number',
      })
    }
  })
export type TenantUpdateInput = z.infer<typeof tenantUpdateSchema>

export const billSchema = z.object({
  tenantId: z.string().min(1, 'Select a tenant'),
  type: z.enum(['rent', 'electricity', 'water', 'common', 'penalty']),
  period: z.string().trim().min(3, 'Period is required').max(30),
  amount: z.coerce.number().min(1, 'Amount is required').max(10000000),
  dueDate: z.string().min(1, 'Due date is required'),
})
export type BillInput = z.infer<typeof billSchema>

export const noticeSchema = z.object({
  title: z.string().trim().min(4, 'Title is too short').max(120),
  category: z.enum(['maintenance', 'rent', 'community', 'emergency']),
  excerpt: z.string().trim().min(4, 'Summary is required').max(200),
  body: z.string().trim().max(4000).optional(),
})
export type NoticeInput = z.infer<typeof noticeSchema>

/** The signed-in admin's own login details. */
export const accountSchema = z.object({
  name: z.string().trim().min(2, 'Name is required').max(80),
  email: z.string().trim().email('Enter a valid email'),
  phone,
})
export type AccountInput = z.infer<typeof accountSchema>

export const settingsSchema = z.object({
  name: z.string().trim().min(2, 'Name is required').max(80),
  currency: z.string().trim().max(8),
  dueDayOfMonth: z.coerce.number().int().min(1).max(28),
  penaltyPerDay: z.coerce.number().min(0).max(100000),
  graceDays: z.coerce.number().int().min(0).max(60),
  supportEmail: z.string().trim().max(120).optional().or(z.literal('')),
  supportPhone: z.string().trim().max(20).optional().or(z.literal('')),
  allowTenantSelfPayment: z.boolean(),
  tenantPaymentMethods: z.array(z.enum(['UPI', 'Card', 'Net Banking'])),
})
export type SettingsInput = z.infer<typeof settingsSchema>

export const staffSchema = z.object({
  name: z.string().trim().min(2, 'Name is required').max(80),
  phone: phone,
  email: z.string().trim().email('Enter a valid email').optional().or(z.literal('')),
  address: z.string().trim().max(200).optional(),
  profession: z.enum([
    'manager',
    'caretaker',
    'plumber',
    'electrician',
    'cleaner',
    'security',
    'gardener',
    'accountant',
    'other',
  ]),
  availabilityDays: z.array(z.string()).max(7),
  availableFrom: z.string().trim().max(5).optional().or(z.literal('')),
  availableTo: z.string().trim().max(5).optional().or(z.literal('')),
  notes: z.string().trim().max(500).optional(),
  status: z.enum(['active', 'inactive']),
})
export type StaffInput = z.infer<typeof staffSchema>

export const offboardSchema = z.object({
  reason: z.string().trim().min(3, 'Please give a reason').max(300),
  depositDeduction: z.coerce.number().min(0).max(10000000),
  depositDeductionNote: z.string().trim().max(300).optional(),
})
export type OffboardInput = z.infer<typeof offboardSchema>

export const collectionSchema = z.object({
  title: z.string().trim().min(3, 'Title is required').max(120),
  category: z.enum([
    'festival',
    'puja',
    'party',
    'purchase',
    'maintenance',
    'welfare',
    'other',
  ]),
  description: z.string().trim().max(2000).optional(),
  dueDate: z.string().optional(),
  visibility: z.enum(['summary', 'full']),
})
export type CollectionInput = z.infer<typeof collectionSchema>

/** Record a single contribution as paid. */
export const recordEntrySchema = z.object({
  paidAmount: z.coerce.number().min(0, 'Enter an amount').max(10000000),
  method: z.enum(['UPI', 'Card', 'Net Banking', 'Cash']),
  paidOn: z.string().optional(),
  note: z.string().trim().max(300).optional(),
})
export type RecordEntryInput = z.infer<typeof recordEntrySchema>

/** Add a guest (non-member) contributor to a collection. */
export const guestParticipantSchema = z.object({
  name: z.string().trim().min(2, 'Name is required').max(80),
  expectedAmount: z.coerce.number().min(0).max(10000000).optional(),
})
export type GuestParticipantInput = z.infer<typeof guestParticipantSchema>

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword: z
      .string()
      .min(8, 'At least 8 characters')
      .regex(/[A-Za-z]/, 'Include a letter')
      .regex(/\d/, 'Include a number'),
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>
