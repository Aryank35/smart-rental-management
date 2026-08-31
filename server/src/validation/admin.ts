import { z } from 'zod'

const phoneRegex = /^[6-9]\d{9}$/
const normalizePhone = (v: string) => v.replace(/^(\+91|0)/, '').replace(/\s|-/g, '')
const phoneField = z
  .string()
  .trim()
  .transform(normalizePhone)
  .pipe(z.string().regex(phoneRegex, 'Enter a valid 10-digit mobile number'))

/* ------------------------------ Properties ------------------------------ */

export const createPropertySchema = z.object({
  name: z.string().trim().min(2).max(80),
  type: z.enum(['apartment', 'independent-house', 'pg', 'commercial']).default('apartment'),
  addressLine: z.string().trim().min(3).max(160),
  city: z.string().trim().min(2).max(60),
  state: z.string().trim().max(60).optional().default(''),
  pincode: z.string().trim().max(10).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
})

export const updatePropertySchema = createPropertySchema.partial()

/* -------------------------------- Units --------------------------------- */

export const createUnitSchema = z.object({
  label: z.string().trim().min(1).max(30),
  floor: z.coerce.number().int().min(-2).max(200).default(0),
  bedrooms: z.coerce.number().int().min(0).max(20).default(1),
  bathrooms: z.coerce.number().int().min(0).max(20).default(1),
  sizeSqft: z.coerce.number().min(0).max(100000).default(0),
  rentAmount: z.coerce.number().min(0).max(10000000),
  depositAmount: z.coerce.number().min(0).max(10000000).default(0),
  furnished: z.enum(['unfurnished', 'semi-furnished', 'fully-furnished']).default('unfurnished'),
  amenities: z.array(z.string().trim().max(40)).max(30).optional().default([]),
  status: z.enum(['vacant', 'occupied', 'maintenance']).optional(),
})

export const updateUnitSchema = createUnitSchema.partial()

/* ------------------------------- Tenants -------------------------------- */

/** Optional email: blank/missing comes through as undefined so it is left unset. */
const optionalEmail = z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
  z.string().trim().toLowerCase().email().optional()
)

export const createTenantSchema = z.object({
  name: z.string().trim().min(2).max(60),
  email: optionalEmail,
  phone: phoneField,
  /** No length or character rules — any non-empty password is accepted. */
  password: z.string().min(1),
  unitId: z.string().min(1),
  moveInDate: z.coerce.date().optional(),
  agreementMonths: z.coerce.number().int().min(1).max(120).default(11),
  /** Override the unit's default rent/deposit for this tenancy, if provided. */
  monthlyRent: z.coerce.number().min(0).max(10000000).optional(),
  securityDeposit: z.coerce.number().min(0).max(10000000).optional(),
  occupation: z.string().trim().max(80).optional(),
  /** The owner's private nickname for this tenant. Never shown to them. */
  referenceName: z.string().trim().max(40).optional(),
  /** Generate the first (current-month) rent bill on creation. */
  generateFirstRent: z.boolean().default(true),
  /** Electricity sub-meter fitted to the tenant's unit, if any. */
  subMeterLabel: z.string().trim().max(40).optional(),
  /** Baseline reading. It is a starting point, never billed as consumption. */
  initialReading: z.coerce.number().min(0).max(100000000).optional(),
  /** Aadhaar / ID proof. Optional — never blocks registration. */
  aadhaar: z
    .object({
      fileName: z.string().trim().min(1).max(200),
      mimeType: z.string().trim().min(1).max(120),
      dataUrl: z.string().min(1),
      sizeBytes: z.coerce.number().min(0).default(0),
    })
    .optional(),
})

export const updateTenantSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  /** '' clears the email; omitted leaves it as-is. */
  email: z.union([z.literal(''), z.string().trim().toLowerCase().email()]).optional(),
  phone: phoneField.optional(),
  occupation: z.string().trim().max(80).optional(),
  referenceName: z.string().trim().max(40).optional(),
  status: z.enum(['active', 'inactive']).optional(),
  monthlyRent: z.coerce.number().min(0).max(10000000).optional(),
  securityDeposit: z.coerce.number().min(0).max(10000000).optional(),
  movedInAt: z.coerce.date().optional(),
  agreementEndsAt: z.coerce.date().optional(),
  /** Transfer the tenant to a different vacant unit. */
  unitId: z.string().min(1).optional(),
  /** Reset the tenant's login password. */
  password: z.string().min(1).optional(),
})

/* -------------------------------- Bills --------------------------------- */

export const createBillSchema = z.object({
  tenantId: z.string().min(1),
  type: z.enum(['rent', 'electricity', 'water', 'common', 'penalty']),
  period: z.string().trim().min(3).max(30),
  amount: z.coerce.number().min(0).max(10000000),
  dueDate: z.coerce.date(),
})

/** Correct a bill after the fact. Only unpaid bills may be edited. */
export const updateBillSchema = z.object({
  tenantId: z.string().min(1).optional(),
  type: z.enum(['rent', 'electricity', 'water', 'common', 'penalty']).optional(),
  period: z.string().trim().min(3).max(30).optional(),
  amount: z.coerce.number().min(0).max(10000000).optional(),
  dueDate: z.coerce.date().optional(),
})

/** Reversing a recorded payment always needs a written reason. */
export const markUnpaidSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(4, 'Explain why this payment is being reversed')
    .max(300),
})

export const markPaidSchema = z.object({
  method: z.enum(['UPI', 'Card', 'Net Banking', 'Cash']).default('Cash'),
  paidOn: z.coerce.date().optional(),
})

/* ------------------------------- Offboard ------------------------------- */

export const offboardSchema = z.object({
  reason: z.string().trim().min(3, 'Please give a reason').max(300),
  /** Amount to deduct from the security deposit for damages/mishaps. */
  depositDeduction: z.coerce.number().min(0).max(10000000).optional().default(0),
  depositDeductionNote: z.string().trim().max(300).optional().default(''),
})

/* -------------------------------- Staff --------------------------------- */

const PROFESSIONS = [
  'manager',
  'caretaker',
  'plumber',
  'electrician',
  'cleaner',
  'security',
  'gardener',
  'accountant',
  'other',
] as const

export const createStaffSchema = z.object({
  name: z.string().trim().min(2, 'Name is required').max(80),
  phone: phoneField,
  email: z.string().trim().toLowerCase().email().optional().or(z.literal('')),
  address: z.string().trim().max(200).optional().default(''),
  profession: z.enum(PROFESSIONS).default('other'),
  availabilityDays: z.array(z.string()).max(7).optional().default([]),
  availableFrom: z.string().trim().max(5).optional().default(''),
  availableTo: z.string().trim().max(5).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
  status: z.enum(['active', 'inactive']).optional(),
})

export const updateStaffSchema = createStaffSchema.partial()

/* ----------------------------- Collections ------------------------------ */

const COLLECTION_CATEGORIES = [
  'festival',
  'puja',
  'party',
  'purchase',
  'maintenance',
  'welfare',
  'other',
] as const

/** A participant chosen when creating/adding to a collection. */
export const participantSchema = z
  .object({
    userId: z.string().min(1).optional(),
    name: z.string().trim().max(80).optional(),
    role: z.enum(['owner', 'tenant', 'guest']).default('tenant'),
    expectedAmount: z.coerce.number().min(0).max(10000000).optional().default(0),
  })
  // The owner is resolved server-side (the authenticated admin), so it needs
  // neither a userId nor a name; every other role needs one or the other.
  .refine((p) => p.role === 'owner' || !!p.userId || !!p.name, {
    message: 'A participant needs a member or a name.',
  })

export const createCollectionSchema = z.object({
  title: z.string().trim().min(3, 'Title is required').max(120),
  category: z.enum(COLLECTION_CATEGORIES).default('festival'),
  description: z.string().trim().max(2000).optional().default(''),
  dueDate: z.coerce.date().optional(),
  visibility: z.enum(['summary', 'full']).default('summary'),
  participants: z.array(participantSchema).min(1, 'Add at least one contributor').max(500),
})

export const updateCollectionSchema = z.object({
  title: z.string().trim().min(3).max(120).optional(),
  category: z.enum(COLLECTION_CATEGORIES).optional(),
  description: z.string().trim().max(2000).optional(),
  dueDate: z.coerce.date().nullable().optional(),
  visibility: z.enum(['summary', 'full']).optional(),
  status: z.enum(['open', 'closed', 'cancelled']).optional(),
})

/** Record (or revert) a single contribution entry. */
export const recordEntrySchema = z.object({
  status: z.enum(['pending', 'paid']).optional(),
  paidAmount: z.coerce.number().min(0).max(10000000).optional(),
  method: z.enum(['UPI', 'Card', 'Net Banking', 'Cash']).optional(),
  paidOn: z.coerce.date().optional(),
  note: z.string().trim().max(300).optional(),
  expectedAmount: z.coerce.number().min(0).max(10000000).optional(),
})

/* ------------------------------ Complaints ------------------------------ */

export const updateComplaintSchema = z.object({
  status: z.enum(['open', 'in-progress', 'resolved', 'closed']).optional(),
  assignedTo: z.string().trim().max(80).nullable().optional(),
  resolutionNote: z.string().trim().max(1000).nullable().optional(),
})

/* ------------------------------- Notices -------------------------------- */

export const createNoticeSchema = z.object({
  title: z.string().trim().min(4).max(120),
  category: z.enum(['maintenance', 'rent', 'community', 'emergency']),
  excerpt: z.string().trim().min(4).max(200),
  body: z.string().trim().max(4000).optional().default(''),
  date: z.coerce.date().optional(),
})

export const updateNoticeSchema = createNoticeSchema.partial()

/* ------------------------------ Documents ------------------------------- */

export const createDocumentSchema = z.object({
  title: z.string().trim().min(2).max(120),
  category: z.enum(['agreement', 'receipt', 'id-proof', 'notice', 'other']).default('other'),
  fileName: z.string().trim().min(1).max(200),
  mimeType: z.string().trim().min(1).max(120),
  dataUrl: z.string().min(1),
  sizeBytes: z.coerce.number().min(0).default(0),
  audience: z.enum(['all', 'tenant']).default('all'),
  tenantId: z.string().nullable().optional(),
})

/** File contents stay put — only the metadata around them is editable. */
export const updateDocumentSchema = z.object({
  title: z.string().trim().min(2).max(120).optional(),
  category: z.enum(['agreement', 'receipt', 'id-proof', 'notice', 'other']).optional(),
  audience: z.enum(['all', 'tenant']).optional(),
  tenantId: z.string().nullable().optional(),
})

/* ------------------------------- Settings ------------------------------- */

export const updateSettingsSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  settings: z
    .object({
      currency: z.string().trim().max(8).optional(),
      dueDayOfMonth: z.coerce.number().int().min(1).max(28).optional(),
      penaltyPerDay: z.coerce.number().min(0).max(100000).optional(),
      graceDays: z.coerce.number().int().min(0).max(60).optional(),
      supportEmail: z.string().trim().max(120).optional(),
      supportPhone: z.string().trim().max(20).optional(),
      allowTenantSelfPayment: z.boolean().optional(),
      tenantPaymentMethods: z.array(z.enum(['UPI', 'Card', 'Net Banking'])).optional(),
    })
    .optional(),
})
