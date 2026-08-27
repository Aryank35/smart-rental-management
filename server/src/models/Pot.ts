import { Schema, model, type InferSchemaType, type Types } from 'mongoose'

/**
 * A named container for the house's money.
 *
 * Every organization has exactly one `main` pot — income lands there and the
 * owner allocates out of it. Every other pot is money the owner has set aside
 * for a purpose.
 *
 * Deliberately **no stored balance**. Allocated, spent and remaining are all
 * derived from the transaction ledger (see services/finance-ledger.ts), so an
 * edited or voided transaction can never leave a pot showing a figure that the
 * ledger no longer supports.
 */
const potSchema = new Schema(
  {
    org: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    /** Optional tag — a pot kept for one property rather than the whole house. */
    property: { type: Schema.Types.ObjectId, ref: 'Property', default: null, index: true },

    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: '' },

    /**
     * `main` is the house pot itself. `expense` holds money for planned running
     * costs, `savings` builds towards a target, `owner` is money reserved for
     * the owner, and `emergency` is money that should read as untouchable.
     */
    type: {
      type: String,
      enum: ['main', 'expense', 'savings', 'owner', 'emergency'],
      default: 'expense',
      index: true,
    },
    /** Default expense category charged against this pot, when it has one. */
    category: { type: Schema.Types.ObjectId, ref: 'FinanceCategory', default: null },

    /** What the owner is saving towards; 0 = no target. */
    targetAmount: { type: Number, default: 0, min: 0 },
    targetDate: { type: Date, default: null },

    /** Lucide icon name rendered on the pot card, e.g. "Zap". */
    icon: { type: String, default: 'Wallet' },
    /** Tailwind accent token used for the card, e.g. "primary" | "warning". */
    color: { type: String, default: 'primary' },

    status: {
      type: String,
      enum: ['active', 'paused', 'completed', 'archived'],
      default: 'active',
      index: true,
    },
    /** True for the Main Pot — it cannot be renamed away, archived or deleted. */
    isSystemPot: { type: Boolean, default: false },
    /** Ordering on the pots board (lower first). */
    sortOrder: { type: Number, default: 0 },

    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
)

// One main pot per organization — this is what makes "the Main Pot always
// exists and there is only one" true at the database level rather than by
// convention.
potSchema.index(
  { org: 1, type: 1 },
  { unique: true, partialFilterExpression: { type: 'main' } }
)
potSchema.index({ org: 1, status: 1 })

export type PotDoc = InferSchemaType<typeof potSchema> & { _id: Types.ObjectId }

export const Pot = model('Pot', potSchema)
