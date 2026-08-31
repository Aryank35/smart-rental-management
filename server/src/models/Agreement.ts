import { Schema, model, type InferSchemaType, type Types } from 'mongoose'

/**
 * A rental agreement the landlord and tenant sign inside the app.
 *
 * The signature is a typed name plus a timestamp and the IP it came from —
 * the same standard as an online acceptance anywhere else. That is recorded
 * honestly rather than dressed up: the app captures assent and evidence of
 * when it was given; whether that satisfies a given jurisdiction's stamping
 * and registration rules is between the landlord and their lawyer, and the
 * document says so on its face.
 */
const signatureSchema = new Schema(
  {
    /** Typed exactly as the signer entered it. */
    name: { type: String, default: '' },
    signedAt: { type: Date, default: null },
    ip: { type: String, default: '' },
    /** The browser that submitted it, for the evidence trail. */
    userAgent: { type: String, default: '' },
  },
  { _id: false }
)

const clauseSchema = new Schema(
  {
    heading: { type: String, required: true },
    body: { type: String, required: true },
  },
  { _id: false }
)

const auditSchema = new Schema(
  {
    action: { type: String, required: true },
    at: { type: Date, default: () => new Date() },
    byName: { type: String, default: '' },
    reason: { type: String, default: '' },
    details: { type: String, default: '' },
  },
  { _id: false }
)

const agreementSchema = new Schema(
  {
    org: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    tenant: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tenancy: { type: Schema.Types.ObjectId, ref: 'Tenancy', index: true },
    property: { type: Schema.Types.ObjectId, ref: 'Property' },
    unit: { type: Schema.Types.ObjectId, ref: 'Unit' },

    /** Short reference, e.g. "AGR-2026-0007". */
    reference: { type: String, required: true, unique: true, uppercase: true },
    title: { type: String, required: true, trim: true },

    // Denormalized so the agreement still reads correctly years later, even if
    // the tenant is offboarded or the unit is renamed. A signed document must
    // never change because a row somewhere else did.
    tenantName: { type: String, required: true },
    tenantEmail: { type: String, default: '' },
    tenantPhone: { type: String, default: '' },
    landlordName: { type: String, default: '' },
    landlordBusiness: { type: String, default: '' },
    propertyName: { type: String, default: '' },
    unitLabel: { type: String, default: '' },
    address: { type: String, default: '' },

    terms: {
      monthlyRent: { type: Number, required: true },
      securityDeposit: { type: Number, default: 0 },
      startDate: { type: Date, required: true },
      endDate: { type: Date, required: true },
      dueDayOfMonth: { type: Number, default: 5 },
      noticePeriodDays: { type: Number, default: 30 },
      lockInMonths: { type: Number, default: 0 },
      /** Yearly increase applied on renewal, as a percentage. */
      escalationPercent: { type: Number, default: 0 },
      maintenanceIncluded: { type: Boolean, default: false },
      /** Who pays the electricity — 'tenant' or 'owner'. */
      electricityBorneBy: { type: String, enum: ['tenant', 'owner'], default: 'tenant' },
      permittedUse: { type: String, default: 'Residential' },
    },

    clauses: { type: [clauseSchema], default: [] },

    status: {
      type: String,
      enum: ['draft', 'sent', 'signed', 'active', 'expired', 'terminated', 'declined'],
      default: 'draft',
      index: true,
    },

    ownerSignature: { type: signatureSchema, default: () => ({}) },
    tenantSignature: { type: signatureSchema, default: () => ({}) },

    sentAt: { type: Date, default: null },
    signedAt: { type: Date, default: null },
    terminatedAt: { type: Date, default: null },
    terminationReason: { type: String, default: '' },
    /** Why the tenant declined, if they did. */
    declineReason: { type: String, default: '' },

    notes: { type: String, default: '' },
    audit: { type: [auditSchema], default: [] },
  },
  { timestamps: true }
)

export type AgreementDoc = InferSchemaType<typeof agreementSchema> & { _id: Types.ObjectId }

export const Agreement = model('Agreement', agreementSchema)

/** Locked once both parties have signed — the document can no longer change. */
export function isLocked(status: string) {
  return ['signed', 'active', 'expired', 'terminated'].includes(status)
}

/**
 * Status as it should read today. A signed agreement whose end date has passed
 * is expired whether or not anything ran to say so — derive, don't schedule.
 */
export function effectiveAgreementStatus(a: {
  status: string
  terms?: { endDate?: Date | null } | null
}) {
  if (a.status !== 'active' && a.status !== 'signed') return a.status
  const end = a.terms?.endDate
  if (end && new Date(end).getTime() < Date.now()) return 'expired'
  return a.status
}

export function toPublicAgreement(a: AgreementDoc) {
  return {
    id: a._id.toString(),
    reference: a.reference,
    title: a.title,
    orgId: a.org.toString(),
    tenantId: a.tenant.toString(),
    tenantName: a.tenantName,
    tenantEmail: a.tenantEmail ?? '',
    tenantPhone: a.tenantPhone ?? '',
    landlordName: a.landlordName ?? '',
    landlordBusiness: a.landlordBusiness ?? '',
    propertyName: a.propertyName ?? '',
    unitLabel: a.unitLabel ?? '',
    address: a.address ?? '',
    terms: {
      monthlyRent: a.terms?.monthlyRent ?? 0,
      securityDeposit: a.terms?.securityDeposit ?? 0,
      startDate: a.terms?.startDate ? new Date(a.terms.startDate).toISOString() : null,
      endDate: a.terms?.endDate ? new Date(a.terms.endDate).toISOString() : null,
      dueDayOfMonth: a.terms?.dueDayOfMonth ?? 5,
      noticePeriodDays: a.terms?.noticePeriodDays ?? 30,
      lockInMonths: a.terms?.lockInMonths ?? 0,
      escalationPercent: a.terms?.escalationPercent ?? 0,
      maintenanceIncluded: a.terms?.maintenanceIncluded ?? false,
      electricityBorneBy: a.terms?.electricityBorneBy ?? 'tenant',
      permittedUse: a.terms?.permittedUse ?? 'Residential',
    },
    clauses: (a.clauses ?? []).map((c) => ({ heading: c.heading, body: c.body })),
    status: effectiveAgreementStatus(a),
    rawStatus: a.status,
    ownerSignature: {
      name: a.ownerSignature?.name ?? '',
      signedAt: a.ownerSignature?.signedAt
        ? new Date(a.ownerSignature.signedAt).toISOString()
        : null,
    },
    tenantSignature: {
      name: a.tenantSignature?.name ?? '',
      signedAt: a.tenantSignature?.signedAt
        ? new Date(a.tenantSignature.signedAt).toISOString()
        : null,
    },
    sentAt: a.sentAt ? new Date(a.sentAt).toISOString() : null,
    signedAt: a.signedAt ? new Date(a.signedAt).toISOString() : null,
    terminatedAt: a.terminatedAt ? new Date(a.terminatedAt).toISOString() : null,
    terminationReason: a.terminationReason ?? '',
    declineReason: a.declineReason ?? '',
    notes: a.notes ?? '',
    createdAt: new Date((a as { createdAt?: Date }).createdAt ?? Date.now()).toISOString(),
    audit: (a.audit ?? []).map((x) => ({
      action: x.action,
      at: x.at ? new Date(x.at).toISOString() : null,
      byName: x.byName ?? '',
      reason: x.reason ?? '',
      details: x.details ?? '',
    })),
  }
}

/**
 * The clauses a new agreement starts from.
 *
 * Written in plain words rather than legalese, because a tenant who cannot
 * read their own agreement has not really agreed to it. The landlord edits or
 * removes any of them before sending.
 */
export function defaultClauses(input: {
  noticePeriodDays: number
  lockInMonths: number
  electricityBorneBy: string
  maintenanceIncluded: boolean
}) {
  const clauses = [
    {
      heading: 'Use of the premises',
      body: 'The tenant will use the premises for residential purposes only, and will not sublet, assign or part with possession of any part of it without the landlord’s written consent.',
    },
    {
      heading: 'Rent and dues',
      body: 'Rent is payable monthly in advance. Electricity, water and any other metered charges are billed separately in line with actual consumption, and are payable along with the rent for that month.',
    },
    {
      heading: 'Security deposit',
      body: 'The deposit is held against damage and unpaid dues. It is refundable within 30 days of the tenant vacating and handing over the keys, after deducting any amount owed, with an itemised statement of any deductions.',
    },
    {
      heading: 'Care of the property',
      body: 'The tenant will keep the premises in good condition and will report faults promptly. Ordinary wear and tear is expected and is not chargeable. Structural changes require the landlord’s written consent.',
    },
    {
      heading: 'Access',
      body: 'The landlord may inspect the premises or carry out repairs after giving at least 24 hours’ notice, except in an emergency, where access may be immediate.',
    },
    {
      heading: 'Ending the agreement',
      body: `Either party may end this agreement by giving ${input.noticePeriodDays} days’ written notice.${
        input.lockInMonths > 0
          ? ` The tenant may not vacate within the first ${input.lockInMonths} month(s) except by forfeiting the deposit.`
          : ''
      }`,
    },
  ]

  if (input.electricityBorneBy === 'owner') {
    clauses.splice(1, 0, {
      heading: 'Electricity',
      body: 'Electricity charges for the premises are borne by the landlord and are included in the rent.',
    })
  }
  if (input.maintenanceIncluded) {
    clauses.push({
      heading: 'Maintenance',
      body: 'Routine maintenance of common areas and building services is included in the rent and arranged by the landlord.',
    })
  }

  clauses.push({
    heading: 'Signatures and record',
    body: 'This agreement is accepted online. Each party’s typed name, the date and time of acceptance, and the network address it was submitted from are recorded and shown at the foot of this document. Stamping and registration, where required by local law, remain the responsibility of the parties.',
  })

  return clauses
}
