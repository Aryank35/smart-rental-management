import { Schema, model, type InferSchemaType, type Types } from 'mongoose'

/**
 * What one organization is actually paying for, right now.
 *
 * The plan supplies the baseline; everything negotiated for this particular
 * customer lives here as an override. That split is deliberate — it means a
 * plan can be repriced without disturbing customers already on it, and one
 * customer can be given a feature nobody else has without inventing a plan.
 */
const overrideLimitsSchema = new Schema(
  {
    properties: { type: Number, default: null },
    units: { type: Number, default: null },
    tenants: { type: Number, default: null },
    staff: { type: Number, default: null },
    adminSeats: { type: Number, default: null },
    storageMb: { type: Number, default: null },
  },
  { _id: false }
)

const subscriptionSchema = new Schema(
  {
    org: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, unique: true },
    plan: { type: Schema.Types.ObjectId, ref: 'Plan', required: true, index: true },
    /** The negotiated offer this subscription was created from, if any. */
    deal: { type: Schema.Types.ObjectId, ref: 'Deal', default: null },

    status: {
      type: String,
      enum: ['trialing', 'active', 'past_due', 'suspended', 'cancelled', 'expired'],
      default: 'trialing',
      index: true,
    },
    billingCycle: { type: String, enum: ['monthly', 'yearly'], default: 'monthly' },
    currency: { type: String, default: 'INR' },

    /* ------------------------------- pricing ------------------------------ */
    /** Snapshot of the plan price at the time the subscription was written. */
    basePrice: { type: Number, default: 0 },
    /** Percentage knocked off the base. */
    discountPercent: { type: Number, default: 0 },
    /** Flat amount knocked off, applied after the percentage. */
    discountAmount: { type: Number, default: 0 },
    /** Replaces the computed price outright when set (a hand-struck deal). */
    customPrice: { type: Number, default: null },
    /** Charged once, at activation. */
    setupFee: { type: Number, default: 0 },
    /** Months the discount runs for; 0 means for the life of the account. */
    discountMonths: { type: Number, default: 0 },
    /** Quantity for metered plans — units or tenants, per the plan model. */
    quantity: { type: Number, default: 0 },

    /* ----------------------------- entitlement ---------------------------- */
    /** Granted on top of the plan. */
    extraFeatures: { type: [String], default: [] },
    /** Withheld even though the plan includes them. */
    blockedFeatures: { type: [String], default: [] },
    /** Per-limit overrides; null on a key means "use the plan's value". */
    limitOverrides: { type: overrideLimitsSchema, default: () => ({}) },

    /* ------------------------------- lifecycle ---------------------------- */
    startedAt: { type: Date, default: () => new Date() },
    trialEndsAt: { type: Date, default: null },
    currentPeriodStart: { type: Date, default: () => new Date() },
    currentPeriodEnd: { type: Date, default: null },
    cancelledAt: { type: Date, default: null },
    cancelReason: { type: String, default: '' },
    /** Set when the super admin pauses access without cancelling the account. */
    suspendedAt: { type: Date, default: null },
    suspendReason: { type: String, default: '' },

    notes: { type: String, default: '' },
  },
  { timestamps: true }
)

export type SubscriptionDoc = InferSchemaType<typeof subscriptionSchema> & {
  _id: Types.ObjectId
}

export const Subscription = model('Subscription', subscriptionSchema)

/** The recurring amount after discounts — what the invoice is written for. */
export function effectivePrice(sub: {
  basePrice?: number | null
  discountPercent?: number | null
  discountAmount?: number | null
  customPrice?: number | null
}) {
  if (sub.customPrice !== null && sub.customPrice !== undefined) {
    return Math.max(0, Math.round(sub.customPrice))
  }
  const base = sub.basePrice ?? 0
  const afterPercent = base - (base * (sub.discountPercent ?? 0)) / 100
  return Math.max(0, Math.round(afterPercent - (sub.discountAmount ?? 0)))
}

/** Monthly-equivalent revenue, so yearly and monthly customers compare. */
export function monthlyRecurring(sub: SubscriptionDoc) {
  const price = effectivePrice(sub)
  return sub.billingCycle === 'yearly' ? Math.round(price / 12) : price
}

/** Statuses that count as a paying, access-granted customer. */
export const LIVE_STATUSES = ['trialing', 'active', 'past_due'] as const

export function isLive(status: string) {
  return (LIVE_STATUSES as readonly string[]).includes(status)
}

/** Add one billing cycle to a date, for renewal maths. */
export function advancePeriod(from: Date, cycle: 'monthly' | 'yearly') {
  const next = new Date(from)
  if (cycle === 'yearly') next.setFullYear(next.getFullYear() + 1)
  else next.setMonth(next.getMonth() + 1)
  return next
}
