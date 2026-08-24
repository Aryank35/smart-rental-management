import { Schema, model, type InferSchemaType, type Types } from 'mongoose'

/**
 * A single charge against a tenant — rent, a utility bill, or a penalty.
 * Unifies the data behind the dashboard summary, upcoming/recent payments,
 * and the rent payment history.
 */
/**
 * A correction to this bill's payment state. Money moving in or back out is
 * exactly the kind of thing that has to be answerable later, so each entry
 * keeps who did it, when, why, and what it changed from.
 */
const billAuditSchema = new Schema(
  {
    action: { type: String, required: true }, // marked-paid | marked-unpaid
    at: { type: Date, default: Date.now },
    by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    byName: { type: String, default: '' },
    /** Required on a reversal — the verification note the owner entered. */
    reason: { type: String, default: '' },
    details: { type: String, default: '' },
  },
  { _id: false }
)

const billSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    org: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    type: {
      type: String,
      enum: ['rent', 'electricity', 'water', 'common', 'penalty'],
      required: true,
    },
    /**
     * 'manual' = raised by hand or by rent generation. 'utility' = produced by a
     * finalized utility billing run; those rows are locked in the billing screen
     * and can only change by reopening the run that created them.
     */
    source: { type: String, enum: ['manual', 'utility'], default: 'manual', index: true },
    utilityBill: { type: Schema.Types.ObjectId, ref: 'UtilityBill', default: null, index: true },
    /** Human label for the billing period, e.g. "June 2026". */
    period: { type: String, required: true },
    amount: { type: Number, required: true },
    dueDate: { type: Date, required: true },
    paidOn: { type: Date, default: null },
    method: {
      type: String,
      enum: ['UPI', 'Card', 'Net Banking', 'Cash', null],
      default: null,
    },
    /** Stored status; "overdue" is also derived at read time from dueDate. */
    status: {
      type: String,
      enum: ['paid', 'pending', 'overdue'],
      default: 'pending',
    },
    receiptNo: { type: String, required: true },
    /** Payment corrections, newest last. */
    audit: { type: [billAuditSchema], default: [] },
  },
  { timestamps: true }
)

export type BillDoc = InferSchemaType<typeof billSchema> & { _id: Types.ObjectId }

export const Bill = model('Bill', billSchema)

/** Effective status: an unpaid bill past its due date reads as overdue. */
export function effectiveStatus(bill: Pick<BillDoc, 'status' | 'paidOn' | 'dueDate'>) {
  if (bill.paidOn || bill.status === 'paid') return 'paid' as const
  return bill.dueDate.getTime() < Date.now() ? ('overdue' as const) : ('pending' as const)
}
