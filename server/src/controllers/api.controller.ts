import type { NextFunction, Request, Response } from 'express'
import { Types } from 'mongoose'
import { ApiKey, generateApiKey, hashApiKey, toPublicApiKey } from '../models/ApiKey.js'
import { Organization } from '../models/Organization.js'
import { Property } from '../models/Property.js'
import { Unit } from '../models/Unit.js'
import { Tenancy } from '../models/Tenancy.js'
import { Bill, effectiveStatus } from '../models/Bill.js'
import { User } from '../models/User.js'
import { getEntitlements } from '../services/entitlements.js'
import { HttpError } from '../utils/http.js'
import { apiKeySchema, reasonSchema } from '../validation/api.js'

function orgId(req: Request) {
  const org = req.auth?.org
  if (!org) throw new HttpError(401, 'No organization on this session.')
  return new Types.ObjectId(org)
}

/* ========================================================================== */
/*                            key management (UI)                             */
/* ========================================================================== */

export async function listApiKeys(req: Request, res: Response) {
  const keys = await ApiKey.find({ org: orgId(req) }).sort({ createdAt: -1 })
  res.json({ keys: keys.map(toPublicApiKey) })
}

/**
 * Mint a key. The secret is returned exactly once and never again — that is
 * the whole reason only its hash is stored.
 */
export async function createApiKey(req: Request, res: Response) {
  const org = orgId(req)
  const { name } = apiKeySchema.parse(req.body)

  const live = await ApiKey.countDocuments({ org, revokedAt: null })
  if (live >= 10) {
    throw new HttpError(409, 'You already have 10 active keys. Revoke one before making another.')
  }

  const { key, prefix, hash } = generateApiKey()
  const record = await ApiKey.create({
    org,
    name,
    prefix,
    hash,
    createdBy: req.auth!.sub,
  })

  res.status(201).json({
    apiKey: toPublicApiKey(record),
    /** Shown once. There is no endpoint that can return it again. */
    secret: key,
  })
}

export async function revokeApiKey(req: Request, res: Response) {
  const { reason } = reasonSchema.parse(req.body)
  const key = await ApiKey.findOne({ _id: req.params.id, org: orgId(req) })
  if (!key) throw new HttpError(404, 'Key not found.')
  if (key.revokedAt) throw new HttpError(409, 'That key is already revoked.')

  key.revokedAt = new Date()
  key.revokeReason = reason
  await key.save()

  res.json({ ok: true })
}

/* ========================================================================== */
/*                          authenticating with a key                         */
/* ========================================================================== */

/**
 * Accepts `X-API-Key: tf_live_…` (or the same value as a bearer token) and
 * resolves it to the workspace it belongs to.
 *
 * Deliberately not a replacement for the session guard — it grants only what
 * the read-only v1 routes expose, and it refuses the moment the plan stops
 * including API access or the workspace stops being active.
 */
export function requireApiKey(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers['x-api-key']
  const bearer = req.headers.authorization?.startsWith('Bearer tf_')
    ? req.headers.authorization.slice(7)
    : ''
  const presented = (typeof header === 'string' ? header : '') || bearer

  if (!presented) {
    return next(new HttpError(401, 'Send your key in an X-API-Key header.'))
  }

  ApiKey.findOne({ hash: hashApiKey(presented.trim()) })
    .select('+hash org revokedAt')
    .then(async (key) => {
      if (!key) throw new HttpError(401, 'That key is not recognised.')
      if (key.revokedAt) throw new HttpError(401, 'That key has been revoked.')

      const entitlements = await getEntitlements(key.org)
      if (!entitlements.active) throw new HttpError(402, entitlements.lockReason ?? 'Inactive.')
      if (!entitlements.features.includes('API_ACCESS')) {
        throw new HttpError(402, 'API access is not included in your current plan.')
      }

      // Useful for spotting a key that is no longer used — and for noticing one
      // that is being used when it should not be.
      ApiKey.updateOne({ _id: key._id }, { $set: { lastUsedAt: new Date() } }).catch(() => null)

      const owner = await User.findOne({ org: key.org, role: 'admin' }).select('_id')
      req.auth = {
        sub: owner?._id.toString() ?? '',
        role: 'admin',
        org: key.org.toString(),
      }
      next()
    })
    .catch(next)
}

/* ========================================================================== */
/*                              the v1 read API                               */
/* ========================================================================== */

/** What the key can reach, so an integrator never has to guess. */
export async function apiIndex(req: Request, res: Response) {
  const org = await Organization.findById(orgId(req)).select('name')
  res.json({
    workspace: org?.name ?? '',
    version: 1,
    readOnly: true,
    endpoints: [
      { path: '/api/v1/properties', returns: 'Every property, with unit counts' },
      { path: '/api/v1/units', returns: 'Every unit and its occupancy' },
      { path: '/api/v1/tenants', returns: 'Active tenancies and their rent' },
      { path: '/api/v1/bills', returns: 'Bills, filterable by ?status= and ?from=/&to=' },
      { path: '/api/v1/summary', returns: 'Portfolio totals and this month’s collection' },
    ],
  })
}

export async function apiProperties(req: Request, res: Response) {
  const org = orgId(req)
  const [properties, units] = await Promise.all([
    Property.find({ org }).sort({ name: 1 }),
    Unit.find({ org }).select('property status'),
  ])

  res.json({
    data: properties.map((p) => {
      const mine = units.filter((u) => u.property?.toString() === p._id.toString())
      return {
        id: p._id.toString(),
        name: p.name,
        type: p.type,
        address: {
          line: p.addressLine,
          city: p.city,
          state: p.state ?? '',
          pincode: p.pincode ?? '',
        },
        units: mine.length,
        occupied: mine.filter((u) => u.status === 'occupied').length,
      }
    }),
  })
}

export async function apiUnits(req: Request, res: Response) {
  const org = orgId(req)
  const [units, properties] = await Promise.all([
    Unit.find({ org }),
    Property.find({ org }).select('name'),
  ])
  const nameBy = new Map(properties.map((p) => [p._id.toString(), p.name]))

  res.json({
    data: units.map((u) => ({
      id: u._id.toString(),
      label: u.label,
      property: nameBy.get(u.property?.toString() ?? '') ?? '',
      floor: u.floor,
      bedrooms: u.bedrooms,
      rent: u.rentAmount,
      deposit: u.depositAmount,
      status: u.status,
    })),
  })
}

export async function apiTenants(req: Request, res: Response) {
  const org = orgId(req)
  const tenancies = await Tenancy.find({ org, occupancy: { $ne: 'vacated' } })
  const users = await User.find({ org, role: 'tenant' }).select('name email phone')
  const userBy = new Map(users.map((u) => [u._id.toString(), u]))

  res.json({
    data: tenancies.map((t) => {
      const user = userBy.get(t.user.toString())
      return {
        id: t._id.toString(),
        name: user?.name ?? '',
        email: user?.email ?? '',
        phone: user?.phone ?? '',
        property: t.propertyName,
        unit: t.roomNumber,
        rent: t.monthlyRent,
        deposit: t.securityDeposit,
        movedInAt: t.movedInAt ? new Date(t.movedInAt).toISOString().slice(0, 10) : null,
        agreementEndsAt: t.agreementEndsAt
          ? new Date(t.agreementEndsAt).toISOString().slice(0, 10)
          : null,
      }
    }),
  })
}

export async function apiBills(req: Request, res: Response) {
  const org = orgId(req)
  const filter: Record<string, unknown> = { org }

  const from = typeof req.query.from === 'string' ? new Date(req.query.from) : null
  const to = typeof req.query.to === 'string' ? new Date(req.query.to) : null
  if (from && !Number.isNaN(from.getTime())) {
    filter.dueDate = { ...(filter.dueDate as object), $gte: from }
  }
  if (to && !Number.isNaN(to.getTime())) {
    filter.dueDate = { ...(filter.dueDate as object), $lte: to }
  }

  const bills = await Bill.find(filter).sort({ dueDate: -1 }).limit(1000)
  const wanted = typeof req.query.status === 'string' ? req.query.status : ''

  const data = bills
    .map((b) => ({
      id: b._id.toString(),
      receiptNo: b.receiptNo,
      type: b.type,
      period: b.period,
      amount: b.amount,
      status: effectiveStatus(b),
      dueDate: b.dueDate ? new Date(b.dueDate).toISOString().slice(0, 10) : null,
      paidOn: b.paidOn ? new Date(b.paidOn).toISOString().slice(0, 10) : null,
      method: b.method ?? null,
    }))
    .filter((b) => !wanted || b.status === wanted)

  res.json({ data, count: data.length })
}

export async function apiSummary(req: Request, res: Response) {
  const org = orgId(req)
  const now = new Date()
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)

  const [properties, units, occupied, tenants, bills] = await Promise.all([
    Property.countDocuments({ org }),
    Unit.countDocuments({ org }),
    Unit.countDocuments({ org, status: 'occupied' }),
    Tenancy.countDocuments({ org, occupancy: { $ne: 'vacated' } }),
    Bill.find({ org }),
  ])

  const collectedThisMonth = bills
    .filter((b) => b.status === 'paid' && b.paidOn && new Date(b.paidOn) >= monthStart)
    .reduce((sum, b) => sum + b.amount, 0)
  const outstanding = bills
    .filter((b) => effectiveStatus(b) !== 'paid')
    .reduce((sum, b) => sum + b.amount, 0)

  res.json({
    properties,
    units,
    occupied,
    vacant: units - occupied,
    occupancyRate: units ? Math.round((occupied / units) * 100) : 0,
    tenants,
    collectedThisMonth,
    outstanding,
    asOf: now.toISOString(),
  })
}
