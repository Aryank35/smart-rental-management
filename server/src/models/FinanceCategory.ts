import { Schema, model, type InferSchemaType, type Types } from 'mongoose'

/**
 * A label for what money was for — "Rent", "Plumbing", "Property tax".
 *
 * Seeded once per organization (see services/finance-sync.ensureFinanceSetup)
 * and freely editable afterwards. Seeded rows carry a `key` so the sync jobs
 * can find the category they need without matching on a name the owner is
 * allowed to change.
 */
const financeCategorySchema = new Schema(
  {
    org: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    name: { type: String, required: true, trim: true },
    /** Which side of the ledger this category belongs to. */
    kind: { type: String, enum: ['income', 'expense'], required: true, index: true },
    /** Stable identifier for seeded categories, e.g. "rent". Blank when custom. */
    key: { type: String, default: '', trim: true },
    icon: { type: String, default: 'Tag' },
    /** Seeded categories cannot be deleted, only renamed or archived. */
    isSystem: { type: Boolean, default: false },
    status: { type: String, enum: ['active', 'archived'], default: 'active', index: true },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true }
)

// A seeded category exists at most once per org; custom categories have key ''
// and are exempt, so the owner may add as many as they like.
financeCategorySchema.index(
  { org: 1, key: 1 },
  { unique: true, partialFilterExpression: { key: { $gt: '' } } }
)
financeCategorySchema.index({ org: 1, kind: 1, status: 1 })

export type FinanceCategoryDoc = InferSchemaType<typeof financeCategorySchema> & {
  _id: Types.ObjectId
}

export const FinanceCategory = model('FinanceCategory', financeCategorySchema)
