import { Schema, model, type InferSchemaType, type Types } from 'mongoose'

/**
 * One movement of house money — the single source of truth for every figure
 * the Finance screens show.
 *
 * The whole model rests on `fromPot` / `toPot`, where `null` means "outside the
 * house":
 *
 *   income            null  →  main pot        cash in
 *   expense           pot   →  null            cash out
 *   transfer          pot   →  pot             cash unchanged
 *   owner_withdrawal  pot   →  null            cash out
 *   debt_settlement   null  →  main pot        money owed to us, received
 *                     pot   →  null            money we owed, paid
 *   debt              null  →  null            a memo; nothing moved yet
 *
 * Because a transfer names a pot on *both* sides, moving money between pots can
 * never change the total — the arithmetic makes it impossible rather than a
 * rule somebody has to remember. Every balance in the app is a sum over these
 * two fields; nothing caches a total.
 */
const transactionAuditSchema = new Schema(
  {
    action: { type: String, required: true }, // created | edited | voided
    at: { type: Date, default: Date.now },
    by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    byName: { type: String, default: '' },
    reason: { type: String, default: '' },
    details: { type: String, default: '' },
  },
  { _id: false }
)

const financeTransactionSchema = new Schema(
  {
    org: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    /** Optional tag — which property this movement belongs to. */
    property: { type: Schema.Types.ObjectId, ref: 'Property', default: null, index: true },

    type: {
      type: String,
      enum: ['income', 'expense', 'transfer', 'owner_withdrawal', 'debt', 'debt_settlement'],
      required: true,
      index: true,
    },
    /** Always positive. Direction lives in `fromPot` / `toPot`, never in the sign. */
    amount: { type: Number, required: true, min: 0 },
    date: { type: Date, required: true, index: true },

    /** Where the money left. Null = it came from outside the house. */
    fromPot: { type: Schema.Types.ObjectId, ref: 'Pot', default: null, index: true },
    /** Where the money landed. Null = it left the house. */
    toPot: { type: Schema.Types.ObjectId, ref: 'Pot', default: null, index: true },

    category: { type: Schema.Types.ObjectId, ref: 'FinanceCategory', default: null, index: true },

    /** Who the money was spent on / collected for. */
    scope: {
      type: String,
      enum: ['common', 'property', 'tenant', 'owner'],
      default: 'common',
      index: true,
    },
    tenant: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },

    paymentMethod: {
      type: String,
      enum: ['Cash', 'Bank', 'UPI', 'Card', 'Net Banking', 'Other'],
      default: 'Cash',
    },
    description: { type: String, trim: true, default: '' },

    /**
     * What produced this row, when it was not typed by hand. Together with
     * `referenceId` this is the idempotency key that stops a rent payment or a
     * finalized billing run from being counted twice.
     */
    referenceType: {
      type: String,
      enum: ['manual', 'bill', 'billing-run', 'collection', 'debt', 'opening-balance'],
      default: 'manual',
      index: true,
    },
    referenceId: { type: String, default: null },

    /** A tenant expense the owner intends to recover; creates a receivable. */
    recoverable: { type: Boolean, default: false },
    debt: { type: Schema.Types.ObjectId, ref: 'Debt', default: null, index: true },

    receiptUrl: { type: String, default: '' },

    /**
     * Voided rows stay on file and drop out of every total — a financial record
     * is corrected in the open, not deleted.
     */
    status: { type: String, enum: ['active', 'voided'], default: 'active', index: true },
    voidedAt: { type: Date, default: null },
    voidedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    voidReason: { type: String, default: '' },

    audit: { type: [transactionAuditSchema], default: [] },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
)

// The queries the Finance screens actually run.
financeTransactionSchema.index({ org: 1, status: 1, date: -1 })
financeTransactionSchema.index({ org: 1, status: 1, type: 1, date: -1 })
financeTransactionSchema.index({ org: 1, status: 1, category: 1, date: -1 })
financeTransactionSchema.index({ org: 1, status: 1, tenant: 1, date: -1 })
financeTransactionSchema.index({ org: 1, status: 1, property: 1, date: -1 })
financeTransactionSchema.index({ org: 1, status: 1, fromPot: 1 })
financeTransactionSchema.index({ org: 1, status: 1, toPot: 1 })

// One finance row per source record. A rent payment synced twice, or a billing
// run finalized after a reopen, updates the existing row instead of adding a
// second one.
financeTransactionSchema.index(
  { org: 1, referenceType: 1, referenceId: 1 },
  { unique: true, partialFilterExpression: { referenceId: { $type: 'string' } } }
)

export type FinanceTransactionDoc = InferSchemaType<typeof financeTransactionSchema> & {
  _id: Types.ObjectId
}

export const FinanceTransaction = model('FinanceTransaction', financeTransactionSchema)
