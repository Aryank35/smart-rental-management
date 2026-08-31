import { z } from 'zod'
import { FEATURE_KEYS, LIMIT_KEYS } from '../config/catalog.js'

const phoneRegex = /^[6-9]\d{9}$/
const normalizePhone = (v: string) => v.replace(/^(\+91|0)/, '').replace(/\s|-/g, '')
const phoneField = z
  .string()
  .trim()
  .transform(normalizePhone)
  .pipe(z.string().regex(phoneRegex, 'Enter a valid 10-digit mobile number'))

/** Only keys the catalog defines — nothing invented by a client gets through. */
const featureList = z.array(z.enum(FEATURE_KEYS as [string, ...string[]])).max(60)

/** A limit map where every key is optional and null means "inherit". */
const limitMap = z
  .object(
    Object.fromEntries(
      LIMIT_KEYS.map((k) => [k, z.coerce.number().int().min(-1).max(1_000_000).nullable().optional()])
    ) as Record<string, z.ZodTypeAny>
  )
  .partial()

const money = z.coerce.number().min(0).max(100_000_000)

/* --------------------------------- plans --------------------------------- */

export const planSchema = z.object({
  name: z.string().trim().min(2).max(60),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2)
    .max(40)
    .regex(/^[a-z0-9-]+$/, 'Use lowercase letters, numbers and hyphens only'),
  tagline: z.string().trim().max(140).default(''),
  description: z.string().trim().max(600).default(''),
  billingModel: z.enum(['flat', 'per-unit', 'per-tenant']).default('flat'),
  currency: z.string().trim().max(6).default('INR'),
  monthlyPrice: money.default(0),
  yearlyPrice: money.default(0),
  unitPrice: money.default(0),
  setupFee: money.default(0),
  trialDays: z.coerce.number().int().min(0).max(365).default(14),
  features: featureList.default([]),
  limits: limitMap.default({}),
  highlights: z.array(z.string().trim().max(120)).max(12).default([]),
  badge: z.string().trim().max(30).default(''),
  accent: z.enum(['primary', 'info', 'success', 'warning', 'destructive']).default('primary'),
  isPublic: z.boolean().default(true),
  isDefault: z.boolean().default(false),
  status: z.enum(['active', 'archived']).default('active'),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
})

export const updatePlanSchema = planSchema.partial()

/* --------------------------------- deals --------------------------------- */

export const dealSchema = z.object({
  title: z.string().trim().min(2).max(120),
  orgId: z.string().trim().optional().nullable(),
  prospect: z
    .object({
      name: z.string().trim().max(80).default(''),
      business: z.string().trim().max(80).default(''),
      email: z.string().trim().max(120).default(''),
      phone: z.string().trim().max(20).default(''),
      city: z.string().trim().max(60).default(''),
      unitCount: z.coerce.number().int().min(0).max(100000).default(0),
    })
    .default({}),
  planId: z.string().trim().min(1, 'Pick a plan'),
  billingCycle: z.enum(['monthly', 'yearly']).default('monthly'),
  pricing: z
    .object({
      mode: z.enum(['plan', 'percent', 'flat', 'custom']).default('plan'),
      percentOff: z.coerce.number().min(0).max(100).default(0),
      amountOff: money.default(0),
      customPrice: money.default(0),
      setupFee: money.default(0),
      durationMonths: z.coerce.number().int().min(0).max(120).default(0),
    })
    .default({}),
  trialDays: z.coerce.number().int().min(0).max(365).default(0),
  extraFeatures: featureList.default([]),
  blockedFeatures: featureList.default([]),
  limitOverrides: limitMap.default({}),
  validUntil: z.string().trim().optional().nullable(),
  status: z.enum(['draft', 'sent', 'accepted', 'declined', 'expired']).optional(),
  terms: z.string().trim().max(2000).default(''),
  notes: z.string().trim().max(2000).default(''),
})

export const updateDealSchema = dealSchema.partial()

/** Turning an accepted deal into a live workspace. */
export const acceptDealSchema = z.object({
  /** Provide these to create the owner login at the same time. */
  createOwner: z.boolean().default(false),
  ownerName: z.string().trim().max(80).optional(),
  ownerEmail: z.string().trim().toLowerCase().optional(),
  ownerPhone: z.string().trim().optional(),
  password: z.string().min(1).optional(),
  orgName: z.string().trim().max(80).optional(),
})

/* ------------------------------ organizations ---------------------------- */

/** Provision a brand-new owner: their workspace, their login, their plan. */
export const createOwnerSchema = z.object({
  ownerName: z.string().trim().min(2).max(80),
  orgName: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email(),
  phone: phoneField,
  /** Handed to the owner; they can change it later. */
  password: z.string().min(1, 'Set a password to share with the owner'),
  planId: z.string().trim().optional(),
  billingCycle: z.enum(['monthly', 'yearly']).default('monthly'),
  trialDays: z.coerce.number().int().min(0).max(365).optional(),
  dealId: z.string().trim().optional(),
  city: z.string().trim().max(60).default(''),
  tags: z.array(z.string().trim().max(24)).max(10).default([]),
  internalNotes: z.string().trim().max(2000).default(''),
  /** Skip the trial and start billing immediately. */
  activateNow: z.boolean().default(false),
})

export const updateOrgSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  status: z.enum(['active', 'suspended', 'archived']).optional(),
  ownerContact: z
    .object({
      name: z.string().trim().max(80).default(''),
      email: z.string().trim().max(120).default(''),
      phone: z.string().trim().max(20).default(''),
      city: z.string().trim().max(60).default(''),
    })
    .partial()
    .optional(),
  branding: z
    .object({
      displayName: z.string().trim().max(60).default(''),
      logoUrl: z.string().trim().max(500).default(''),
      primaryColor: z.string().trim().max(40).default(''),
      accentColor: z.string().trim().max(40).default(''),
      supportNote: z.string().trim().max(300).default(''),
    })
    .partial()
    .optional(),
  tags: z.array(z.string().trim().max(24)).max(10).optional(),
  internalNotes: z.string().trim().max(2000).optional(),
  /** Owner-facing operational defaults, editable from the console too. */
  settings: z
    .object({
      currency: z.string().trim().max(6),
      dueDayOfMonth: z.coerce.number().int().min(1).max(28),
      penaltyPerDay: z.coerce.number().min(0).max(100000),
      graceDays: z.coerce.number().int().min(0).max(31),
      supportEmail: z.string().trim().max(120),
      supportPhone: z.string().trim().max(20),
      allowTenantSelfPayment: z.boolean(),
      tenantPaymentMethods: z.array(z.string().trim().max(30)).max(10),
    })
    .partial()
    .optional(),
})

export const suspendOrgSchema = z.object({
  reason: z.string().trim().max(300).default(''),
})

/**
 * A reason attached to something irreversible.
 *
 * Four characters is the shortest thing that can carry meaning; anything less
 * is someone typing "x" to get past the dialog, which is worse than no field
 * at all because it makes the audit log look diligent while saying nothing.
 */
export const reasonSchema = z.object({
  reason: z.string().trim().min(4, 'Give a reason — it is kept on the record').max(300),
})

/** Deleting a whole workspace. The typed name is the last line of defence. */
export const deleteOrgSchema = z.object({
  reason: z.string().trim().min(8, 'Explain why this workspace is being deleted').max(300),
  confirmName: z.string().trim().min(1, 'Type the workspace name to confirm'),
})

/** Reset an owner's password from the console and hand them the new one. */
export const resetOwnerPasswordSchema = z.object({
  password: z.string().min(1),
})

/* ----------------------------- subscriptions ----------------------------- */

export const subscriptionSchema = z.object({
  planId: z.string().trim().optional(),
  status: z
    .enum(['trialing', 'active', 'past_due', 'suspended', 'cancelled', 'expired'])
    .optional(),
  billingCycle: z.enum(['monthly', 'yearly']).optional(),
  basePrice: money.optional(),
  discountPercent: z.coerce.number().min(0).max(100).optional(),
  discountAmount: money.optional(),
  customPrice: money.nullable().optional(),
  setupFee: money.optional(),
  discountMonths: z.coerce.number().int().min(0).max(120).optional(),
  quantity: z.coerce.number().int().min(0).max(100000).optional(),
  extraFeatures: featureList.optional(),
  blockedFeatures: featureList.optional(),
  limitOverrides: limitMap.optional(),
  trialEndsAt: z.string().trim().nullable().optional(),
  currentPeriodEnd: z.string().trim().nullable().optional(),
  notes: z.string().trim().max(2000).optional(),
  /** Re-read the plan's list price into basePrice before applying discounts. */
  repriceFromPlan: z.boolean().optional(),
})

/* -------------------------------- invoices ------------------------------- */

export const createInvoiceSchema = z.object({
  orgId: z.string().trim().min(1),
  period: z.string().trim().min(2).max(40),
  lines: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(120),
        quantity: z.coerce.number().min(0).max(100000).default(1),
        unitAmount: money.default(0),
      })
    )
    .min(1, 'Add at least one line'),
  discount: money.default(0),
  taxPercent: z.coerce.number().min(0).max(100).default(0),
  dueAt: z.string().trim().optional().nullable(),
  notes: z.string().trim().max(1000).default(''),
})

/** Correct an invoice that has not been paid. Paid ones must be reversed first. */
export const updateInvoiceSchema = z.object({
  period: z.string().trim().min(2).max(40).optional(),
  lines: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(120),
        quantity: z.coerce.number().min(0).max(100000).default(1),
        unitAmount: money.default(0),
      })
    )
    .min(1, 'An invoice needs at least one line')
    .optional(),
  discount: money.optional(),
  taxPercent: z.coerce.number().min(0).max(100).optional(),
  dueAt: z.string().trim().nullable().optional(),
  notes: z.string().trim().max(1000).optional(),
})

/** Undo a recorded payment. A reason is required — this moves real money. */
export const reverseInvoiceSchema = z.object({
  reason: z.string().trim().min(4, 'Explain why this payment is being reversed').max(300),
})

export const markInvoicePaidSchema = z.object({
  method: z.string().trim().max(40).default('Bank transfer'),
  reference: z.string().trim().max(80).default(''),
  paidAt: z.string().trim().optional().nullable(),
})

/* ---------------------------- platform settings -------------------------- */

export const platformSettingsSchema = z.object({
  product: z
    .object({
      name: z.string().trim().min(1).max(40),
      tagline: z.string().trim().max(160),
      supportEmail: z.string().trim().max(120),
      supportPhone: z.string().trim().max(20),
      salesEmail: z.string().trim().max(120),
    })
    .partial()
    .optional(),
  signupMode: z.enum(['invite-only', 'open', 'trial']).optional(),
  defaultPlanId: z.string().trim().nullable().optional(),
  defaultTrialDays: z.coerce.number().int().min(0).max(365).optional(),
  currency: z.string().trim().max(6).optional(),
  billing: z
    .object({
      invoicePrefix: z.string().trim().max(8),
      taxPercent: z.coerce.number().min(0).max(100),
      graceDays: z.coerce.number().int().min(0).max(90),
      autoSuspendOnOverdue: z.boolean(),
      paymentInstructions: z.string().trim().max(1000),
    })
    .partial()
    .optional(),
  landing: z
    .object({
      headline: z.string().trim().max(160),
      subheadline: z.string().trim().max(500),
      primaryCta: z.string().trim().max(40),
      secondaryCta: z.string().trim().max(40),
      showPricing: z.boolean(),
      announcement: z.string().trim().max(200),
      stats: z
        .array(
          z.object({
            label: z.string().trim().max(40),
            value: z.string().trim().max(20),
            suffix: z.string().trim().max(10).default(''),
          })
        )
        .max(6),
      testimonials: z
        .array(
          z.object({
            quote: z.string().trim().max(400),
            name: z.string().trim().max(60),
            role: z.string().trim().max(60),
            location: z.string().trim().max(60),
          })
        )
        .max(12),
      faqs: z
        .array(
          z.object({
            question: z.string().trim().max(160),
            answer: z.string().trim().max(800),
          })
        )
        .max(20),
    })
    .partial()
    .optional(),
})


/* ---------------------------- platform finance --------------------------- */

const CADENCES = ['once', 'monthly', 'yearly'] as const
const CATEGORIES = [
  'Infrastructure',
  'Software & tools',
  'Salaries & contractors',
  'Marketing & sales',
  'Support',
  'Legal & compliance',
  'Office & admin',
  'Other',
] as const

/** A cost of running the platform — one-off or recurring. */
export const expenseSchema = z.object({
  label: z.string().trim().min(2, 'Name the cost').max(120),
  category: z.enum(CATEGORIES).default('Other'),
  vendor: z.string().trim().max(80).default(''),
  amount: money,
  cadence: z.enum(CADENCES).default('once'),
  incurredAt: z.string().trim().nullable().optional(),
  startsOn: z.string().trim().nullable().optional(),
  endsOn: z.string().trim().nullable().optional(),
  active: z.boolean().default(true),
  notes: z.string().trim().max(1000).default(''),
})

export const updateExpenseSchema = expenseSchema.partial().extend({
  /** Optional here — editing a cost is routine, unlike deleting one. */
  reason: z.string().trim().max(300).optional(),
})

/** A prospect asking to be contacted, from the public site. */
export const leadSchema = z.object({
  name: z.string().trim().min(2).max(80),
  business: z.string().trim().max(80).default(''),
  email: z.string().trim().toLowerCase().email(),
  phone: z.string().trim().max(20).default(''),
  unitCount: z.coerce.number().int().min(0).max(100000).default(0),
  planSlug: z.string().trim().max(40).default(''),
  message: z.string().trim().max(1000).default(''),
})
