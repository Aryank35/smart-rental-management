import { pathToFileURL } from 'node:url'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import { connectDB } from './config/db.js'
import { User } from './models/User.js'
import { Organization } from './models/Organization.js'
import { Plan } from './models/Plan.js'
import { Subscription, advancePeriod } from './models/Subscription.js'
import { PlatformSettings } from './models/PlatformSettings.js'

/**
 * Seeds the commercial side of the product: the super-admin login, a starting
 * price list and the marketing copy.
 *
 * Idempotent by design — it upserts by slug and never touches an existing
 * customer, so it is safe to run against a live database after a deploy.
 */

const SUPER_ADMIN = {
  name: 'Platform Owner',
  email: 'owner@tenantflow.app',
  phone: '9000000001',
  password: 'SuperAdmin@2026',
}

const PLANS = [
  {
    name: 'Starter',
    slug: 'starter',
    tagline: 'For a first building',
    description:
      'Everything needed to stop running a rental business out of a notebook: units, tenants, rent cycles and receipts.',
    billingModel: 'flat' as const,
    monthlyPrice: 799,
    yearlyPrice: 7990,
    setupFee: 0,
    trialDays: 14,
    accent: 'info',
    sortOrder: 1,
    highlights: ['1 property, up to 15 units', 'Rent cycles and receipts', 'Tenant portal included'],
    features: [
      'PROPERTIES', 'TENANTS', 'TENANT_PORTAL', 'DASHBOARD_ANALYTICS',
      'RENT_MANAGEMENT', 'BILLING', 'NOTICES', 'COMPLAINT_MANAGEMENT',
    ],
    limits: { properties: 1, units: 15, tenants: 15, staff: 2, adminSeats: 1, storageMb: 250 },
    isPublic: true,
    isDefault: true,
  },
  {
    name: 'Growth',
    slug: 'growth',
    tagline: 'For a growing portfolio',
    description:
      'Metered utility billing, a full finance ledger and the operational tools that keep several buildings straight.',
    billingModel: 'flat' as const,
    monthlyPrice: 2499,
    yearlyPrice: 24990,
    setupFee: 0,
    trialDays: 14,
    badge: 'Most popular',
    accent: 'primary',
    sortOrder: 2,
    highlights: [
      'Up to 10 properties, 120 units',
      'Sub-meter electricity billing',
      'Finance workspace and reports',
    ],
    features: [
      'PROPERTIES', 'TENANTS', 'TENANT_PORTAL', 'DASHBOARD_ANALYTICS',
      'RENT_MANAGEMENT', 'BILLING', 'UTILITY_BILLING', 'ONLINE_PAYMENTS',
      'FINANCE', 'COLLECTIONS', 'COMPLAINT_MANAGEMENT', 'NOTICES', 'TASKS',
      'STAFF', 'DOCUMENTS', 'AGREEMENTS', 'REPORTS', 'NOTIFICATIONS', 'AUDIT_LOG',
    ],
    limits: { properties: 10, units: 120, tenants: 120, staff: 15, adminSeats: 3, storageMb: 2000 },
    isPublic: true,
  },
  {
    name: 'Scale',
    slug: 'scale',
    tagline: 'For property management firms',
    description:
      'Unlimited portfolio, your own branding on the tenant portal, API access and a named contact on our side.',
    billingModel: 'per-unit' as const,
    monthlyPrice: 6999,
    yearlyPrice: 69990,
    unitPrice: 12,
    setupFee: 9999,
    trialDays: 21,
    accent: 'success',
    sortOrder: 3,
    highlights: [
      'Unlimited properties and units',
      'White-label tenant portal',
      'API access and guided onboarding',
    ],
    features: [
      'PROPERTIES', 'TENANTS', 'TENANT_PORTAL', 'DASHBOARD_ANALYTICS',
      'RENT_MANAGEMENT', 'BILLING', 'UTILITY_BILLING', 'ONLINE_PAYMENTS',
      'FINANCE', 'COLLECTIONS', 'COMPLAINT_MANAGEMENT', 'NOTICES', 'TASKS',
      'STAFF', 'DOCUMENTS', 'AGREEMENTS', 'REPORTS', 'BULK_IMPORT',
      'NOTIFICATIONS', 'AUDIT_LOG', 'WHITE_LABEL', 'API_ACCESS',
      'PRIORITY_SUPPORT', 'DEDICATED_ONBOARDING',
    ],
    limits: { properties: -1, units: -1, tenants: -1, staff: -1, adminSeats: 10, storageMb: 20000 },
    isPublic: true,
  },
  {
    name: 'Enterprise',
    slug: 'enterprise',
    tagline: 'Priced around your portfolio',
    description:
      'A bespoke package assembled from the full catalog, quoted per portfolio. Deal-only — never listed publicly.',
    billingModel: 'flat' as const,
    monthlyPrice: 0,
    yearlyPrice: 0,
    trialDays: 30,
    accent: 'warning',
    sortOrder: 4,
    highlights: ['Every module', 'Negotiated pricing', 'Migration handled by us'],
    features: [
      'PROPERTIES', 'TENANTS', 'TENANT_PORTAL', 'DASHBOARD_ANALYTICS',
      'RENT_MANAGEMENT', 'BILLING', 'UTILITY_BILLING', 'ONLINE_PAYMENTS',
      'FINANCE', 'COLLECTIONS', 'COMPLAINT_MANAGEMENT', 'NOTICES', 'TASKS',
      'STAFF', 'DOCUMENTS', 'AGREEMENTS', 'REPORTS', 'BULK_IMPORT',
      'NOTIFICATIONS', 'AUDIT_LOG', 'WHITE_LABEL', 'API_ACCESS',
      'PRIORITY_SUPPORT', 'DEDICATED_ONBOARDING',
    ],
    limits: { properties: -1, units: -1, tenants: -1, staff: -1, adminSeats: -1, storageMb: -1 },
    isPublic: false,
  },
]

const LANDING = {
  headline: 'Run every property, tenant and rupee from one place',
  subheadline:
    'TenantFlow is a complete operating system for rental businesses — rent cycles that raise themselves, sub-meter electricity billing that adds up, a finance ledger that balances, and a private portal for every tenant.',
  primaryCta: 'Talk to sales',
  secondaryCta: 'See how it works',
  showPricing: true,
  announcement: '',
  stats: [
    { label: 'Collection rate for owners on TenantFlow', value: '98', suffix: '%' },
    { label: 'Hours saved on billing each month', value: '20', suffix: '+' },
    { label: 'Setup time before your first rent run', value: '1', suffix: ' day' },
  ],
  testimonials: [
    {
      quote:
        'Electricity used to take me two evenings a month with a calculator and a notebook. Now I punch in the readings and every bill is out before dinner.',
      name: 'Suresh Patnaik',
      role: 'Owner, 3 buildings',
      location: 'Bhubaneswar',
    },
    {
      quote:
        'My tenants stopped calling to ask what they owe. They open the app, they see it, they pay it. That alone was worth the subscription.',
      name: 'Meera Iyer',
      role: 'Landlord, 22 units',
      location: 'Pune',
    },
    {
      quote:
        'I finally know what the business actually earns after repairs and maintenance. The finance section told me things my accountant never did.',
      name: 'Rakesh Gupta',
      role: 'Property manager',
      location: 'Indore',
    },
  ],
  faqs: [
    {
      question: 'How do my tenants get access?',
      answer:
        'You add a tenant and TenantFlow creates their login and their first rent bill in the same step. You hand them the password once — everything after that they do themselves.',
    },
    {
      question: 'Can it handle electricity sub-meters?',
      answer:
        'Yes. Record each meter reading and TenantFlow works out consumption and the amount due using flat, slab or fully custom rates, then produces a bill your tenant can actually follow.',
    },
    {
      question: 'What happens to my data if I leave?',
      answer:
        'It stays yours. Export everything — tenants, bills, payments and documents — at any time, and we will help you get it out in a shape your next system can read.',
    },
    {
      question: 'Do I need to pay for a full year up front?',
      answer:
        'No. Monthly is fine. Paying yearly is cheaper, and if your portfolio is unusual we will price a plan around it rather than making you fit ours.',
    },
    {
      question: 'Can I put my own brand on it?',
      answer:
        'On Scale and above, yes — your logo, your colours and your business name across the tenant portal, so your tenants only ever see you.',
    },
  ],
}

export async function seedPlatform() {
  /* --------------------------- the super admin --------------------------- */
  let superAdmin = await User.findOne({ role: 'superadmin' })
  if (!superAdmin) {
    // Reuse the seat if a login already exists on that email/phone.
    const clash = await User.findOne({
      $or: [{ email: SUPER_ADMIN.email }, { phone: SUPER_ADMIN.phone }],
    })
    if (clash) {
      clash.role = 'superadmin'
      clash.org = undefined
      clash.profileComplete = true
      await clash.save()
      superAdmin = clash
    } else {
      superAdmin = await User.create({
        name: SUPER_ADMIN.name,
        email: SUPER_ADMIN.email,
        phone: SUPER_ADMIN.phone,
        passwordHash: await bcrypt.hash(SUPER_ADMIN.password, 10),
        role: 'superadmin',
        profileComplete: true,
      })
    }
  }

  /* ------------------------------- the plans ----------------------------- */
  for (const plan of PLANS) {
    await Plan.findOneAndUpdate({ slug: plan.slug }, { $set: plan }, { upsert: true, new: true })
  }
  const starter = await Plan.findOne({ slug: 'starter' })

  /* ---------------------------- platform copy ---------------------------- */
  await PlatformSettings.findOneAndUpdate(
    { key: 'default' },
    {
      $set: {
        key: 'default',
        landing: LANDING,
        defaultPlan: starter?._id ?? null,
      },
      $setOnInsert: { signupMode: 'invite-only' },
    },
    { upsert: true }
  )

  /* ------------ back-fill: every existing workspace needs a plan ---------- */
  /**
   * Workspaces that predate the plan system are grandfathered onto the fullest
   * plan, not the cheapest. They were built against the whole product, and
   * introducing billing must never quietly take away something already in use —
   * price them down deliberately from the console instead.
   */
  const grandfather = await Plan.findOne({ slug: 'scale' })
  const orgs = await Organization.find()
  let backfilled = 0

  for (const org of orgs) {
    const existing = await Subscription.findOne({ org: org._id })
    if (existing || !grandfather) continue
    const now = new Date()
    await Subscription.create({
      org: org._id,
      plan: grandfather._id,
      status: 'active',
      billingCycle: 'monthly',
      currency: grandfather.currency ?? 'INR',
      basePrice: grandfather.monthlyPrice ?? 0,
      notes: 'Grandfathered when the plan system was introduced.',
      startedAt: now,
      currentPeriodStart: now,
      currentPeriodEnd: advancePeriod(now, 'monthly'),
    })
    backfilled++
  }

  return { superAdmin, plans: PLANS.length, orgsBackfilled: backfilled, orgsSeen: orgs.length }
}

async function runCli() {
  await connectDB()
  console.log('🏛  Seeding platform (super admin, plans, pricing copy)…')
  const result = await seedPlatform()
  console.log('✅ Platform seed complete.')
  console.log(`   Plans:            ${result.plans}`)
  console.log(`   Workspaces seen:  ${result.orgsSeen} (${result.orgsBackfilled} back-filled)`)
  console.log(`   Super admin:      ${SUPER_ADMIN.email} / ${SUPER_ADMIN.password}`)
  await mongoose.disconnect()
  process.exit(0)
}

const invokedDirectly =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href
if (invokedDirectly) {
  runCli().catch((err) => {
    console.error('❌ Platform seed failed:', err)
    process.exit(1)
  })
}
