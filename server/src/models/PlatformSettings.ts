import { Schema, model, type HydratedDocument, type InferSchemaType, type Types } from 'mongoose'

/**
 * One document, holding how the whole product presents and sells itself.
 *
 * Everything the marketing site says and every rule about who may create an
 * account lives here rather than in code, so the business can be repositioned
 * without a deploy.
 */
const statSchema = new Schema(
  { label: { type: String, default: '' }, value: { type: String, default: '' }, suffix: { type: String, default: '' } },
  { _id: false }
)

const testimonialSchema = new Schema(
  {
    quote: { type: String, default: '' },
    name: { type: String, default: '' },
    role: { type: String, default: '' },
    location: { type: String, default: '' },
  },
  { _id: false }
)

const faqSchema = new Schema(
  { question: { type: String, default: '' }, answer: { type: String, default: '' } },
  { _id: false }
)

const platformSettingsSchema = new Schema(
  {
    /** Always "default" — the singleton guard. */
    key: { type: String, default: 'default', unique: true },

    product: {
      name: { type: String, default: 'TenantFlow' },
      tagline: { type: String, default: 'Property management that runs itself' },
      supportEmail: { type: String, default: 'support@tenantflow.app' },
      supportPhone: { type: String, default: '' },
      salesEmail: { type: String, default: 'sales@tenantflow.app' },
    },

    /**
     * invite-only — only the super admin creates owner logins (the default).
     * open        — anyone may register and lands on the default plan.
     * trial       — anyone may register but starts a time-boxed trial.
     */
    signupMode: {
      type: String,
      enum: ['invite-only', 'open', 'trial'],
      default: 'invite-only',
    },
    defaultPlan: { type: Schema.Types.ObjectId, ref: 'Plan', default: null },
    defaultTrialDays: { type: Number, default: 14 },
    currency: { type: String, default: 'INR' },

    billing: {
      invoicePrefix: { type: String, default: 'TF' },
      taxPercent: { type: Number, default: 18 },
      /** Days after the due date before access is cut. */
      graceDays: { type: Number, default: 7 },
      /** Suspend the workspace automatically once grace runs out. */
      autoSuspendOnOverdue: { type: Boolean, default: false },
      paymentInstructions: { type: String, default: '' },
    },

    /** Everything on the public marketing page, editable from the console. */
    landing: {
      headline: {
        type: String,
        default: 'Run every property, tenant and rupee from one place',
      },
      subheadline: {
        type: String,
        default:
          'TenantFlow gives landlords a complete operating system for their rentals — rent cycles, metered utility bills, complaints and a full finance ledger, with a private portal for every tenant.',
      },
      primaryCta: { type: String, default: 'Talk to sales' },
      secondaryCta: { type: String, default: 'See how it works' },
      showPricing: { type: Boolean, default: true },
      announcement: { type: String, default: '' },
      stats: { type: [statSchema], default: [] },
      testimonials: { type: [testimonialSchema], default: [] },
      faqs: { type: [faqSchema], default: [] },
    },
  },
  { timestamps: true }
)

export type PlatformSettingsDoc = InferSchemaType<typeof platformSettingsSchema> & {
  _id: Types.ObjectId
}

/** The hydrated document, as returned by queries — it can be saved. */
export type HydratedSettings = HydratedDocument<InferSchemaType<typeof platformSettingsSchema>>

export const PlatformSettings = model('PlatformSettings', platformSettingsSchema)

/** The settings document, created on first read so callers never see null. */
export async function getPlatformSettings() {
  const existing = await PlatformSettings.findOne({ key: 'default' })
  if (existing) return existing
  return PlatformSettings.create({ key: 'default' })
}

export function toPublicSettings(s: PlatformSettingsDoc | HydratedSettings) {
  return {
    product: {
      name: s.product?.name ?? 'TenantFlow',
      tagline: s.product?.tagline ?? '',
      supportEmail: s.product?.supportEmail ?? '',
      supportPhone: s.product?.supportPhone ?? '',
      salesEmail: s.product?.salesEmail ?? '',
    },
    signupMode: s.signupMode,
    defaultPlanId: s.defaultPlan ? s.defaultPlan.toString() : null,
    defaultTrialDays: s.defaultTrialDays ?? 14,
    currency: s.currency ?? 'INR',
    billing: {
      invoicePrefix: s.billing?.invoicePrefix ?? 'TF',
      taxPercent: s.billing?.taxPercent ?? 0,
      graceDays: s.billing?.graceDays ?? 7,
      autoSuspendOnOverdue: s.billing?.autoSuspendOnOverdue ?? false,
      paymentInstructions: s.billing?.paymentInstructions ?? '',
    },
    landing: {
      headline: s.landing?.headline ?? '',
      subheadline: s.landing?.subheadline ?? '',
      primaryCta: s.landing?.primaryCta ?? 'Talk to sales',
      secondaryCta: s.landing?.secondaryCta ?? 'See how it works',
      showPricing: s.landing?.showPricing ?? true,
      announcement: s.landing?.announcement ?? '',
      stats: (s.landing?.stats ?? []).map((x) => ({
        label: x.label ?? '',
        value: x.value ?? '',
        suffix: x.suffix ?? '',
      })),
      testimonials: (s.landing?.testimonials ?? []).map((x) => ({
        quote: x.quote ?? '',
        name: x.name ?? '',
        role: x.role ?? '',
        location: x.location ?? '',
      })),
      faqs: (s.landing?.faqs ?? []).map((x) => ({
        question: x.question ?? '',
        answer: x.answer ?? '',
      })),
    },
  }
}
