import { Schema, model, type InferSchemaType, type Types } from 'mongoose'

/**
 * One tenant's utility bill for one period — the printable, auditable record.
 *
 * Everything needed to explain and print the bill is stored here (readings,
 * rate, method, amounts, names). Nothing is recomputed from the live
 * configuration at read time, so historical bills never change.
 */
/** One sub-meter's contribution to a charge, frozen as billed. */
const meterLineSchema = new Schema(
  {
    meterId: { type: String, default: '' },
    label: { type: String, default: '' },
    /** The main connection whose rate priced this meter. */
    connection: { type: String, default: null },
    connectionId: { type: String, default: null },
    previousReading: { type: Number, default: null },
    currentReading: { type: Number, default: null },
    consumption: { type: Number, default: null },
    rate: { type: Number, default: null },
    amount: { type: Number, default: 0 },
  },
  { _id: false }
)

const electricityLineSchema = new Schema(
  {
    method: { type: String, enum: ['fixed', 'metered', 'none'], required: true },
    previousReading: { type: Number, default: null },
    currentReading: { type: Number, default: null },
    consumption: { type: Number, default: null },
    rate: { type: Number, default: null },
    amount: { type: Number, default: 0 },
    /** Plain-language explanation shown to the tenant, e.g. "90 × ₹8.00". */
    details: { type: String, default: '' },
    /** One entry per sub-meter — a tenant may be billed for several. */
    meters: { type: [meterLineSchema], default: [] },
  },
  { _id: false }
)

const chargeLineSchema = new Schema(
  {
    method: { type: String, enum: ['fixed', 'metered', 'none'], required: true },
    previousReading: { type: Number, default: null },
    currentReading: { type: Number, default: null },
    consumption: { type: Number, default: null },
    /** Share of the property total this tenant carries (metered allocation). */
    share: { type: Number, default: null },
    amount: { type: Number, default: 0 },
    details: { type: String, default: '' },
    meters: { type: [meterLineSchema], default: [] },
  },
  { _id: false }
)

/** One provider connection as it stood when the bill was issued. */
const connectionSchema = new Schema(
  {
    label: { type: String, default: '' },
    previousReading: { type: Number, default: null },
    currentReading: { type: Number, default: null },
    units: { type: Number, default: null },
    amount: { type: Number, default: null },
    rate: { type: Number, default: null },
  },
  { _id: false }
)

/**
 * The property-wide figures behind this bill: what the main meters recorded,
 * what the provider charged, and how much of it the sub-meters accounted for.
 *
 * Frozen onto every bill so a tenant can always see where their rate came from,
 * even years later and even if the meters or configuration change.
 */
const propertyContextSchema = new Schema(
  {
    electricity: {
      mainUnits: { type: Number, default: null },
      mainAmount: { type: Number, default: null },
      rate: { type: Number, default: null },
      allocatedUnits: { type: Number, default: null },
      remainingUnits: { type: Number, default: null },
      connections: { type: [connectionSchema], default: [] },
    },
    water: {
      totalAmount: { type: Number, default: null },
      consumption: { type: Number, default: null },
      allocatedUnits: { type: Number, default: null },
      remainingUnits: { type: Number, default: null },
      connections: { type: [connectionSchema], default: [] },
    },
    common: {
      totalAmount: { type: Number, default: null },
      consumption: { type: Number, default: null },
      connections: { type: [connectionSchema], default: [] },
    },
    tenantCount: { type: Number, default: 0 },
  },
  { _id: false }
)

const utilityBillSchema = new Schema(
  {
    org: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    property: { type: Schema.Types.ObjectId, ref: 'Property', required: true, index: true },
    run: { type: Schema.Types.ObjectId, ref: 'BillingRun', required: true, index: true },
    tenancy: { type: Schema.Types.ObjectId, ref: 'Tenancy', required: true, index: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },

    period: { type: String, required: true },
    periodLabel: { type: String, required: true },
    billNo: { type: String, required: true },
    dueDate: { type: Date, required: true },

    // Denormalized for printing — a bill must render even if records move on.
    tenantName: { type: String, default: '' },
    roomNumber: { type: String, default: '' },
    propertyName: { type: String, default: '' },
    propertyAddress: { type: String, default: '' },

    electricity: { type: electricityLineSchema, required: true },
    water: { type: chargeLineSchema, required: true },
    common: { type: chargeLineSchema, required: true },
    total: { type: Number, required: true },
    /** Property-wide figures behind this bill (main meters, totals, split). */
    propertyContext: { type: propertyContextSchema, default: null },

    status: { type: String, enum: ['draft', 'finalized'], default: 'finalized', index: true },
    /** Ledger rows created for this bill (existing Bill collection). */
    bills: { type: [{ type: Schema.Types.ObjectId, ref: 'Bill' }], default: [] },
    generatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    generatedByName: { type: String, default: '' },
    generatedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
)

// A tenant cannot hold two finalized utility bills for the same period.
utilityBillSchema.index({ tenancy: 1, period: 1 }, { unique: true })

export type UtilityBillDoc = InferSchemaType<typeof utilityBillSchema> & { _id: Types.ObjectId }

export const UtilityBill = model('UtilityBill', utilityBillSchema)
