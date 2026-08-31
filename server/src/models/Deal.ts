import { Schema, model, type InferSchemaType, type Types } from 'mongoose'

/**
 * A negotiated offer for one prospect or existing customer.
 *
 * A deal is the sales artefact: it captures who it is for, what they get, what
 * they pay and until when. Accepting a deal is what creates or rewrites the
 * subscription — which keeps the terms you agreed and the access you granted
 * from ever drifting apart.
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

const dealSchema = new Schema(
  {
    /** Short human-quotable reference, e.g. "TF-2026-0042". */
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    title: { type: String, required: true, trim: true },

    /** Who it is for. An org is set once the customer exists in the system. */
    org: { type: Schema.Types.ObjectId, ref: 'Organization', default: null, index: true },
    prospect: {
      name: { type: String, default: '' },
      business: { type: String, default: '' },
      email: { type: String, default: '' },
      phone: { type: String, default: '' },
      city: { type: String, default: '' },
      /** Rough portfolio size — drives the metered price on the quote. */
      unitCount: { type: Number, default: 0 },
    },

    plan: { type: Schema.Types.ObjectId, ref: 'Plan', required: true },
    billingCycle: { type: String, enum: ['monthly', 'yearly'], default: 'monthly' },

    /* -------------------------------- terms ------------------------------- */
    pricing: {
      /** plan = list price · percent/flat = discount off list · custom = fixed. */
      mode: { type: String, enum: ['plan', 'percent', 'flat', 'custom'], default: 'plan' },
      percentOff: { type: Number, default: 0 },
      amountOff: { type: Number, default: 0 },
      customPrice: { type: Number, default: 0 },
      setupFee: { type: Number, default: 0 },
      /** Months the discount holds; 0 means for the life of the account. */
      durationMonths: { type: Number, default: 0 },
    },
    trialDays: { type: Number, default: 0 },

    /** Sweeteners: features handed over on top of the plan. */
    extraFeatures: { type: [String], default: [] },
    /** Features deliberately withheld, e.g. a cut-down bespoke package. */
    blockedFeatures: { type: [String], default: [] },
    limitOverrides: { type: overrideLimitsSchema, default: () => ({}) },

    validUntil: { type: Date, default: null },
    status: {
      type: String,
      enum: ['draft', 'sent', 'accepted', 'declined', 'expired'],
      default: 'draft',
      index: true,
    },
    /** Free-text terms shown on the quote. */
    terms: { type: String, default: '' },
    notes: { type: String, default: '' },

    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    sentAt: { type: Date, default: null },
    acceptedAt: { type: Date, default: null },
    closedAt: { type: Date, default: null },
  },
  { timestamps: true }
)

export type DealDoc = InferSchemaType<typeof dealSchema> & { _id: Types.ObjectId }

export const Deal = model('Deal', dealSchema)

/**
 * Turn a deal's pricing terms into the discount fields a subscription carries.
 * `listPrice` is the plan price for the deal's cycle, already computed.
 */
export function dealToPricing(deal: DealDoc, listPrice: number) {
  const p = deal.pricing
  switch (p?.mode) {
    case 'percent':
      return {
        basePrice: listPrice,
        discountPercent: p!.percentOff ?? 0,
        discountAmount: 0,
        customPrice: null as number | null,
      }
    case 'flat':
      return {
        basePrice: listPrice,
        discountPercent: 0,
        discountAmount: p!.amountOff ?? 0,
        customPrice: null as number | null,
      }
    case 'custom':
      return {
        basePrice: listPrice,
        discountPercent: 0,
        discountAmount: 0,
        customPrice: p!.customPrice ?? 0,
      }
    default:
      return {
        basePrice: listPrice,
        discountPercent: 0,
        discountAmount: 0,
        customPrice: null as number | null,
      }
  }
}

/** Expired deals are still readable, but can no longer be accepted. */
export function isDealOpen(deal: DealDoc) {
  if (deal.status !== 'draft' && deal.status !== 'sent') return false
  if (deal.validUntil && new Date(deal.validUntil).getTime() < Date.now()) return false
  return true
}
