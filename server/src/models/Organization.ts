import { Schema, model, type InferSchemaType, type Types } from 'mongoose'

/**
 * A landlord / property-management workspace. Every other record is scoped to
 * an organization so tenants of one landlord never see another landlord's data.
 * Created when an admin registers (see auth.controller.register).
 */
const organizationSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    owner: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },

    /**
     * Whether the workspace may be used. Access is gated on this rather than on
     * the subscription alone, so the super admin can freeze an account for any
     * reason — non-payment, abuse, a paused pilot — without unpicking billing.
     */
    status: {
      type: String,
      enum: ['active', 'suspended', 'archived'],
      default: 'active',
      index: true,
    },
    /** Who to call about the account, as opposed to the login on file. */
    ownerContact: {
      name: { type: String, default: '' },
      email: { type: String, default: '' },
      phone: { type: String, default: '' },
      city: { type: String, default: '' },
    },
    /** Applied across the owner's portal when WHITE_LABEL is entitled. */
    branding: {
      displayName: { type: String, default: '' },
      logoUrl: { type: String, default: '' },
      /** HSL triple, matching the design tokens, e.g. "221 83% 53%". */
      primaryColor: { type: String, default: '' },
      accentColor: { type: String, default: '' },
      supportNote: { type: String, default: '' },
    },
    /** Segmentation for the super-admin console — "pilot", "enterprise", etc. */
    tags: { type: [String], default: [] },
    /** Private notes; never shown to the owner. */
    internalNotes: { type: String, default: '' },
    onboardedAt: { type: Date, default: () => new Date() },
    // Org-wide defaults applied when creating tenancies / bills.
    settings: {
      currency: { type: String, default: 'INR' },
      dueDayOfMonth: { type: Number, default: 5 },
      penaltyPerDay: { type: Number, default: 100 },
      graceDays: { type: Number, default: 3 },
      supportEmail: { type: String, default: '' },
      supportPhone: { type: String, default: '' },
      /** Whether tenants may pay their own bills online. If false, the owner
       *  records payments after verifying them. */
      allowTenantSelfPayment: { type: Boolean, default: true },
      /** Payment methods tenants may use (Cash is always owner-only). */
      tenantPaymentMethods: { type: [String], default: ['UPI', 'Card', 'Net Banking'] },
    },
  },
  { timestamps: true }
)

export type OrganizationDoc = InferSchemaType<typeof organizationSchema> & { _id: Types.ObjectId }

export const Organization = model('Organization', organizationSchema)

export function toPublicOrg(org: OrganizationDoc) {
  return {
    id: org._id.toString(),
    name: org.name,
    status: org.status ?? 'active',
    branding: {
      displayName: org.branding?.displayName ?? '',
      logoUrl: org.branding?.logoUrl ?? '',
      primaryColor: org.branding?.primaryColor ?? '',
      accentColor: org.branding?.accentColor ?? '',
      supportNote: org.branding?.supportNote ?? '',
    },
    settings: {
      currency: org.settings?.currency ?? 'INR',
      dueDayOfMonth: org.settings?.dueDayOfMonth ?? 5,
      penaltyPerDay: org.settings?.penaltyPerDay ?? 100,
      graceDays: org.settings?.graceDays ?? 3,
      supportEmail: org.settings?.supportEmail ?? '',
      supportPhone: org.settings?.supportPhone ?? '',
      allowTenantSelfPayment: org.settings?.allowTenantSelfPayment ?? true,
      tenantPaymentMethods:
        org.settings?.tenantPaymentMethods ?? ['UPI', 'Card', 'Net Banking'],
    },
  }
}
