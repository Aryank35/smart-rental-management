import { Schema, model, type InferSchemaType, type Types } from 'mongoose'

/**
 * What it costs *you* to run the platform.
 *
 * Deliberately separate from an organization's own finance ledger: that one
 * tracks a landlord's rental business, this one tracks the software business
 * selling to them. Keeping the two apart is what lets an owner see their
 * numbers without ever seeing yours.
 */
export const EXPENSE_CATEGORIES = [
  'Infrastructure',
  'Software & tools',
  'Salaries & contractors',
  'Marketing & sales',
  'Support',
  'Legal & compliance',
  'Office & admin',
  'Other',
] as const

const platformExpenseSchema = new Schema(
  {
    label: { type: String, required: true, trim: true },
    category: { type: String, enum: EXPENSE_CATEGORIES, default: 'Other', index: true },
    vendor: { type: String, default: '' },
    amount: { type: Number, required: true },
    currency: { type: String, default: 'INR' },

    /**
     * once     — a single payment on `incurredAt`
     * monthly  — repeats every month from `startsOn` until `endsOn`
     * yearly   — repeats every year, amortised monthly in the projections
     */
    cadence: { type: String, enum: ['once', 'monthly', 'yearly'], default: 'once', index: true },
    incurredAt: { type: Date, default: () => new Date() },
    startsOn: { type: Date, default: () => new Date() },
    /** Null means it runs indefinitely. */
    endsOn: { type: Date, default: null },

    /** Recurring costs that have been switched off but kept for history. */
    active: { type: Boolean, default: true },
    notes: { type: String, default: '' },

    /** Corrections, mirroring the invoice audit trail. */
    audit: {
      type: [
        new Schema(
          {
            action: { type: String, required: true },
            at: { type: Date, default: () => new Date() },
            byName: { type: String, default: '' },
            reason: { type: String, default: '' },
            details: { type: String, default: '' },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
  },
  { timestamps: true }
)

export type PlatformExpenseDoc = InferSchemaType<typeof platformExpenseSchema> & {
  _id: Types.ObjectId
}

export const PlatformExpense = model('PlatformExpense', platformExpenseSchema)

/**
 * What this expense costs in an average month.
 *
 * A yearly cost is spread across twelve so that a single annual invoice does
 * not read as a month where the business suddenly lost money — the point of a
 * run-rate is comparability, not cash-flow timing.
 */
export function monthlyCost(expense: {
  cadence: string
  amount: number
  active?: boolean | null
}) {
  if (expense.active === false) return 0
  if (expense.cadence === 'monthly') return expense.amount
  if (expense.cadence === 'yearly') return expense.amount / 12
  return 0
}

/** True when a recurring cost is live during the given month. */
export function activeInMonth(
  expense: { cadence: string; startsOn?: Date | null; endsOn?: Date | null; active?: boolean | null },
  monthStart: Date,
  monthEnd: Date
) {
  if (expense.active === false) return false
  if (expense.cadence === 'once') return false
  const from = expense.startsOn ? new Date(expense.startsOn) : null
  const to = expense.endsOn ? new Date(expense.endsOn) : null
  if (from && from >= monthEnd) return false
  if (to && to < monthStart) return false
  return true
}

export function toPublicExpense(e: PlatformExpenseDoc) {
  return {
    id: e._id.toString(),
    label: e.label,
    category: e.category,
    vendor: e.vendor ?? '',
    amount: e.amount,
    currency: e.currency ?? 'INR',
    cadence: e.cadence,
    monthlyCost: Math.round(monthlyCost(e)),
    incurredAt: e.incurredAt ? new Date(e.incurredAt).toISOString() : null,
    startsOn: e.startsOn ? new Date(e.startsOn).toISOString() : null,
    endsOn: e.endsOn ? new Date(e.endsOn).toISOString() : null,
    active: e.active ?? true,
    notes: e.notes ?? '',
    audit: (e.audit ?? []).map((a) => ({
      action: a.action,
      at: a.at ? new Date(a.at).toISOString() : null,
      byName: a.byName ?? '',
      reason: a.reason ?? '',
      details: a.details ?? '',
    })),
  }
}
