import { Schema, model, type InferSchemaType, type Types } from 'mongoose'

/**
 * One meter's reading for one billing period. Written while a run is a draft,
 * frozen when the run is finalized — it is the evidence behind a tenant's bill.
 */
const meterReadingSchema = new Schema(
  {
    org: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    property: { type: Schema.Types.ObjectId, ref: 'Property', required: true, index: true },
    meter: { type: Schema.Types.ObjectId, ref: 'Meter', required: true, index: true },
    tenancy: { type: Schema.Types.ObjectId, ref: 'Tenancy', default: null, index: true },
    billingRun: { type: Schema.Types.ObjectId, ref: 'BillingRun', default: null, index: true },
    /** Canonical sortable key, e.g. "2026-08". */
    period: { type: String, required: true },
    /** Human label, e.g. "August 2026". */
    periodLabel: { type: String, required: true },
    previousReading: { type: Number, required: true },
    currentReading: { type: Number, required: true },
    consumption: { type: Number, required: true },
    readingDate: { type: Date, default: Date.now },
    status: { type: String, enum: ['draft', 'finalized'], default: 'draft', index: true },
    /**
     * Set when the owner deliberately accepts a current reading below the
     * previous one (meter replaced, reset or rolled over).
     */
    overrideReason: { type: String, default: '' },
    recordedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
)

// One reading per meter per period — re-entering a reading updates this row.
meterReadingSchema.index({ meter: 1, period: 1 }, { unique: true })

export type MeterReadingDoc = InferSchemaType<typeof meterReadingSchema> & {
  _id: Types.ObjectId
}

export const MeterReading = model('MeterReading', meterReadingSchema)
