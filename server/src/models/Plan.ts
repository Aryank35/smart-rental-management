import { Schema, model, type InferSchemaType, type Types } from 'mongoose'
import {
  DEFAULT_PLAN_FEATURES,
  fallbackLimits,
  normalizeLimits,
  type LimitSet,
} from '../config/catalog.js'

/**
 * A sellable package: a price, a set of features, and a set of ceilings.
 *
 * Plans are owned entirely by the super admin. A plan is never edited in place
 * for one customer — per-customer differences live on the Subscription as
 * overrides, so the catalog stays clean and comparable.
 */
const limitsSchema = new Schema(
  {
    properties: { type: Number, default: 3 },
    units: { type: Number, default: 25 },
    tenants: { type: Number, default: 25 },
    staff: { type: Number, default: 5 },
    adminSeats: { type: Number, default: 1 },
    storageMb: { type: Number, default: 200 },
  },
  { _id: false }
)

const planSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    tagline: { type: String, default: '' },
    description: { type: String, default: '' },

    /** How the recurring charge is worked out. */
    billingModel: {
      type: String,
      enum: ['flat', 'per-unit', 'per-tenant'],
      default: 'flat',
    },
    currency: { type: String, default: 'INR' },
    /** Recurring price for the whole workspace (flat model). */
    monthlyPrice: { type: Number, default: 0 },
    /** Yearly price — usually below 12x monthly; that gap is the yearly saving. */
    yearlyPrice: { type: Number, default: 0 },
    /** Added per unit/tenant per month on the metered models. */
    unitPrice: { type: Number, default: 0 },
    /** Charged once at activation. */
    setupFee: { type: Number, default: 0 },
    trialDays: { type: Number, default: 14 },

    features: { type: [String], default: () => [...DEFAULT_PLAN_FEATURES] },
    limits: { type: limitsSchema, default: () => ({}) },

    /** Marketing bullets shown on the pricing card, above the feature list. */
    highlights: { type: [String], default: [] },
    /** e.g. "Most popular" — rendered as a ribbon on the pricing page. */
    badge: { type: String, default: '' },
    /** Design token driving the card accent: primary | info | success | warning. */
    accent: { type: String, default: 'primary' },

    /** Listed on the public pricing page. Private plans are deal-only. */
    isPublic: { type: Boolean, default: true },
    /** Assigned to new signups when the platform allows self-serve signup. */
    isDefault: { type: Boolean, default: false },
    status: { type: String, enum: ['active', 'archived'], default: 'active' },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true }
)

export type PlanDoc = InferSchemaType<typeof planSchema> & { _id: Types.ObjectId }

export const Plan = model('Plan', planSchema)

/**
 * What a plan actually costs for a given cycle, before any deal is applied.
 * Metered models multiply the per-unit rate by the count the caller measured.
 */
export function planBasePrice(plan: PlanDoc, cycle: 'monthly' | 'yearly', quantity = 0) {
  const metered = plan.billingModel === 'flat' ? 0 : (plan.unitPrice ?? 0) * quantity
  if (cycle === 'yearly') {
    // A yearly price of 0 on a paid plan means "no yearly deal" — fall back to 12x.
    const flat = plan.yearlyPrice || (plan.monthlyPrice ?? 0) * 12
    return flat + metered * 12
  }
  return (plan.monthlyPrice ?? 0) + metered
}

export function planLimits(plan: PlanDoc): LimitSet {
  return normalizeLimits((plan.limits as Record<string, unknown>) ?? fallbackLimits())
}

export function toPublicPlan(plan: PlanDoc) {
  return {
    id: plan._id.toString(),
    name: plan.name,
    slug: plan.slug,
    tagline: plan.tagline ?? '',
    description: plan.description ?? '',
    billingModel: plan.billingModel,
    currency: plan.currency ?? 'INR',
    monthlyPrice: plan.monthlyPrice ?? 0,
    yearlyPrice: plan.yearlyPrice ?? 0,
    unitPrice: plan.unitPrice ?? 0,
    setupFee: plan.setupFee ?? 0,
    trialDays: plan.trialDays ?? 0,
    features: plan.features ?? [],
    limits: planLimits(plan),
    highlights: plan.highlights ?? [],
    badge: plan.badge ?? '',
    accent: plan.accent ?? 'primary',
    isPublic: plan.isPublic ?? true,
    isDefault: plan.isDefault ?? false,
    status: plan.status,
    sortOrder: plan.sortOrder ?? 0,
  }
}
