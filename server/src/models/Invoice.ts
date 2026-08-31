import { Schema, model, type InferSchemaType, type Types } from 'mongoose'

/**
 * A platform invoice — what a landlord owes *you* for using TenantFlow.
 *
 * Deliberately not the same thing as `Bill`, which is what a tenant owes a
 * landlord. Keeping the two ledgers apart is what lets an owner see their own
 * revenue without ever seeing yours.
 */
const lineSchema = new Schema(
  {
    label: { type: String, required: true },
    quantity: { type: Number, default: 1 },
    unitAmount: { type: Number, default: 0 },
    amount: { type: Number, required: true },
  },
  { _id: false }
)

/**
 * A correction made to an invoice after it was issued.
 *
 * Money that has been recorded as received and is then changed needs to say so
 * out loud — the same reasoning as the audit trail on a tenant's bill.
 */
const invoiceAuditSchema = new Schema(
  {
    action: {
      type: String,
      enum: ['issued', 'edited', 'paid', 'payment-corrected', 'reversed', 'voided'],
      required: true,
    },
    at: { type: Date, default: () => new Date() },
    by: { type: Schema.Types.ObjectId, ref: 'User' },
    byName: { type: String, default: '' },
    reason: { type: String, default: '' },
    details: { type: String, default: '' },
  },
  { _id: false }
)

const invoiceSchema = new Schema(
  {
    number: { type: String, required: true, unique: true, uppercase: true },
    org: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    subscription: { type: Schema.Types.ObjectId, ref: 'Subscription', index: true },
    plan: { type: Schema.Types.ObjectId, ref: 'Plan' },

    /** Human label for the covered window, e.g. "Aug 2026" or "2026". */
    period: { type: String, required: true },
    periodStart: { type: Date, default: null },
    periodEnd: { type: Date, default: null },

    lines: { type: [lineSchema], default: [] },
    subtotal: { type: Number, required: true },
    discount: { type: Number, default: 0 },
    taxPercent: { type: Number, default: 0 },
    tax: { type: Number, default: 0 },
    total: { type: Number, required: true },
    currency: { type: String, default: 'INR' },

    status: {
      type: String,
      enum: ['draft', 'due', 'paid', 'overdue', 'void'],
      default: 'due',
      index: true,
    },
    issuedAt: { type: Date, default: () => new Date() },
    dueAt: { type: Date, default: null },
    paidAt: { type: Date, default: null },
    method: { type: String, default: '' },
    reference: { type: String, default: '' },
    notes: { type: String, default: '' },
    /** Every change made after issue, newest last. */
    audit: { type: [invoiceAuditSchema], default: [] },
  },
  { timestamps: true }
)

export type InvoiceDoc = InferSchemaType<typeof invoiceSchema> & { _id: Types.ObjectId }

export const Invoice = model('Invoice', invoiceSchema)

/**
 * Status as it should read today. A `due` invoice past its date is overdue
 * whether or not anything has run to mark it so — derive rather than schedule.
 */
export function effectiveInvoiceStatus(inv: {
  status: string
  dueAt?: Date | null
}): 'draft' | 'due' | 'paid' | 'overdue' | 'void' {
  if (inv.status !== 'due') return inv.status as 'draft' | 'paid' | 'void' | 'overdue'
  if (inv.dueAt && new Date(inv.dueAt).getTime() < Date.now()) return 'overdue'
  return 'due'
}

export function toPublicInvoice(inv: InvoiceDoc, orgName = '') {
  return {
    id: inv._id.toString(),
    number: inv.number,
    orgId: inv.org?.toString() ?? '',
    orgName,
    period: inv.period,
    lines: (inv.lines ?? []).map((l) => ({
      label: l.label,
      quantity: l.quantity ?? 1,
      unitAmount: l.unitAmount ?? 0,
      amount: l.amount,
    })),
    subtotal: inv.subtotal,
    discount: inv.discount ?? 0,
    taxPercent: inv.taxPercent ?? 0,
    tax: inv.tax ?? 0,
    total: inv.total,
    currency: inv.currency ?? 'INR',
    status: effectiveInvoiceStatus(inv),
    issuedAt: inv.issuedAt ? new Date(inv.issuedAt).toISOString() : null,
    dueAt: inv.dueAt ? new Date(inv.dueAt).toISOString() : null,
    paidAt: inv.paidAt ? new Date(inv.paidAt).toISOString() : null,
    method: inv.method ?? '',
    reference: inv.reference ?? '',
    notes: inv.notes ?? '',
    audit: (inv.audit ?? []).map((entry) => ({
      action: entry.action,
      at: entry.at ? new Date(entry.at).toISOString() : null,
      byName: entry.byName ?? '',
      reason: entry.reason ?? '',
      details: entry.details ?? '',
    })),
  }
}
