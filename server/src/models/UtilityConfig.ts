import { Schema, model, type InferSchemaType, type Types } from 'mongoose'

/**
 * How one property bills its utilities.
 *
 * The five methods the product offers are *presets*: choosing one writes the
 * three component modes below. Nothing downstream branches on `method` — the
 * calculation engine reads only `electricity` / `water` / `common`, so a new
 * billing style is a new preset, not a new code path.
 */
const componentModes = ['fixed', 'metered', 'none'] as const

const utilityConfigSchema = new Schema(
  {
    org: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    property: { type: Schema.Types.ObjectId, ref: 'Property', required: true, unique: true },
    method: {
      type: String,
      enum: ['fixed', 'submeter', 'submeter-water-common', 'submeter-fixed-water-common', 'custom'],
      default: 'submeter',
    },
    electricity: {
      mode: { type: String, enum: componentModes, default: 'metered' },
      /** Charged per tenant when mode is 'fixed'. */
      fixedAmount: { type: Number, default: 0 },
      /** 'derived' = main amount ÷ main units. 'manual' = the rate below. */
      rateSource: { type: String, enum: ['derived', 'manual'], default: 'derived' },
      manualRate: { type: Number, default: 0 },
    },
    water: {
      mode: { type: String, enum: componentModes, default: 'fixed' },
      fixedAmount: { type: Number, default: 0 },
      /** How a metered water bill is split: equally, or by water sub-meter use. */
      allocation: { type: String, enum: ['equal', 'submeter'], default: 'equal' },
    },
    common: {
      mode: { type: String, enum: componentModes, default: 'fixed' },
      fixedAmount: { type: Number, default: 0 },
    },
    /** Day of the month utility bills fall due (defaults to the org setting). */
    dueDayOfMonth: { type: Number, default: 10 },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
)

export type UtilityConfigDoc = InferSchemaType<typeof utilityConfigSchema> & {
  _id: Types.ObjectId
}

export const UtilityConfig = model('UtilityConfig', utilityConfigSchema)
