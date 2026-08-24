import { Schema, model, type InferSchemaType, type Types } from 'mongoose'

/**
 * A physical meter. Either the property's `main` meter (what the provider bills
 * the owner for) or a tenant `sub` meter fitted to one unit.
 *
 * `lastReading` is the carry-forward source: the next period's *previous*
 * reading is always `lastReading ?? initialReading`, so the owner never types a
 * previous reading by hand. It advances only when a billing run is finalized.
 */
const meterSchema = new Schema(
  {
    org: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    property: { type: Schema.Types.ObjectId, ref: 'Property', required: true, index: true },
    kind: { type: String, enum: ['electricity', 'water', 'common'], required: true },
    scope: { type: String, enum: ['main', 'sub'], required: true },
    /** Serial / identifier written on the meter, e.g. "SM-102". */
    label: { type: String, required: true, trim: true },
    /** Sub-meters belong to a unit; main meters do not. */
    unit: { type: Schema.Types.ObjectId, ref: 'Unit', default: null, index: true },
    /**
     * For sub-meters: which main meter (provider connection) feeds this one.
     * A property may have several. Set it and the tenant is charged that
     * connection's rate; leave it and they pay the blended property rate.
     */
    parentMeter: { type: Schema.Types.ObjectId, ref: 'Meter', default: null, index: true },
    /** Baseline captured when the meter was fitted or the tenant moved in. */
    initialReading: { type: Number, required: true, default: 0 },
    initialReadingDate: { type: Date, default: Date.now },
    /** Latest finalized reading. Null until the first run is finalized. */
    lastReading: { type: Number, default: null },
    lastReadingDate: { type: Date, default: null },
    status: { type: String, enum: ['active', 'inactive'], default: 'active' },
    notes: { type: String, default: '' },
  },
  { timestamps: true }
)

meterSchema.index({ org: 1, property: 1, kind: 1, scope: 1 })

export type MeterDoc = InferSchemaType<typeof meterSchema> & { _id: Types.ObjectId }

export const Meter = model('Meter', meterSchema)

/** The reading this meter starts the next billing period from. */
export function baselineReading(meter: Pick<MeterDoc, 'lastReading' | 'initialReading'>) {
  return meter.lastReading ?? meter.initialReading ?? 0
}
