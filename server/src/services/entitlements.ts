import { Types } from 'mongoose'
import {
  ALWAYS_ON_FEATURES,
  LIMIT_KEYS,
  UNLIMITED,
  fallbackLimits,
  isUnlimited,
  type LimitKey,
  type LimitSet,
} from '../config/catalog.js'
import { Organization } from '../models/Organization.js'
import { Plan, planLimits, type PlanDoc } from '../models/Plan.js'
import { Subscription, effectivePrice, isLive } from '../models/Subscription.js'
import { Property } from '../models/Property.js'
import { Unit } from '../models/Unit.js'
import { Tenancy } from '../models/Tenancy.js'
import { Staff } from '../models/Staff.js'
import { User } from '../models/User.js'
import { HttpError } from '../utils/http.js'

/**
 * Resolving what an organization is allowed to do.
 *
 * Three layers stack, in this order:
 *   1. the plan's feature list and limits,
 *   2. the subscription's per-customer grants and blocks,
 *   3. the catalog's always-on features, which nothing can remove.
 *
 * Blocks beat grants: if a feature is in both lists it stays off. That way a
 * deliberate withholding is never undone by a stale sweetener.
 */

export interface Entitlements {
  orgId: string
  planId: string | null
  planName: string
  planSlug: string
  status: string
  /** False when the workspace is suspended or the subscription has lapsed. */
  active: boolean
  features: string[]
  limits: LimitSet
  usage: Partial<Record<LimitKey, number>>
  trialEndsAt: string | null
  currentPeriodEnd: string | null
  billingCycle: string
  price: number
  currency: string
  /** Set when access is degraded, so the UI can explain itself. */
  lockReason: string | null
  /**
   * The workspace's own identity, present only when WHITE_LABEL is held.
   * Withholding it unless entitled means the client cannot accidentally apply
   * branding somebody has not paid for.
   */
  branding: {
    displayName: string
    logoUrl: string
    primaryColor: string
    accentColor: string
    supportNote: string
  } | null
}

/** The feature set an org holds, given its plan and its overrides. */
export function resolveFeatures(
  planFeatures: string[] = [],
  extra: string[] = [],
  blocked: string[] = []
): string[] {
  const set = new Set<string>([...planFeatures, ...extra, ...ALWAYS_ON_FEATURES])
  for (const key of blocked) {
    if (!ALWAYS_ON_FEATURES.includes(key)) set.delete(key)
  }
  return [...set]
}

/**
 * The limits an org holds: plan values, with non-null overrides winning.
 *
 * Reads by known key rather than enumerating the override object, because what
 * arrives here is usually a Mongoose subdocument — indexing it returns the
 * field, but `Object.entries` returns the document's internals instead.
 */
export function resolveLimits(
  plan: PlanDoc | null,
  overrides?: Record<string, unknown> | null
): LimitSet {
  const base = plan ? planLimits(plan) : fallbackLimits()
  if (!overrides) return base

  const out = { ...base }
  for (const key of LIMIT_KEYS) {
    const value = (overrides as Record<string, unknown>)[key]
    if (value === null || value === undefined || value === '') continue
    const n = Number(value)
    if (Number.isFinite(n)) out[key] = n < 0 ? UNLIMITED : Math.floor(n)
  }
  return out
}

/** How much of each limit the org has already spent. */
export async function measureUsage(org: Types.ObjectId): Promise<Record<LimitKey, number>> {
  const [properties, units, tenants, staff, adminSeats] = await Promise.all([
    Property.countDocuments({ org }),
    Unit.countDocuments({ org }),
    Tenancy.countDocuments({ org, occupancy: { $ne: 'vacated' } }),
    Staff.countDocuments({ org }),
    User.countDocuments({ org, role: 'admin', status: 'active' }),
  ])
  return { properties, units, tenants, staff, adminSeats, storageMb: 0 }
}

/**
 * Everything the owner's app needs to know about its own account.
 * Returns a usable object even for an org with no subscription yet — an
 * unbilled workspace runs on the catalog fallbacks rather than breaking.
 */
export async function getEntitlements(
  orgId: string | Types.ObjectId,
  opts: { withUsage?: boolean } = {}
): Promise<Entitlements> {
  const org = new Types.ObjectId(orgId)
  const [orgDoc, sub] = await Promise.all([
    Organization.findById(org),
    Subscription.findOne({ org }),
  ])

  const plan = sub ? await Plan.findById(sub.plan) : null
  const features = resolveFeatures(
    plan?.features ?? [],
    sub?.extraFeatures ?? [],
    sub?.blockedFeatures ?? []
  )
  const limits = resolveLimits(plan, sub?.limitOverrides as Record<string, unknown> | undefined)

  // A missing organization means the workspace was deleted out from under a
  // still-valid token; treat it as firmly inactive rather than as a default.
  const orgMissing = !orgDoc
  const orgSuspended =
    orgMissing || orgDoc?.status === 'suspended' || orgDoc?.status === 'archived'
  const subLive = !sub || isLive(sub.status)
  const trialExpired =
    sub?.status === 'trialing' &&
    !!sub.trialEndsAt &&
    new Date(sub.trialEndsAt).getTime() < Date.now()

  const active = !orgSuspended && subLive && !trialExpired
  const lockReason = orgMissing
    ? 'This workspace no longer exists.'
    : orgSuspended
      ? 'This workspace has been suspended. Contact support to restore access.'
    : trialExpired
      ? 'Your trial has ended. Choose a plan to keep using TenantFlow.'
      : !subLive
        ? 'Your subscription is no longer active. Contact support to reactivate.'
        : null

  return {
    orgId: org.toString(),
    planId: plan ? plan._id.toString() : null,
    planName: plan?.name ?? 'Unassigned',
    planSlug: plan?.slug ?? '',
    status: sub?.status ?? 'none',
    active,
    features,
    limits,
    usage: opts.withUsage ? await measureUsage(org) : {},
    trialEndsAt: sub?.trialEndsAt ? new Date(sub.trialEndsAt).toISOString() : null,
    currentPeriodEnd: sub?.currentPeriodEnd
      ? new Date(sub.currentPeriodEnd).toISOString()
      : null,
    billingCycle: sub?.billingCycle ?? 'monthly',
    price: sub ? effectivePrice(sub) : 0,
    currency: sub?.currency ?? orgDoc?.settings?.currency ?? 'INR',
    lockReason,
    branding:
      features.includes('WHITE_LABEL') && orgDoc
        ? {
            displayName: orgDoc.branding?.displayName || orgDoc.name,
            logoUrl: orgDoc.branding?.logoUrl ?? '',
            primaryColor: orgDoc.branding?.primaryColor ?? '',
            accentColor: orgDoc.branding?.accentColor ?? '',
            supportNote: orgDoc.branding?.supportNote ?? '',
          }
        : null,
  }
}

/* ------------------------------ enforcement ------------------------------ */

/** Throws 402 unless the org holds `feature`. */
export async function assertFeature(orgId: string | Types.ObjectId, feature: string) {
  const ent = await getEntitlements(orgId)
  if (!ent.active) throw new HttpError(402, ent.lockReason ?? 'Your workspace is not active.')
  if (!ent.features.includes(feature)) {
    throw new HttpError(402, 'That feature is not included in your current plan.')
  }
  return ent
}

/**
 * Throws 402 when creating one more of `key` would breach the plan ceiling.
 * Call it before the write, not after — a limit enforced afterwards is a limit
 * that has already been exceeded.
 */
export async function assertWithinLimit(
  orgId: string | Types.ObjectId,
  key: LimitKey,
  adding = 1
) {
  const ent = await getEntitlements(orgId, { withUsage: true })
  const cap = ent.limits[key]
  if (isUnlimited(cap)) return ent
  const used = ent.usage[key] ?? 0
  if (used + adding > cap) {
    throw new HttpError(
      402,
      `Your ${ent.planName} plan allows ${cap} ${key}. Upgrade to add more.`
    )
  }
  return ent
}
