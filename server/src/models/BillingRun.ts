import { Schema, model, type InferSchemaType, type Types } from 'mongoose'

/**
 * One month of utility billing for one property: a draft the owner fills in,
 * previews, and then finalizes into per-tenant `UtilityBill` records.
 *
 * `configSnapshot` freezes the property's billing configuration at the moment
 * the run was opened, so changing the configuration later never re-prices a
 * period that has already been billed.
 */
const auditEntrySchema = new Schema(
  {
    action: { type: String, required: true }, // opened | saved | finalized | reopened | corrected
    by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    byName: { type: String, default: '' },
    at: { type: Date, default: Date.now },
    reason: { type: String, default: '' },
    details: { type: String, default: '' },
  },
  { _id: false }
)

/**
 * One provider connection's figures for this period. A property may be fed by
 * several main meters; each carries its own readings and its own bill.
 */
const runMainSchema = new Schema(
  {
    meter: { type: Schema.Types.ObjectId, ref: 'Meter', required: true },
    kind: { type: String, enum: ['electricity', 'water', 'common'], required: true },
    label: { type: String, default: '' },
    previousReading: { type: Number, default: null },
    currentReading: { type: Number, default: null },
    units: { type: Number, default: null },
    amount: { type: Number, default: null },
    /** Resolved at finalization (electricity, derived mode). */
    rate: { type: Number, default: null },
  },
  { _id: false }
)

const billingRunSchema = new Schema(
  {
    org: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    property: { type: Schema.Types.ObjectId, ref: 'Property', required: true, index: true },
    propertyName: { type: String, default: '' },
    /** Canonical sortable key, e.g. "2026-08". */
    period: { type: String, required: true },
    periodLabel: { type: String, required: true },
    status: { type: String, enum: ['draft', 'finalized'], default: 'draft', index: true },
    dueDate: { type: Date, required: true },

    /** The billing configuration as it stood when this run was opened. */
    configSnapshot: { type: Schema.Types.Mixed, required: true },

    /** Every main meter billed this period, across all three utilities. */
    mains: { type: [runMainSchema], default: [] },

    /**
     * Property-wide electricity totals. With main meters these are the sum of
     * `mains`; without any, the owner types the units and amount here directly.
     */
    electricity: {
      mainPreviousReading: { type: Number, default: null },
      mainCurrentReading: { type: Number, default: null },
      /** Units the provider billed. Derived from the readings when both exist. */
      mainUnits: { type: Number, default: null },
      /** The final amount on the provider's bill. */
      mainAmount: { type: Number, default: null },
      /** Blended rate across every connection, resolved at finalization. */
      rate: { type: Number, default: null },
    },
    water: {
      previousReading: { type: Number, default: null },
      currentReading: { type: Number, default: null },
      consumption: { type: Number, default: null },
      /** Total water amount to distribute (metered mode). */
      totalAmount: { type: Number, default: null },
    },
    common: {
      previousReading: { type: Number, default: null },
      currentReading: { type: Number, default: null },
      consumption: { type: Number, default: null },
      totalAmount: { type: Number, default: null },
    },

    totals: {
      electricity: { type: Number, default: 0 },
      water: { type: Number, default: 0 },
      common: { type: Number, default: 0 },
      grand: { type: Number, default: 0 },
      tenantCount: { type: Number, default: 0 },
    },

    audit: { type: [auditEntrySchema], default: [] },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    finalizedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    finalizedAt: { type: Date, default: null },
  },
  { timestamps: true }
)

// One run per property per period — this is what stops duplicate billing.
billingRunSchema.index({ org: 1, property: 1, period: 1 }, { unique: true })

export type BillingRunDoc = InferSchemaType<typeof billingRunSchema> & { _id: Types.ObjectId }

export const BillingRun = model('BillingRun', billingRunSchema)
