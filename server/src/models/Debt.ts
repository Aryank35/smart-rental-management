import { Schema, model, type InferSchemaType, type Types } from 'mongoose'

/**
 * Money owed in one direction or the other — what tenants and others owe the
 * house (`receivable`), and what the house owes vendors (`payable`).
 *
 * A debt is not cash. Raising one moves nothing; only settling it does, and a
 * settlement writes a real transaction into the ledger. `settledAmount` is
 * therefore the sum of this debt's settlements, kept here so the debts list can
 * be read without joining the ledger on every row.
 */
const settlementSchema = new Schema(
  {
    amount: { type: Number, required: true, min: 0 },
    date: { type: Date, default: Date.now },
    paymentMethod: {
      type: String,
      enum: ['Cash', 'Bank', 'UPI', 'Card', 'Net Banking', 'Other'],
      default: 'Cash',
    },
    note: { type: String, trim: true, default: '' },
    /** The ledger row this settlement created. */
    transaction: { type: Schema.Types.ObjectId, ref: 'FinanceTransaction', default: null },
    by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { _id: true, timestamps: false }
)

const debtSchema = new Schema(
  {
    org: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    property: { type: Schema.Types.ObjectId, ref: 'Property', default: null, index: true },

    /** 'receivable' = owed to the house. 'payable' = owed by the house. */
    direction: { type: String, enum: ['receivable', 'payable'], required: true, index: true },

    /** Who owes / is owed. A tenant is linked; a vendor is just a name. */
    tenant: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    partyName: { type: String, required: true, trim: true },

    amount: { type: Number, required: true, min: 0 },
    settledAmount: { type: Number, default: 0, min: 0 },

    category: { type: Schema.Types.ObjectId, ref: 'FinanceCategory', default: null },
    description: { type: String, trim: true, default: '' },
    dueDate: { type: Date, default: null },

    status: {
      type: String,
      enum: ['pending', 'partial', 'settled', 'cancelled'],
      default: 'pending',
      index: true,
    },

    /** The expense that created this receivable, when it came from one. */
    sourceTransaction: {
      type: Schema.Types.ObjectId,
      ref: 'FinanceTransaction',
      default: null,
      index: true,
    },
    settlements: { type: [settlementSchema], default: [] },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
)

debtSchema.index({ org: 1, direction: 1, status: 1 })
debtSchema.index({ org: 1, status: 1, dueDate: 1 })

/** Status implied by how much of the debt has been settled. */
export function debtStatusFor(amount: number, settled: number) {
  if (settled <= 0) return 'pending' as const
  if (settled >= amount) return 'settled' as const
  return 'partial' as const
}

export type DebtDoc = InferSchemaType<typeof debtSchema> & { _id: Types.ObjectId }

export const Debt = model('Debt', debtSchema)
