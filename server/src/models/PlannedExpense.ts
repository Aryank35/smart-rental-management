import { Schema, model, type InferSchemaType, type Types } from 'mongoose'

/**
 * Something the owner knows is coming — property tax in December, painting in
 * October — recorded so the money can be set aside for it.
 *
 * A plan is never money. It carries no pot movement and appears in no total
 * until the owner records the real expense, at which point the plan is marked
 * recorded and (if recurring) rolls forward to its next due month.
 */
const plannedExpenseSchema = new Schema(
  {
    org: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    property: { type: Schema.Types.ObjectId, ref: 'Property', default: null, index: true },

    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: '' },
    expectedAmount: { type: Number, required: true, min: 0 },

    /** The month this is expected in, as a sortable key, e.g. "2026-12". */
    dueMonth: { type: String, required: true, index: true },
    pot: { type: Schema.Types.ObjectId, ref: 'Pot', default: null, index: true },
    category: { type: Schema.Types.ObjectId, ref: 'FinanceCategory', default: null },

    recurrence: {
      type: String,
      enum: ['none', 'monthly', 'quarterly', 'half-yearly', 'yearly'],
      default: 'none',
    },

    status: {
      type: String,
      enum: ['planned', 'recorded', 'cancelled'],
      default: 'planned',
      index: true,
    },
    /** The actual expense that fulfilled this plan, once one is recorded. */
    recordedTransaction: {
      type: Schema.Types.ObjectId,
      ref: 'FinanceTransaction',
      default: null,
    },
    recordedAt: { type: Date, default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
)

plannedExpenseSchema.index({ org: 1, status: 1, dueMonth: 1 })

export type PlannedExpenseDoc = InferSchemaType<typeof plannedExpenseSchema> & {
  _id: Types.ObjectId
}

export const PlannedExpense = model('PlannedExpense', plannedExpenseSchema)
