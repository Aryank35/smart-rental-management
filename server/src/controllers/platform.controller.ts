import type { Request, Response } from 'express'
import bcrypt from 'bcryptjs'
import { Types } from 'mongoose'
import {
  FEATURES,
  FEATURE_GROUPS,
  LIMITS,
  normalizeLimits,
  sanitizeFeatures,
} from '../config/catalog.js'
import { Organization } from '../models/Organization.js'
import { User, toPublicUser } from '../models/User.js'
import { Plan, planBasePrice, toPublicPlan, type PlanDoc } from '../models/Plan.js'
import {
  Subscription,
  advancePeriod,
  effectivePrice,
  isLive,
  monthlyRecurring,
} from '../models/Subscription.js'
import { Deal, dealToPricing, isDealOpen } from '../models/Deal.js'
import { Invoice, effectiveInvoiceStatus, toPublicInvoice } from '../models/Invoice.js'
import { AuditLog, recordAudit, toPublicAudit } from '../models/AuditLog.js'
import { getPlatformSettings, toPublicSettings } from '../models/PlatformSettings.js'
import { Property } from '../models/Property.js'
import { Unit } from '../models/Unit.js'
import { Tenancy } from '../models/Tenancy.js'
import { Bill } from '../models/Bill.js'
import { getEntitlements, measureUsage, resolveFeatures, resolveLimits } from '../services/entitlements.js'
import { countOrgData, purgeOrg } from '../services/purge.js'
import { HttpError } from '../utils/http.js'
import {
  acceptDealSchema,
  createInvoiceSchema,
  createOwnerSchema,
  dealSchema,
  deleteOrgSchema,
  reasonSchema,
  markInvoicePaidSchema,
  planSchema,
  reverseInvoiceSchema,
  updateInvoiceSchema,
  platformSettingsSchema,
  resetOwnerPasswordSchema,
  subscriptionSchema,
  suspendOrgSchema,
  updateDealSchema,
  updateOrgSchema,
  updatePlanSchema,
} from '../validation/platform.js'

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]

const oid = (value: string, what = 'record') => {
  if (!Types.ObjectId.isValid(value)) throw new HttpError(400, `Invalid ${what} id.`)
  return new Types.ObjectId(value)
}

const parseDate = (value?: string | null) => (value ? new Date(value) : null)

/**
 * Apply a partial patch to a nested document object, ignoring keys the caller
 * left out. Reassigning the whole object (rather than mutating it) is what
 * makes Mongoose notice the change on a nested path.
 */
function merge<T>(base: T, patch?: unknown): T {
  if (!patch || typeof patch !== 'object') return base
  const out = { ...(base ?? {}) } as Record<string, unknown>
  for (const [key, value] of Object.entries(patch as Record<string, unknown>)) {
    if (value !== undefined) out[key] = value
  }
  return out as T
}

async function actor(req: Request) {
  const user = await User.findById(req.auth!.sub).select('name')
  return { id: req.auth!.sub, name: user?.name ?? 'Super admin' }
}

/* ========================================================================== */
/*                                  catalog                                   */
/* ========================================================================== */

/** The feature and limit vocabulary the console builds its editors from. */
export async function getCatalog(_req: Request, res: Response) {
  res.json({ groups: FEATURE_GROUPS, features: FEATURES, limits: LIMITS })
}

/* ========================================================================== */
/*                                 overview                                   */
/* ========================================================================== */

/**
 * The business at a glance: recurring revenue, where it comes from, what is at
 * risk, and what is still in the pipeline.
 */
export async function getOverview(_req: Request, res: Response) {
  const [orgs, subs, plans, invoices, deals] = await Promise.all([
    Organization.find().sort({ createdAt: -1 }),
    Subscription.find(),
    Plan.find(),
    Invoice.find(),
    Deal.find(),
  ])

  const planById = new Map(plans.map((p) => [p._id.toString(), p]))
  const orgById = new Map(orgs.map((o) => [o._id.toString(), o]))

  const liveSubs = subs.filter((s) => isLive(s.status))
  const payingSubs = liveSubs.filter((s) => s.status !== 'trialing')

  const mrr = payingSubs.reduce((sum, s) => sum + monthlyRecurring(s), 0)
  const trialMrr = liveSubs
    .filter((s) => s.status === 'trialing')
    .reduce((sum, s) => sum + monthlyRecurring(s), 0)

  // Collected revenue, month by month, for the last 12 months.
  const now = new Date()
  const revenueByMonth: { month: string; collected: number; billed: number }[] = []
  for (let i = 11; i >= 0; i--) {
    const start = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1)
    const inWindow = (d?: Date | null) =>
      !!d && new Date(d) >= start && new Date(d) < end
    revenueByMonth.push({
      month: `${MONTHS[start.getMonth()]} ${String(start.getFullYear()).slice(2)}`,
      collected: invoices
        .filter((inv) => inv.status === 'paid' && inWindow(inv.paidAt))
        .reduce((sum, inv) => sum + inv.total, 0),
      billed: invoices
        .filter((inv) => inv.status !== 'void' && inWindow(inv.issuedAt))
        .reduce((sum, inv) => sum + inv.total, 0),
    })
  }

  // Owner signups per month, same window.
  const signupsByMonth = revenueByMonth.map((row, idx) => {
    const start = new Date(now.getFullYear(), now.getMonth() - (11 - idx), 1)
    const end = new Date(now.getFullYear(), now.getMonth() - (11 - idx) + 1, 1)
    return {
      month: row.month,
      owners: orgs.filter((o) => {
        const at = o.onboardedAt ?? (o as { createdAt?: Date }).createdAt
        return !!at && new Date(at) >= start && new Date(at) < end
      }).length,
    }
  })

  const byPlan = plans
    .map((p) => {
      const mine = liveSubs.filter((s) => s.plan.toString() === p._id.toString())
      return {
        planId: p._id.toString(),
        name: p.name,
        accent: p.accent ?? 'primary',
        customers: mine.length,
        mrr: mine
          .filter((s) => s.status !== 'trialing')
          .reduce((sum, s) => sum + monthlyRecurring(s), 0),
      }
    })
    .sort((a, b) => b.mrr - a.mrr)

  const outstanding = invoices
    .filter((inv) => effectiveInvoiceStatus(inv) === 'due' || effectiveInvoiceStatus(inv) === 'overdue')
    .reduce((sum, inv) => sum + inv.total, 0)
  const overdueCount = invoices.filter((inv) => effectiveInvoiceStatus(inv) === 'overdue').length

  const openDeals = deals.filter((d) => d.status === 'draft' || d.status === 'sent')
  const pipelineValue = openDeals.reduce((sum, d) => {
    const plan = planById.get(d.plan.toString())
    if (!plan) return sum
    const list = planBasePrice(plan, d.billingCycle as 'monthly' | 'yearly', d.prospect?.unitCount ?? 0)
    const priced = dealToPricing(d, list)
    const value = effectivePrice(priced)
    return sum + (d.billingCycle === 'yearly' ? Math.round(value / 12) : value)
  }, 0)

  // Portfolio scale running through the platform — the story of your reach.
  const [propertyCount, unitCount, tenantCount, tenantUsers] = await Promise.all([
    Property.countDocuments(),
    Unit.countDocuments(),
    Tenancy.countDocuments({ occupancy: { $ne: 'vacated' } }),
    User.countDocuments({ role: 'tenant' }),
  ])
  const rentProcessed = await Bill.aggregate<{ _id: null; total: number }>([
    { $match: { status: 'paid' } },
    { $group: { _id: null, total: { $sum: '$amount' } } },
  ])

  const topOrgs = liveSubs
    .map((s) => {
      const org = orgById.get(s.org.toString())
      const plan = planById.get(s.plan.toString())
      return {
        orgId: s.org.toString(),
        name: org?.name ?? 'Unknown',
        planName: plan?.name ?? '—',
        status: s.status,
        mrr: monthlyRecurring(s),
      }
    })
    .sort((a, b) => b.mrr - a.mrr)
    .slice(0, 8)

  const recentActivity = (await AuditLog.find().sort({ at: -1 }).limit(12)).map(toPublicAudit)

  const churned = subs.filter((s) => s.status === 'cancelled' || s.status === 'expired').length
  const churnRate = subs.length ? Math.round((churned / subs.length) * 1000) / 10 : 0

  res.json({
    stats: {
      mrr,
      arr: mrr * 12,
      trialMrr,
      customers: payingSubs.length,
      trials: liveSubs.length - payingSubs.length,
      totalOrgs: orgs.length,
      suspended: orgs.filter((o) => o.status === 'suspended').length,
      outstanding,
      overdueCount,
      pipelineValue,
      openDeals: openDeals.length,
      churnRate,
      arpu: payingSubs.length ? Math.round(mrr / payingSubs.length) : 0,
    },
    reach: {
      properties: propertyCount,
      units: unitCount,
      tenants: tenantCount,
      tenantUsers,
      rentProcessed: rentProcessed[0]?.total ?? 0,
    },
    revenueByMonth,
    signupsByMonth,
    byPlan,
    topOrgs,
    recentActivity,
  })
}

/* ========================================================================== */
/*                                   plans                                    */
/* ========================================================================== */

export async function listPlans(_req: Request, res: Response) {
  const plans = await Plan.find().sort({ sortOrder: 1, monthlyPrice: 1 })
  const counts = await Subscription.aggregate<{ _id: Types.ObjectId; n: number }>([
    { $match: { status: { $in: ['trialing', 'active', 'past_due'] } } },
    { $group: { _id: '$plan', n: { $sum: 1 } } },
  ])
  const countBy = new Map(counts.map((c) => [c._id.toString(), c.n]))
  res.json({
    plans: plans.map((p) => ({
      ...toPublicPlan(p),
      customers: countBy.get(p._id.toString()) ?? 0,
    })),
  })
}

export async function createPlan(req: Request, res: Response) {
  const input = planSchema.parse(req.body)
  if (await Plan.findOne({ slug: input.slug })) {
    throw new HttpError(409, 'A plan with that slug already exists.')
  }
  if (input.isDefault) await Plan.updateMany({}, { $set: { isDefault: false } })

  const plan = await Plan.create({
    ...input,
    features: sanitizeFeatures(input.features),
    limits: normalizeLimits(input.limits as Record<string, unknown>),
  })

  const who = await actor(req)
  await recordAudit({
    actor: who.id,
    actorName: who.name,
    action: 'plan.create',
    targetType: 'plan',
    targetId: plan._id.toString(),
    targetLabel: plan.name,
    summary: `Created plan "${plan.name}"`,
  })
  res.status(201).json({ plan: toPublicPlan(plan) })
}

export async function updatePlan(req: Request, res: Response) {
  const input = updatePlanSchema.parse(req.body)
  const plan = await Plan.findById(oid(req.params.id, 'plan'))
  if (!plan) throw new HttpError(404, 'Plan not found.')

  if (input.slug && input.slug !== plan.slug) {
    if (await Plan.findOne({ slug: input.slug, _id: { $ne: plan._id } })) {
      throw new HttpError(409, 'A plan with that slug already exists.')
    }
  }
  if (input.isDefault) await Plan.updateMany({ _id: { $ne: plan._id } }, { $set: { isDefault: false } })

  Object.assign(plan, {
    ...input,
    features: input.features ? sanitizeFeatures(input.features) : plan.features,
    limits: input.limits
      ? normalizeLimits({ ...(plan.limits as object), ...(input.limits as object) } as Record<string, unknown>)
      : plan.limits,
  })
  await plan.save()

  const who = await actor(req)
  await recordAudit({
    actor: who.id,
    actorName: who.name,
    action: 'plan.update',
    targetType: 'plan',
    targetId: plan._id.toString(),
    targetLabel: plan.name,
    summary: `Updated plan "${plan.name}"`,
  })
  res.json({ plan: toPublicPlan(plan) })
}

/** Copy a plan so a variant can be drafted without touching the original. */
export async function duplicatePlan(req: Request, res: Response) {
  const source = await Plan.findById(oid(req.params.id, 'plan'))
  if (!source) throw new HttpError(404, 'Plan not found.')

  let slug = `${source.slug}-copy`
  let n = 2
  while (await Plan.findOne({ slug })) slug = `${source.slug}-copy-${n++}`

  const copy = await Plan.create({
    ...source.toObject(),
    _id: undefined,
    name: `${source.name} (copy)`,
    slug,
    isDefault: false,
    isPublic: false,
    status: 'active',
    createdAt: undefined,
    updatedAt: undefined,
  })
  res.status(201).json({ plan: toPublicPlan(copy) })
}

export async function deletePlan(req: Request, res: Response) {
  const id = oid(req.params.id, 'plan')
  const inUse = await Subscription.countDocuments({ plan: id })
  if (inUse > 0) {
    throw new HttpError(
      409,
      `${inUse} customer${inUse === 1 ? ' is' : 's are'} on this plan. Archive it instead.`
    )
  }
  const plan = await Plan.findByIdAndDelete(id)
  if (!plan) throw new HttpError(404, 'Plan not found.')

  const who = await actor(req)
  await recordAudit({
    actor: who.id,
    actorName: who.name,
    action: 'plan.delete',
    targetType: 'plan',
    targetId: id.toString(),
    targetLabel: plan.name,
    summary: `Deleted plan "${plan.name}"`,
  })
  res.json({ ok: true })
}

/* ========================================================================== */
/*                              organizations                                 */
/* ========================================================================== */

/** Row shape for the customers table: who they are and what they are worth. */
async function orgRow(
  org: { _id: Types.ObjectId; name: string; status?: string; tags?: string[]; onboardedAt?: Date | null; createdAt?: Date },
  sub: { plan: Types.ObjectId; status: string; billingCycle: string; trialEndsAt?: Date | null } | null,
  planName: string,
  owner: { name: string; email?: string | null; phone: string } | null,
  mrr: number,
  counts: { units: number; tenants: number }
) {
  return {
    id: org._id.toString(),
    name: org.name,
    status: org.status ?? 'active',
    tags: org.tags ?? [],
    onboardedAt: new Date(org.onboardedAt ?? org.createdAt ?? Date.now()).toISOString(),
    ownerName: owner?.name ?? '',
    ownerEmail: owner?.email ?? '',
    ownerPhone: owner?.phone ?? '',
    planName,
    subscriptionStatus: sub?.status ?? 'none',
    billingCycle: sub?.billingCycle ?? 'monthly',
    trialEndsAt: sub?.trialEndsAt ? new Date(sub.trialEndsAt).toISOString() : null,
    mrr,
    units: counts.units,
    tenants: counts.tenants,
  }
}

export async function listOrgs(_req: Request, res: Response) {
  const orgs = await Organization.find().sort({ createdAt: -1 })
  const ids = orgs.map((o) => o._id)

  const [subs, plans, owners, unitCounts, tenantCounts] = await Promise.all([
    Subscription.find({ org: { $in: ids } }),
    Plan.find(),
    User.find({ org: { $in: ids }, role: 'admin' }).select('name email phone org'),
    Unit.aggregate<{ _id: Types.ObjectId; n: number }>([
      { $match: { org: { $in: ids } } },
      { $group: { _id: '$org', n: { $sum: 1 } } },
    ]),
    Tenancy.aggregate<{ _id: Types.ObjectId; n: number }>([
      { $match: { org: { $in: ids }, occupancy: { $ne: 'vacated' } } },
      { $group: { _id: '$org', n: { $sum: 1 } } },
    ]),
  ])

  const subBy = new Map(subs.map((s) => [s.org.toString(), s]))
  const planBy = new Map(plans.map((p) => [p._id.toString(), p]))
  const ownerBy = new Map(owners.map((u) => [u.org?.toString() ?? '', u]))
  const unitBy = new Map(unitCounts.map((c) => [c._id.toString(), c.n]))
  const tenantBy = new Map(tenantCounts.map((c) => [c._id.toString(), c.n]))

  const rows = await Promise.all(
    orgs.map((org) => {
      const key = org._id.toString()
      const sub = subBy.get(key) ?? null
      const plan = sub ? planBy.get(sub.plan.toString()) : null
      return orgRow(
        org,
        sub,
        plan?.name ?? 'Unassigned',
        ownerBy.get(key) ?? null,
        sub && isLive(sub.status) && sub.status !== 'trialing' ? monthlyRecurring(sub) : 0,
        { units: unitBy.get(key) ?? 0, tenants: tenantBy.get(key) ?? 0 }
      )
    })
  )

  res.json({ orgs: rows })
}

/** Everything about one customer: account, plan, entitlements, usage, money. */
export async function getOrg(req: Request, res: Response) {
  const id = oid(req.params.id, 'organization')
  const org = await Organization.findById(id)
  if (!org) throw new HttpError(404, 'Organization not found.')

  const [sub, owner, entitlements, usage, invoices, deals] = await Promise.all([
    Subscription.findOne({ org: id }),
    User.findOne({ org: id, role: 'admin' }).select('name email phone status createdAt'),
    getEntitlements(id),
    measureUsage(id),
    Invoice.find({ org: id }).sort({ issuedAt: -1 }).limit(24),
    Deal.find({ org: id }).sort({ createdAt: -1 }),
  ])
  const plan = sub ? await Plan.findById(sub.plan) : null

  res.json({
    org: {
      id: org._id.toString(),
      name: org.name,
      status: org.status ?? 'active',
      tags: org.tags ?? [],
      internalNotes: org.internalNotes ?? '',
      onboardedAt: new Date(org.onboardedAt ?? Date.now()).toISOString(),
      ownerContact: {
        name: org.ownerContact?.name ?? '',
        email: org.ownerContact?.email ?? '',
        phone: org.ownerContact?.phone ?? '',
        city: org.ownerContact?.city ?? '',
      },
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
        tenantPaymentMethods: org.settings?.tenantPaymentMethods ?? [],
      },
    },
    owner: owner
      ? {
          id: owner._id.toString(),
          name: owner.name,
          email: owner.email ?? '',
          phone: owner.phone,
          status: owner.status ?? 'active',
        }
      : null,
    subscription: sub
      ? {
          id: sub._id.toString(),
          planId: sub.plan.toString(),
          planName: plan?.name ?? '—',
          status: sub.status,
          billingCycle: sub.billingCycle,
          basePrice: sub.basePrice ?? 0,
          discountPercent: sub.discountPercent ?? 0,
          discountAmount: sub.discountAmount ?? 0,
          customPrice: sub.customPrice ?? null,
          setupFee: sub.setupFee ?? 0,
          discountMonths: sub.discountMonths ?? 0,
          quantity: sub.quantity ?? 0,
          effectivePrice: effectivePrice(sub),
          mrr: monthlyRecurring(sub),
          extraFeatures: sub.extraFeatures ?? [],
          blockedFeatures: sub.blockedFeatures ?? [],
          limitOverrides: sub.limitOverrides ?? {},
          startedAt: sub.startedAt ? new Date(sub.startedAt).toISOString() : null,
          trialEndsAt: sub.trialEndsAt ? new Date(sub.trialEndsAt).toISOString() : null,
          currentPeriodEnd: sub.currentPeriodEnd
            ? new Date(sub.currentPeriodEnd).toISOString()
            : null,
          notes: sub.notes ?? '',
        }
      : null,
    entitlements: { features: entitlements.features, limits: entitlements.limits },
    usage,
    invoices: invoices.map((inv) => toPublicInvoice(inv, org.name)),
    deals: deals.map(publicDeal),
  })
}

/**
 * Provision a new owner end to end: the workspace, the login they will be
 * given, and the subscription that decides what they can see.
 */
export async function createOwner(req: Request, res: Response) {
  const input = createOwnerSchema.parse(req.body)

  const clash = await User.findOne({ $or: [{ email: input.email }, { phone: input.phone }] })
  if (clash) throw new HttpError(409, 'An account with this email or phone already exists.')

  const settings = await getPlatformSettings()
  const plan = input.planId
    ? await Plan.findById(oid(input.planId, 'plan'))
    : settings.defaultPlan
      ? await Plan.findById(settings.defaultPlan)
      : await Plan.findOne({ isDefault: true })
  if (!plan) throw new HttpError(400, 'No plan available. Create a plan first.')

  const passwordHash = await bcrypt.hash(input.password, 10)
  const user = await User.create({
    name: input.ownerName,
    email: input.email,
    phone: input.phone,
    passwordHash,
    role: 'admin',
    profileComplete: true,
  })

  const org = await Organization.create({
    name: input.orgName,
    owner: user._id,
    status: 'active',
    tags: input.tags,
    internalNotes: input.internalNotes,
    ownerContact: {
      name: input.ownerName,
      email: input.email,
      phone: input.phone,
      city: input.city,
    },
  })
  user.org = org._id
  await user.save()

  const deal = input.dealId ? await Deal.findById(oid(input.dealId, 'deal')) : null
  const listPrice = planBasePrice(plan, input.billingCycle, 0)
  const pricing = deal ? dealToPricing(deal, listPrice) : { basePrice: listPrice, discountPercent: 0, discountAmount: 0, customPrice: null }

  const trialDays = input.activateNow ? 0 : (input.trialDays ?? plan.trialDays ?? settings.defaultTrialDays ?? 0)
  const now = new Date()
  const sub = await Subscription.create({
    org: org._id,
    plan: plan._id,
    deal: deal?._id ?? null,
    status: trialDays > 0 ? 'trialing' : 'active',
    billingCycle: input.billingCycle,
    currency: plan.currency ?? 'INR',
    ...pricing,
    setupFee: deal?.pricing?.setupFee ?? plan.setupFee ?? 0,
    discountMonths: deal?.pricing?.durationMonths ?? 0,
    extraFeatures: sanitizeFeatures(deal?.extraFeatures),
    blockedFeatures: sanitizeFeatures(deal?.blockedFeatures),
    limitOverrides: deal?.limitOverrides ?? {},
    startedAt: now,
    trialEndsAt: trialDays > 0 ? new Date(now.getTime() + trialDays * 86_400_000) : null,
    currentPeriodStart: now,
    currentPeriodEnd: advancePeriod(now, input.billingCycle),
  })

  if (deal) {
    deal.org = org._id
    deal.status = 'accepted'
    deal.acceptedAt = now
    await deal.save()
  }

  const who = await actor(req)
  await recordAudit({
    actor: who.id,
    actorName: who.name,
    action: 'org.create',
    targetType: 'org',
    targetId: org._id.toString(),
    targetLabel: org.name,
    summary: `Provisioned "${org.name}" on ${plan.name} for ${input.ownerName}`,
    meta: { planId: plan._id.toString(), trialDays },
  })

  res.status(201).json({
    org: { id: org._id.toString(), name: org.name },
    owner: toPublicUser(user),
    subscription: { id: sub._id.toString(), status: sub.status },
    /** Echoed once so the console can show the credentials to hand over. */
    credentials: { identifier: input.email, password: input.password },
  })
}

export async function updateOrg(req: Request, res: Response) {
  const input = updateOrgSchema.parse(req.body)
  const org = await Organization.findById(oid(req.params.id, 'organization'))
  if (!org) throw new HttpError(404, 'Organization not found.')

  if (input.name !== undefined) org.name = input.name
  if (input.status !== undefined) org.status = input.status
  if (input.tags !== undefined) org.tags = input.tags
  if (input.internalNotes !== undefined) org.internalNotes = input.internalNotes
  org.ownerContact = merge(org.ownerContact, input.ownerContact)
  org.branding = merge(org.branding, input.branding)
  org.settings = merge(org.settings, input.settings)
  await org.save()

  const who = await actor(req)
  await recordAudit({
    actor: who.id,
    actorName: who.name,
    action: 'org.update',
    targetType: 'org',
    targetId: org._id.toString(),
    targetLabel: org.name,
    summary: `Updated account settings for "${org.name}"`,
  })
  res.json({ ok: true })
}

/** Freeze a workspace. Data is untouched; nobody in it can sign in or act. */
export async function suspendOrg(req: Request, res: Response) {
  const { reason } = suspendOrgSchema.parse(req.body)
  const org = await Organization.findById(oid(req.params.id, 'organization'))
  if (!org) throw new HttpError(404, 'Organization not found.')

  org.status = 'suspended'
  await org.save()
  await Subscription.updateOne(
    { org: org._id },
    { $set: { status: 'suspended', suspendedAt: new Date(), suspendReason: reason } }
  )

  const who = await actor(req)
  await recordAudit({
    actor: who.id,
    actorName: who.name,
    action: 'org.suspend',
    targetType: 'org',
    targetId: org._id.toString(),
    targetLabel: org.name,
    summary: `Suspended "${org.name}"${reason ? ` — ${reason}` : ''}`,
  })
  res.json({ ok: true })
}

export async function restoreOrg(req: Request, res: Response) {
  const org = await Organization.findById(oid(req.params.id, 'organization'))
  if (!org) throw new HttpError(404, 'Organization not found.')

  org.status = 'active'
  await org.save()
  const sub = await Subscription.findOne({ org: org._id })
  if (sub && sub.status === 'suspended') {
    sub.status = sub.trialEndsAt && new Date(sub.trialEndsAt) > new Date() ? 'trialing' : 'active'
    sub.suspendedAt = null
    sub.suspendReason = ''
    await sub.save()
  }

  const who = await actor(req)
  await recordAudit({
    actor: who.id,
    actorName: who.name,
    action: 'org.restore',
    targetType: 'org',
    targetId: org._id.toString(),
    targetLabel: org.name,
    summary: `Restored access for "${org.name}"`,
  })
  res.json({ ok: true })
}

/** Issue a new password for the owner's login and hand it back once. */
export async function resetOwnerPassword(req: Request, res: Response) {
  const { password } = resetOwnerPasswordSchema.parse(req.body)
  const id = oid(req.params.id, 'organization')
  const owner = await User.findOne({ org: id, role: 'admin' })
  if (!owner) throw new HttpError(404, 'This workspace has no owner login.')

  owner.passwordHash = await bcrypt.hash(password, 10)
  await owner.save()

  const who = await actor(req)
  await recordAudit({
    actor: who.id,
    actorName: who.name,
    action: 'org.reset-password',
    targetType: 'org',
    targetId: id.toString(),
    targetLabel: owner.name,
    summary: `Reset the owner password for ${owner.name}`,
  })
  res.json({ credentials: { identifier: owner.email || owner.phone, password } })
}

/* ========================================================================== */
/*                              subscriptions                                 */
/* ========================================================================== */

/**
 * Rewrite what one customer gets and pays. This is the lever behind every
 * bespoke arrangement — a private price, an extra module, a raised ceiling.
 */
export async function updateSubscription(req: Request, res: Response) {
  const input = subscriptionSchema.parse(req.body)
  const orgIdValue = oid(req.params.id, 'organization')
  const org = await Organization.findById(orgIdValue)
  if (!org) throw new HttpError(404, 'Organization not found.')

  let sub = await Subscription.findOne({ org: orgIdValue })
  if (!sub) {
    if (!input.planId) throw new HttpError(400, 'Pick a plan to start a subscription.')
    sub = new Subscription({ org: orgIdValue, plan: oid(input.planId, 'plan') })
  }

  if (input.planId) sub.plan = oid(input.planId, 'plan')
  const plan = await Plan.findById(sub.plan)
  if (!plan) throw new HttpError(400, 'That plan no longer exists.')

  if (input.billingCycle) sub.billingCycle = input.billingCycle
  if (input.quantity !== undefined) sub.quantity = input.quantity

  // Re-reading the list price is explicit: changing a plan should never
  // silently rewrite a price that was negotiated by hand.
  if (input.repriceFromPlan || input.basePrice === undefined) {
    if (input.repriceFromPlan) {
      sub.basePrice = planBasePrice(plan, sub.billingCycle as 'monthly' | 'yearly', sub.quantity ?? 0)
    }
  }
  if (input.basePrice !== undefined) sub.basePrice = input.basePrice
  if (!sub.basePrice) {
    sub.basePrice = planBasePrice(plan, sub.billingCycle as 'monthly' | 'yearly', sub.quantity ?? 0)
  }

  if (input.status) sub.status = input.status
  if (input.discountPercent !== undefined) sub.discountPercent = input.discountPercent
  if (input.discountAmount !== undefined) sub.discountAmount = input.discountAmount
  if (input.customPrice !== undefined) sub.customPrice = input.customPrice
  if (input.setupFee !== undefined) sub.setupFee = input.setupFee
  if (input.discountMonths !== undefined) sub.discountMonths = input.discountMonths
  if (input.extraFeatures) sub.extraFeatures = sanitizeFeatures(input.extraFeatures)
  if (input.blockedFeatures) sub.blockedFeatures = sanitizeFeatures(input.blockedFeatures)
  // Set each path rather than reassigning the subdocument — spreading a
  // Mongoose subdocument copies its internals, not its fields.
  if (input.limitOverrides) {
    for (const [key, value] of Object.entries(input.limitOverrides)) {
      sub.set(`limitOverrides.${key}`, value ?? null)
    }
  }
  if (input.trialEndsAt !== undefined) sub.trialEndsAt = parseDate(input.trialEndsAt)
  if (input.currentPeriodEnd !== undefined) sub.currentPeriodEnd = parseDate(input.currentPeriodEnd)
  if (input.notes !== undefined) sub.notes = input.notes
  sub.currency = plan.currency ?? 'INR'

  await sub.save()

  const who = await actor(req)
  await recordAudit({
    actor: who.id,
    actorName: who.name,
    action: 'subscription.update',
    targetType: 'org',
    targetId: orgIdValue.toString(),
    targetLabel: org.name,
    summary: `Set "${org.name}" to ${plan.name} at ${effectivePrice(sub)}/${sub.billingCycle === 'yearly' ? 'yr' : 'mo'}`,
    meta: { planId: plan._id.toString(), status: sub.status },
  })

  res.json({ ok: true, effectivePrice: effectivePrice(sub) })
}

/* ========================================================================== */
/*                                   deals                                    */
/* ========================================================================== */

function publicDeal(deal: InstanceType<typeof Deal>) {
  return {
    id: deal._id.toString(),
    code: deal.code,
    title: deal.title,
    orgId: deal.org ? deal.org.toString() : null,
    prospect: {
      name: deal.prospect?.name ?? '',
      business: deal.prospect?.business ?? '',
      email: deal.prospect?.email ?? '',
      phone: deal.prospect?.phone ?? '',
      city: deal.prospect?.city ?? '',
      unitCount: deal.prospect?.unitCount ?? 0,
    },
    planId: deal.plan.toString(),
    billingCycle: deal.billingCycle,
    pricing: {
      mode: deal.pricing?.mode ?? 'plan',
      percentOff: deal.pricing?.percentOff ?? 0,
      amountOff: deal.pricing?.amountOff ?? 0,
      customPrice: deal.pricing?.customPrice ?? 0,
      setupFee: deal.pricing?.setupFee ?? 0,
      durationMonths: deal.pricing?.durationMonths ?? 0,
    },
    trialDays: deal.trialDays ?? 0,
    extraFeatures: deal.extraFeatures ?? [],
    blockedFeatures: deal.blockedFeatures ?? [],
    limitOverrides: deal.limitOverrides ?? {},
    validUntil: deal.validUntil ? new Date(deal.validUntil).toISOString() : null,
    status: deal.status,
    terms: deal.terms ?? '',
    notes: deal.notes ?? '',
    createdAt: new Date((deal as { createdAt?: Date }).createdAt ?? Date.now()).toISOString(),
    acceptedAt: deal.acceptedAt ? new Date(deal.acceptedAt).toISOString() : null,
    isOpen: isDealOpen(deal),
  }
}

async function nextDealCode() {
  const year = new Date().getFullYear()
  const count = await Deal.countDocuments()
  return `TF-${year}-${String(count + 1).padStart(4, '0')}`
}

export async function listDeals(_req: Request, res: Response) {
  const [deals, plans, orgs] = await Promise.all([
    Deal.find().sort({ createdAt: -1 }),
    Plan.find(),
    Organization.find().select('name'),
  ])
  const planBy = new Map(plans.map((p) => [p._id.toString(), p]))
  const orgBy = new Map(orgs.map((o) => [o._id.toString(), o.name]))

  res.json({
    deals: deals.map((d) => {
      const plan = planBy.get(d.plan.toString())
      const list = plan
        ? planBasePrice(plan, d.billingCycle as 'monthly' | 'yearly', d.prospect?.unitCount ?? 0)
        : 0
      const priced = dealToPricing(d, list)
      return {
        ...publicDeal(d),
        planName: plan?.name ?? '—',
        orgName: d.org ? (orgBy.get(d.org.toString()) ?? '') : '',
        listPrice: list,
        dealPrice: effectivePrice(priced),
      }
    }),
  })
}

export async function createDeal(req: Request, res: Response) {
  const input = dealSchema.parse(req.body)
  const plan = await Plan.findById(oid(input.planId, 'plan'))
  if (!plan) throw new HttpError(400, 'That plan no longer exists.')

  const deal = await Deal.create({
    code: await nextDealCode(),
    title: input.title,
    org: input.orgId ? oid(input.orgId, 'organization') : null,
    prospect: input.prospect,
    plan: plan._id,
    billingCycle: input.billingCycle,
    pricing: input.pricing,
    trialDays: input.trialDays,
    extraFeatures: sanitizeFeatures(input.extraFeatures),
    blockedFeatures: sanitizeFeatures(input.blockedFeatures),
    limitOverrides: input.limitOverrides ?? {},
    validUntil: parseDate(input.validUntil),
    status: input.status ?? 'draft',
    terms: input.terms,
    notes: input.notes,
    createdBy: req.auth!.sub,
  })

  const who = await actor(req)
  await recordAudit({
    actor: who.id,
    actorName: who.name,
    action: 'deal.create',
    targetType: 'deal',
    targetId: deal._id.toString(),
    targetLabel: deal.code,
    summary: `Created deal ${deal.code} — ${deal.title}`,
  })
  res.status(201).json({ deal: publicDeal(deal) })
}

export async function updateDeal(req: Request, res: Response) {
  const input = updateDealSchema.parse(req.body)
  const deal = await Deal.findById(oid(req.params.id, 'deal'))
  if (!deal) throw new HttpError(404, 'Deal not found.')
  if (deal.status === 'accepted') {
    throw new HttpError(
      409,
      'This deal is locked because it was accepted. Reopen it first if the terms really did change.'
    )
  }

  if (input.title !== undefined) deal.title = input.title
  if (input.orgId !== undefined) deal.org = input.orgId ? oid(input.orgId, 'organization') : null
  deal.prospect = merge(deal.prospect, input.prospect)
  if (input.planId) deal.plan = oid(input.planId, 'plan')
  if (input.billingCycle) deal.billingCycle = input.billingCycle
  deal.pricing = merge(deal.pricing, input.pricing)
  if (input.trialDays !== undefined) deal.trialDays = input.trialDays
  if (input.extraFeatures) deal.extraFeatures = sanitizeFeatures(input.extraFeatures)
  if (input.blockedFeatures) deal.blockedFeatures = sanitizeFeatures(input.blockedFeatures)
  if (input.limitOverrides) {
    for (const [key, value] of Object.entries(input.limitOverrides)) {
      deal.set(`limitOverrides.${key}`, value ?? null)
    }
  }
  if (input.validUntil !== undefined) deal.validUntil = parseDate(input.validUntil)
  if (input.terms !== undefined) deal.terms = input.terms
  if (input.notes !== undefined) deal.notes = input.notes
  if (input.status) {
    deal.status = input.status
    if (input.status === 'sent' && !deal.sentAt) deal.sentAt = new Date()
  }
  await deal.save()
  res.json({ deal: publicDeal(deal) })
}

export async function deleteDeal(req: Request, res: Response) {
  const deal = await Deal.findById(oid(req.params.id, 'deal'))
  if (!deal) throw new HttpError(404, 'Deal not found.')
  if (deal.status === 'accepted') {
    throw new HttpError(409, 'Accepted deals are kept as a record and cannot be deleted.')
  }
  await deal.deleteOne()
  res.json({ ok: true })
}

/**
 * Accept a deal — the moment terms become access.
 *
 * If the deal names an existing org, its subscription is rewritten to the
 * agreed terms. If it names a prospect, a workspace and an owner login are
 * created in the same step, so the credentials can be handed over immediately.
 */
export async function acceptDeal(req: Request, res: Response) {
  const input = acceptDealSchema.parse(req.body)
  const deal = await Deal.findById(oid(req.params.id, 'deal'))
  if (!deal) throw new HttpError(404, 'Deal not found.')
  if (deal.status === 'accepted') throw new HttpError(409, 'This deal has already been accepted.')
  if (!isDealOpen(deal)) throw new HttpError(409, 'This deal has expired. Reissue it first.')

  const plan = await Plan.findById(deal.plan)
  if (!plan) throw new HttpError(400, 'That plan no longer exists.')

  const cycle = deal.billingCycle as 'monthly' | 'yearly'
  const listPrice = planBasePrice(plan, cycle, deal.prospect?.unitCount ?? 0)
  const pricing = dealToPricing(deal, listPrice)
  const now = new Date()

  let orgId = deal.org
  let credentials: { identifier: string; password: string } | null = null

  if (!orgId) {
    if (!input.createOwner) {
      throw new HttpError(400, 'This deal has no workspace yet — create the owner login to accept it.')
    }
    const name = input.ownerName || deal.prospect?.name
    const email = (input.ownerEmail || deal.prospect?.email || '').toLowerCase()
    const phone = (input.ownerPhone || deal.prospect?.phone || '').replace(/^(\+91|0)/, '').replace(/\s|-/g, '')
    const orgName = input.orgName || deal.prospect?.business || `${name}'s workspace`
    if (!name || !email || !phone || !input.password) {
      throw new HttpError(400, 'Name, email, phone and a password are needed to create the owner login.')
    }
    if (await User.findOne({ $or: [{ email }, { phone }] })) {
      throw new HttpError(409, 'An account with this email or phone already exists.')
    }

    const user = await User.create({
      name,
      email,
      phone,
      passwordHash: await bcrypt.hash(input.password, 10),
      role: 'admin',
      profileComplete: true,
    })
    const org = await Organization.create({
      name: orgName,
      owner: user._id,
      status: 'active',
      ownerContact: { name, email, phone, city: deal.prospect?.city ?? '' },
    })
    user.org = org._id
    await user.save()
    orgId = org._id
    deal.org = org._id
    credentials = { identifier: email, password: input.password }
  }

  const trialDays = deal.trialDays ?? 0
  await Subscription.findOneAndUpdate(
    { org: orgId },
    {
      $set: {
        org: orgId,
        plan: plan._id,
        deal: deal._id,
        status: trialDays > 0 ? 'trialing' : 'active',
        billingCycle: cycle,
        currency: plan.currency ?? 'INR',
        ...pricing,
        setupFee: deal.pricing?.setupFee ?? 0,
        discountMonths: deal.pricing?.durationMonths ?? 0,
        quantity: deal.prospect?.unitCount ?? 0,
        extraFeatures: sanitizeFeatures(deal.extraFeatures),
        blockedFeatures: sanitizeFeatures(deal.blockedFeatures),
        limitOverrides: deal.limitOverrides ?? {},
        startedAt: now,
        trialEndsAt: trialDays > 0 ? new Date(now.getTime() + trialDays * 86_400_000) : null,
        currentPeriodStart: now,
        currentPeriodEnd: advancePeriod(now, cycle),
        suspendedAt: null,
        suspendReason: '',
      },
    },
    { upsert: true, new: true }
  )

  deal.status = 'accepted'
  deal.acceptedAt = now
  deal.closedAt = now
  await deal.save()

  const who = await actor(req)
  await recordAudit({
    actor: who.id,
    actorName: who.name,
    action: 'deal.accept',
    targetType: 'deal',
    targetId: deal._id.toString(),
    targetLabel: deal.code,
    summary: `Accepted deal ${deal.code} — ${plan.name} at ${effectivePrice(pricing)}/${cycle === 'yearly' ? 'yr' : 'mo'}`,
    meta: { orgId: orgId?.toString() },
  })

  res.json({ ok: true, orgId: orgId?.toString() ?? null, credentials })
}

/* ========================================================================== */
/*                                 invoices                                   */
/* ========================================================================== */

async function nextInvoiceNumber() {
  const settings = await getPlatformSettings()
  const prefix = settings.billing?.invoicePrefix ?? 'TF'
  const now = new Date()
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`
  const count = await Invoice.countDocuments()
  return `${prefix}-${stamp}-${String(count + 1).padStart(4, '0')}`
}

export async function listInvoices(_req: Request, res: Response) {
  const [invoices, orgs] = await Promise.all([
    Invoice.find().sort({ issuedAt: -1 }).limit(300),
    Organization.find().select('name'),
  ])
  const orgBy = new Map(orgs.map((o) => [o._id.toString(), o.name]))
  res.json({
    invoices: invoices.map((inv) => toPublicInvoice(inv, orgBy.get(inv.org.toString()) ?? '')),
  })
}

export async function createInvoice(req: Request, res: Response) {
  const input = createInvoiceSchema.parse(req.body)
  const org = await Organization.findById(oid(input.orgId, 'organization'))
  if (!org) throw new HttpError(404, 'Organization not found.')

  const settings = await getPlatformSettings()
  const sub = await Subscription.findOne({ org: org._id })
  const lines = input.lines.map((l) => ({
    label: l.label,
    quantity: l.quantity,
    unitAmount: l.unitAmount,
    amount: Math.round(l.quantity * l.unitAmount),
  }))
  const subtotal = lines.reduce((sum, l) => sum + l.amount, 0)
  const taxable = Math.max(0, subtotal - input.discount)
  const tax = Math.round((taxable * input.taxPercent) / 100)

  const invoice = await Invoice.create({
    number: await nextInvoiceNumber(),
    org: org._id,
    subscription: sub?._id ?? null,
    plan: sub?.plan ?? null,
    period: input.period,
    lines,
    subtotal,
    discount: input.discount,
    taxPercent: input.taxPercent,
    tax,
    total: taxable + tax,
    currency: sub?.currency ?? settings.currency ?? 'INR',
    status: 'due',
    issuedAt: new Date(),
    dueAt: parseDate(input.dueAt) ?? new Date(Date.now() + (settings.billing?.graceDays ?? 7) * 86_400_000),
    notes: input.notes,
    audit: [
      {
        action: 'issued',
        at: new Date(),
        byName: (await actor(req)).name,
        details: 'Created by hand',
      },
    ],
  })

  res.status(201).json({ invoice: toPublicInvoice(invoice, org.name) })
}

/**
 * Raise this period's invoice straight from the subscription, so the amount
 * billed always matches the amount agreed.
 */
export async function generateInvoiceForOrg(req: Request, res: Response) {
  const orgIdValue = oid(req.params.id, 'organization')
  const [org, sub, settings] = await Promise.all([
    Organization.findById(orgIdValue),
    Subscription.findOne({ org: orgIdValue }),
    getPlatformSettings(),
  ])
  if (!org) throw new HttpError(404, 'Organization not found.')
  if (!sub) throw new HttpError(400, 'This workspace has no subscription to bill.')

  const plan = await Plan.findById(sub.plan)
  const price = effectivePrice(sub)
  const periodStart = sub.currentPeriodStart ? new Date(sub.currentPeriodStart) : new Date()
  const periodEnd = sub.currentPeriodEnd ?? advancePeriod(periodStart, sub.billingCycle as 'monthly' | 'yearly')
  const period =
    sub.billingCycle === 'yearly'
      ? `${periodStart.getFullYear()}–${new Date(periodEnd).getFullYear()}`
      : `${MONTHS[periodStart.getMonth()]} ${periodStart.getFullYear()}`

  const lines = [
    {
      label: `${plan?.name ?? 'Subscription'} — ${sub.billingCycle === 'yearly' ? 'annual' : 'monthly'}`,
      quantity: 1,
      unitAmount: price,
      amount: price,
    },
  ]
  // The setup fee is a one-off: only ever on the first invoice for the account.
  const firstInvoice = (await Invoice.countDocuments({ org: orgIdValue })) === 0
  if (firstInvoice && (sub.setupFee ?? 0) > 0) {
    lines.push({ label: 'One-time setup', quantity: 1, unitAmount: sub.setupFee ?? 0, amount: sub.setupFee ?? 0 })
  }

  const subtotal = lines.reduce((sum, l) => sum + l.amount, 0)
  const taxPercent = settings.billing?.taxPercent ?? 0
  const tax = Math.round((subtotal * taxPercent) / 100)

  const invoice = await Invoice.create({
    number: await nextInvoiceNumber(),
    org: org._id,
    subscription: sub._id,
    plan: sub.plan,
    period,
    periodStart,
    periodEnd,
    lines,
    subtotal,
    discount: 0,
    taxPercent,
    tax,
    total: subtotal + tax,
    currency: sub.currency ?? 'INR',
    status: 'due',
    issuedAt: new Date(),
    dueAt: new Date(Date.now() + (settings.billing?.graceDays ?? 7) * 86_400_000),
  })

  // Roll the subscription forward so the next generate covers the next period.
  sub.currentPeriodStart = new Date(periodEnd)
  sub.currentPeriodEnd = advancePeriod(new Date(periodEnd), sub.billingCycle as 'monthly' | 'yearly')
  await sub.save()

  res.status(201).json({ invoice: toPublicInvoice(invoice, org.name) })
}

/**
 * Record a payment — or correct one already recorded.
 *
 * Re-running this on a paid invoice is how a wrong method, reference or date
 * gets fixed without unwinding the payment itself, which is the common case:
 * the money did arrive, it just arrived by a different route than was typed.
 */
export async function markInvoicePaid(req: Request, res: Response) {
  const input = markInvoicePaidSchema.parse(req.body)
  const invoice = await Invoice.findById(oid(req.params.id, 'invoice'))
  if (!invoice) throw new HttpError(404, 'Invoice not found.')
  if (invoice.status === 'void') {
    throw new HttpError(409, 'This invoice was voided. Reissue it instead.')
  }

  const wasPaid = invoice.status === 'paid'
  const describe = () =>
    `${invoice.method || 'payment'}${
      invoice.paidAt ? ` on ${new Date(invoice.paidAt).toISOString().slice(0, 10)}` : ''
    }${invoice.reference ? ` (ref ${invoice.reference})` : ''}`

  const before = wasPaid ? describe() : ''

  invoice.status = 'paid'
  invoice.paidAt = parseDate(input.paidAt) ?? invoice.paidAt ?? new Date()
  invoice.method = input.method
  invoice.reference = input.reference
  const after = describe()

  const who = await actor(req)
  invoice.audit.push({
    action: wasPaid ? 'payment-corrected' : 'paid',
    at: new Date(),
    by: new Types.ObjectId(who.id),
    byName: who.name,
    reason: '',
    details: wasPaid ? `${before} -> ${after}` : `Recorded ${after}`,
  })
  await invoice.save()

  // Clear a past-due flag the moment the money lands.
  if (!wasPaid) {
    await Subscription.updateOne(
      { org: invoice.org, status: 'past_due' },
      { $set: { status: 'active' } }
    )
  }

  await recordAudit({
    actor: who.id,
    actorName: who.name,
    action: wasPaid ? 'invoice.payment-corrected' : 'invoice.paid',
    targetType: 'invoice',
    targetId: invoice._id.toString(),
    targetLabel: invoice.number,
    summary: wasPaid
      ? `Corrected the payment on ${invoice.number}: ${before} -> ${after}`
      : `Recorded payment of ${invoice.total} against ${invoice.number}`,
  })
  res.json({ ok: true })
}

/**
 * Undo a recorded payment, putting the invoice back to outstanding.
 *
 * A reason is required and kept: reversing money that was reported as received
 * is exactly the kind of change someone will ask about later.
 */
export async function reverseInvoicePayment(req: Request, res: Response) {
  const { reason } = reverseInvoiceSchema.parse(req.body)
  const invoice = await Invoice.findById(oid(req.params.id, 'invoice'))
  if (!invoice) throw new HttpError(404, 'Invoice not found.')
  if (invoice.status !== 'paid') throw new HttpError(409, 'This invoice is not marked paid.')

  const was = `${invoice.method || 'payment'}${
    invoice.paidAt ? ` on ${new Date(invoice.paidAt).toISOString().slice(0, 10)}` : ''
  }`
  invoice.status = 'due'
  invoice.paidAt = null
  invoice.method = ''
  invoice.reference = ''

  const who = await actor(req)
  invoice.audit.push({
    action: 'reversed',
    at: new Date(),
    by: new Types.ObjectId(who.id),
    byName: who.name,
    reason,
    details: `Reversed ${was}`,
  })
  await invoice.save()

  await recordAudit({
    actor: who.id,
    actorName: who.name,
    action: 'invoice.reversed',
    targetType: 'invoice',
    targetId: invoice._id.toString(),
    targetLabel: invoice.number,
    summary: `Reversed the payment on ${invoice.number} — ${reason}`,
  })
  res.json({ ok: true })
}

/**
 * Correct an invoice that is still outstanding.
 *
 * A paid invoice is deliberately locked: reverse the payment first. Editing the
 * amount of something already reported as settled would leave the record and
 * the money disagreeing, with no trace of which one was right.
 */
export async function updateInvoice(req: Request, res: Response) {
  const input = updateInvoiceSchema.parse(req.body)
  const invoice = await Invoice.findById(oid(req.params.id, 'invoice'))
  if (!invoice) throw new HttpError(404, 'Invoice not found.')
  if (invoice.status === 'paid') {
    throw new HttpError(409, 'Reverse the payment before editing a paid invoice.')
  }
  if (invoice.status === 'void') throw new HttpError(409, 'This invoice was voided.')

  const changes: string[] = []
  const previousTotal = invoice.total

  if (input.period !== undefined && input.period !== invoice.period) {
    changes.push(`period ${invoice.period} -> ${input.period}`)
    invoice.period = input.period
  }
  if (input.lines) {
    // set() rather than assignment: `lines` is a DocumentArray, which a plain
    // array is not — Mongoose casts it for us on the way in.
    invoice.set(
      'lines',
      input.lines.map((l) => ({
        label: l.label,
        quantity: l.quantity,
        unitAmount: l.unitAmount,
        amount: Math.round(l.quantity * l.unitAmount),
      }))
    )
  }
  if (input.discount !== undefined) invoice.discount = input.discount
  if (input.taxPercent !== undefined) invoice.taxPercent = input.taxPercent
  if (input.dueAt !== undefined) invoice.dueAt = parseDate(input.dueAt)
  if (input.notes !== undefined) invoice.notes = input.notes

  // Always recompute — the stored totals are derived, never authoritative.
  const subtotal = (invoice.lines ?? []).reduce((sum, l) => sum + l.amount, 0)
  const taxable = Math.max(0, subtotal - (invoice.discount ?? 0))
  invoice.subtotal = subtotal
  invoice.tax = Math.round((taxable * (invoice.taxPercent ?? 0)) / 100)
  invoice.total = taxable + invoice.tax

  if (invoice.total !== previousTotal) {
    changes.push(`total ${previousTotal} -> ${invoice.total}`)
  }

  const who = await actor(req)
  invoice.audit.push({
    action: 'edited',
    at: new Date(),
    by: new Types.ObjectId(who.id),
    byName: who.name,
    reason: '',
    details: changes.join(', ') || 'Details updated',
  })
  await invoice.save()

  await recordAudit({
    actor: who.id,
    actorName: who.name,
    action: 'invoice.edited',
    targetType: 'invoice',
    targetId: invoice._id.toString(),
    targetLabel: invoice.number,
    summary: `Edited ${invoice.number}${changes.length ? ` — ${changes.join(', ')}` : ''}`,
  })

  const org = await Organization.findById(invoice.org).select('name')
  res.json({ invoice: toPublicInvoice(invoice, org?.name ?? '') })
}

export async function voidInvoice(req: Request, res: Response) {
  const invoice = await Invoice.findById(oid(req.params.id, 'invoice'))
  if (!invoice) throw new HttpError(404, 'Invoice not found.')

  const who = await actor(req)
  invoice.status = 'void'
  invoice.audit.push({
    action: 'voided',
    at: new Date(),
    by: new Types.ObjectId(who.id),
    byName: who.name,
    reason: '',
    details: `Voided while ${invoice.paidAt ? 'paid' : 'outstanding'}`,
  })
  await invoice.save()

  await recordAudit({
    actor: who.id,
    actorName: who.name,
    action: 'invoice.voided',
    targetType: 'invoice',
    targetId: invoice._id.toString(),
    targetLabel: invoice.number,
    summary: `Voided ${invoice.number}`,
  })
  res.json({ ok: true })
}

/* ========================================================================== */
/*                                 settings                                   */
/* ========================================================================== */

export async function getSettings(_req: Request, res: Response) {
  const settings = await getPlatformSettings()
  res.json({ settings: toPublicSettings(settings) })
}

export async function updateSettings(req: Request, res: Response) {
  const input = platformSettingsSchema.parse(req.body)
  const settings = await getPlatformSettings()

  settings.product = merge(settings.product, input.product)
  if (input.signupMode) settings.signupMode = input.signupMode
  if (input.defaultPlanId !== undefined) {
    settings.defaultPlan = input.defaultPlanId ? oid(input.defaultPlanId, 'plan') : null
  }
  if (input.defaultTrialDays !== undefined) settings.defaultTrialDays = input.defaultTrialDays
  if (input.currency) settings.currency = input.currency
  settings.billing = merge(settings.billing, input.billing)
  settings.landing = merge(settings.landing, input.landing)
  await settings.save()

  const who = await actor(req)
  await recordAudit({
    actor: who.id,
    actorName: who.name,
    action: 'settings.update',
    targetType: 'platform',
    summary: 'Updated platform settings',
  })
  res.json({ settings: toPublicSettings(settings) })
}

/* ========================================================================== */
/*                                   audit                                    */
/* ========================================================================== */

export async function listAudit(req: Request, res: Response) {
  const limit = Math.min(Number(req.query.limit) || 100, 400)
  const filter: Record<string, unknown> = {}
  if (typeof req.query.action === 'string' && req.query.action) {
    filter.action = { $regex: `^${req.query.action}` }
  }
  if (typeof req.query.orgId === 'string' && req.query.orgId) {
    filter.targetId = req.query.orgId
  }
  const logs = await AuditLog.find(filter).sort({ at: -1 }).limit(limit)
  res.json({ logs: logs.map(toPublicAudit) })
}

/* ========================================================================== */
/*                          entitlement preview                               */
/* ========================================================================== */

/**
 * What an org *would* get on a hypothetical plan and override set — so the
 * console can show the result of a change before it is saved.
 */

/**
 * What deleting this workspace would destroy — read before the fact, so the
 * console can show it rather than describing it in the abstract.
 */
export async function getOrgDeletionImpact(req: Request, res: Response) {
  const id = oid(req.params.id, 'organization')
  const org = await Organization.findById(id)
  if (!org) throw new HttpError(404, 'Organization not found.')
  res.json({ name: org.name, tally: await countOrgData(id) })
}

/**
 * Delete a workspace and everything in it.
 *
 * Suspending is almost always the right answer; this exists for the cases
 * where it is not — a duplicate created by mistake, or a customer exercising
 * their right to have their data removed. The typed name and the reason are
 * both required, and the tally of what went is written to the audit log before
 * the organization itself disappears.
 */
export async function deleteOrg(req: Request, res: Response) {
  const { reason, confirmName } = deleteOrgSchema.parse(req.body)
  const id = oid(req.params.id, 'organization')
  const org = await Organization.findById(id)
  if (!org) throw new HttpError(404, 'Organization not found.')

  if (confirmName.trim() !== org.name.trim()) {
    throw new HttpError(400, `The name does not match. Type "${org.name}" exactly to confirm.`)
  }

  const name = org.name
  const tally = await purgeOrg(id)
  const summary = tally.map((t) => `${t.count} ${t.label.toLowerCase()}`).join(', ')

  const who = await actor(req)
  await recordAudit({
    actor: who.id,
    actorName: who.name,
    action: 'org.delete',
    targetType: 'org',
    targetId: id.toString(),
    targetLabel: name,
    summary: `Deleted "${name}" and everything in it — ${reason}`,
    meta: { reason, removed: tally },
  })

  res.json({ ok: true, name, removed: tally, summary })
}

/** Remove a plan from the catalog. Blocked while anyone is still on it. */
export async function deletePlanWithReason(req: Request, res: Response) {
  const { reason } = reasonSchema.parse(req.body)
  const id = oid(req.params.id, 'plan')

  const inUse = await Subscription.countDocuments({ plan: id })
  if (inUse > 0) {
    throw new HttpError(
      409,
      `${inUse} customer${inUse === 1 ? ' is' : 's are'} on this plan. Move them first, or archive it instead.`
    )
  }

  const plan = await Plan.findByIdAndDelete(id)
  if (!plan) throw new HttpError(404, 'Plan not found.')

  const who = await actor(req)
  await recordAudit({
    actor: who.id,
    actorName: who.name,
    action: 'plan.delete',
    targetType: 'plan',
    targetId: id.toString(),
    targetLabel: plan.name,
    summary: `Deleted plan "${plan.name}" — ${reason}`,
    meta: { reason },
  })
  res.json({ ok: true })
}

/**
 * Reopen an accepted deal for editing.
 *
 * An accepted deal is the record of what was agreed, so it is locked by
 * default. Reopening is deliberate, reasoned and logged — and it does not
 * touch the subscription, which stays on the agreed terms until the deal is
 * accepted again.
 */
export async function reopenDeal(req: Request, res: Response) {
  const { reason } = reasonSchema.parse(req.body)
  const deal = await Deal.findById(oid(req.params.id, 'deal'))
  if (!deal) throw new HttpError(404, 'Deal not found.')
  if (deal.status !== 'accepted') throw new HttpError(409, 'This deal is not locked.')

  deal.status = 'sent'
  deal.acceptedAt = null
  deal.closedAt = null
  await deal.save()

  const who = await actor(req)
  await recordAudit({
    actor: who.id,
    actorName: who.name,
    action: 'deal.reopen',
    targetType: 'deal',
    targetId: deal._id.toString(),
    targetLabel: deal.code,
    summary: `Reopened accepted deal ${deal.code} — ${reason}`,
    meta: { reason },
  })
  res.json({ deal: publicDeal(deal) })
}

/** Delete a deal. Accepted ones need a reason; the rest are just tidying up. */
export async function deleteDealWithReason(req: Request, res: Response) {
  const deal = await Deal.findById(oid(req.params.id, 'deal'))
  if (!deal) throw new HttpError(404, 'Deal not found.')

  // An accepted deal provisioned a real account, so removing it needs saying.
  const reason =
    deal.status === 'accepted' ? reasonSchema.parse(req.body).reason : (req.body?.reason ?? '')

  const { code, title } = deal
  await deal.deleteOne()

  const who = await actor(req)
  await recordAudit({
    actor: who.id,
    actorName: who.name,
    action: 'deal.delete',
    targetType: 'deal',
    targetId: req.params.id,
    targetLabel: code,
    summary: `Deleted deal ${code} — ${title}${reason ? ` (${reason})` : ''}`,
    meta: { reason },
  })
  res.json({ ok: true })
}

/**
 * Delete an invoice outright.
 *
 * Only ever for one that was never settled — a paid invoice is a record of
 * money that moved, and voiding keeps it visible while taking it out of the
 * figures. Deleting one would make the books quietly stop adding up.
 */
export async function deleteInvoice(req: Request, res: Response) {
  const { reason } = reasonSchema.parse(req.body)
  const invoice = await Invoice.findById(oid(req.params.id, 'invoice'))
  if (!invoice) throw new HttpError(404, 'Invoice not found.')
  if (invoice.status === 'paid') {
    throw new HttpError(
      409,
      'A paid invoice cannot be deleted. Reverse the payment first, or void it to keep the record.'
    )
  }

  const number = invoice.number
  await invoice.deleteOne()

  const who = await actor(req)
  await recordAudit({
    actor: who.id,
    actorName: who.name,
    action: 'invoice.delete',
    targetType: 'invoice',
    targetId: req.params.id,
    targetLabel: number,
    summary: `Deleted invoice ${number} — ${reason}`,
    meta: { reason },
  })
  res.json({ ok: true })
}

export async function previewEntitlements(req: Request, res: Response) {
  const { planId, extraFeatures, blockedFeatures, limitOverrides } = req.body ?? {}
  const plan: PlanDoc | null = planId ? await Plan.findById(oid(String(planId), 'plan')) : null
  res.json({
    features: resolveFeatures(
      plan?.features ?? [],
      sanitizeFeatures(extraFeatures),
      sanitizeFeatures(blockedFeatures)
    ),
    limits: resolveLimits(plan, limitOverrides as Record<string, unknown>),
  })
}
