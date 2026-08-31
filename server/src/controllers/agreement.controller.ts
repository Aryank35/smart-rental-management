import type { Request, Response } from 'express'
import { Types } from 'mongoose'
import {
  Agreement,
  defaultClauses,
  effectiveAgreementStatus,
  isLocked,
  toPublicAgreement,
} from '../models/Agreement.js'
import { Organization } from '../models/Organization.js'
import { Tenancy } from '../models/Tenancy.js'
import { Unit } from '../models/Unit.js'
import { Property } from '../models/Property.js'
import { User } from '../models/User.js'
import { HttpError } from '../utils/http.js'
import {
  agreementSchema,
  declineAgreementSchema,
  reasonSchema,
  signAgreementSchema,
  updateAgreementSchema,
} from '../validation/agreement.js'

const oid = (value: string, what = 'agreement') => {
  if (!Types.ObjectId.isValid(value)) throw new HttpError(400, `Invalid ${what} id.`)
  return new Types.ObjectId(value)
}

function orgId(req: Request) {
  const org = req.auth?.org
  if (!org) throw new HttpError(401, 'No organization on this session.')
  return new Types.ObjectId(org)
}

async function actorName(req: Request) {
  const user = await User.findById(req.auth!.sub).select('name')
  return user?.name ?? ''
}

/** Where the request came from, for the signature record. */
function requestOrigin(req: Request) {
  const forwarded = req.headers['x-forwarded-for']
  const ip =
    (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '') ||
    req.socket?.remoteAddress ||
    ''
  return { ip, userAgent: String(req.headers['user-agent'] ?? '').slice(0, 300) }
}

async function nextReference() {
  const year = new Date().getFullYear()
  const count = await Agreement.countDocuments()
  return `AGR-${year}-${String(count + 1).padStart(4, '0')}`
}

const parseDate = (value?: string | null) => (value ? new Date(value) : null)

/* ========================================================================== */
/*                              owner (admin) side                            */
/* ========================================================================== */

export async function listAgreements(req: Request, res: Response) {
  const org = orgId(req)
  const agreements = await Agreement.find({ org }).sort({ createdAt: -1 })
  res.json({ agreements: agreements.map(toPublicAgreement) })
}

export async function getAgreement(req: Request, res: Response) {
  const org = orgId(req)
  const agreement = await Agreement.findOne({ _id: oid(req.params.id), org })
  if (!agreement) throw new HttpError(404, 'Agreement not found.')
  res.json({ agreement: toPublicAgreement(agreement) })
}

/**
 * Tenants who could be sent an agreement, with their tenancy pre-filled.
 *
 * The rent, deposit and dates already exist on the tenancy, so re-typing them
 * onto the agreement would only create a second version of the truth that can
 * disagree with the first.
 */
export async function agreementTargets(req: Request, res: Response) {
  const org = orgId(req)
  const tenancies = await Tenancy.find({ org, occupancy: { $ne: 'vacated' } })
  const [users, existing] = await Promise.all([
    User.find({ org, role: 'tenant' }).select('name email phone'),
    Agreement.find({ org }).select('tenant status'),
  ])

  const userBy = new Map(users.map((u) => [u._id.toString(), u]))
  // A tenant with a live agreement does not need another one offered.
  const covered = new Set(
    existing
      .filter((a) => ['sent', 'signed', 'active'].includes(a.status))
      .map((a) => a.tenant.toString())
  )

  res.json({
    targets: tenancies.map((t) => {
      const user = userBy.get(t.user.toString())
      return {
        tenancyId: t._id.toString(),
        tenantId: t.user.toString(),
        tenantName: user?.name ?? 'Unknown',
        tenantEmail: user?.email ?? '',
        tenantPhone: user?.phone ?? '',
        propertyName: t.propertyName,
        unitLabel: t.roomNumber,
        monthlyRent: t.monthlyRent,
        securityDeposit: t.securityDeposit,
        dueDayOfMonth: t.dueDayOfMonth ?? 5,
        startDate: t.movedInAt ? new Date(t.movedInAt).toISOString() : null,
        endDate: t.agreementEndsAt ? new Date(t.agreementEndsAt).toISOString() : null,
        hasLiveAgreement: covered.has(t.user.toString()),
      }
    }),
  })
}

export async function createAgreement(req: Request, res: Response) {
  const org = orgId(req)
  const input = agreementSchema.parse(req.body)

  const tenancy = await Tenancy.findOne({ _id: oid(input.tenancyId, 'tenancy'), org })
  if (!tenancy) throw new HttpError(404, 'That tenancy no longer exists.')

  const [tenant, organization, unit] = await Promise.all([
    User.findById(tenancy.user).select('name email phone'),
    Organization.findById(org),
    Unit.findById(tenancy.unit).select('label property'),
  ])
  if (!tenant) throw new HttpError(404, 'That tenant no longer exists.')

  const property = unit?.property ? await Property.findById(unit.property) : null
  const owner = organization?.owner ? await User.findById(organization.owner).select('name') : null

  const terms = {
    monthlyRent: input.monthlyRent ?? tenancy.monthlyRent,
    securityDeposit: input.securityDeposit ?? tenancy.securityDeposit,
    startDate: parseDate(input.startDate) ?? tenancy.movedInAt,
    endDate: parseDate(input.endDate) ?? tenancy.agreementEndsAt,
    dueDayOfMonth: input.dueDayOfMonth ?? tenancy.dueDayOfMonth ?? 5,
    noticePeriodDays: input.noticePeriodDays,
    lockInMonths: input.lockInMonths,
    escalationPercent: input.escalationPercent,
    maintenanceIncluded: input.maintenanceIncluded,
    electricityBorneBy: input.electricityBorneBy,
    permittedUse: input.permittedUse,
  }

  const address = property
    ? [property.addressLine, property.city, property.state, property.pincode]
        .filter(Boolean)
        .join(', ')
    : ''

  const agreement = await Agreement.create({
    org,
    tenant: tenant._id,
    tenancy: tenancy._id,
    property: unit?.property ?? null,
    unit: tenancy.unit ?? null,
    reference: await nextReference(),
    title: input.title || `Rental agreement — ${tenancy.propertyName} ${tenancy.roomNumber}`,
    tenantName: tenant.name,
    tenantEmail: tenant.email ?? '',
    tenantPhone: tenant.phone,
    landlordName: owner?.name ?? '',
    landlordBusiness: organization?.name ?? '',
    propertyName: tenancy.propertyName,
    unitLabel: tenancy.roomNumber,
    address,
    terms,
    clauses: input.clauses?.length ? input.clauses : defaultClauses(terms),
    notes: input.notes,
    status: 'draft',
    audit: [
      { action: 'created', at: new Date(), byName: await actorName(req), details: 'Drafted' },
    ],
  })

  res.status(201).json({ agreement: toPublicAgreement(agreement) })
}

export async function updateAgreement(req: Request, res: Response) {
  const org = orgId(req)
  const input = updateAgreementSchema.parse(req.body)
  const agreement = await Agreement.findOne({ _id: oid(req.params.id), org })
  if (!agreement) throw new HttpError(404, 'Agreement not found.')

  if (isLocked(agreement.status)) {
    throw new HttpError(
      409,
      'This agreement has been signed and cannot be changed. End it and issue a new one instead.'
    )
  }

  const changes: string[] = []
  if (input.title !== undefined && input.title !== agreement.title) {
    changes.push('title')
    agreement.title = input.title
  }
  if (input.notes !== undefined) agreement.notes = input.notes
  if (input.clauses) {
    agreement.set('clauses', input.clauses)
    changes.push('clauses')
  }

  const t = agreement.terms
  if (t) {
    if (input.monthlyRent !== undefined && input.monthlyRent !== t.monthlyRent) {
      changes.push(`rent ${t.monthlyRent} -> ${input.monthlyRent}`)
      t.monthlyRent = input.monthlyRent
    }
    if (input.securityDeposit !== undefined) t.securityDeposit = input.securityDeposit
    if (input.startDate) t.startDate = new Date(input.startDate)
    if (input.endDate) t.endDate = new Date(input.endDate)
    if (input.dueDayOfMonth !== undefined) t.dueDayOfMonth = input.dueDayOfMonth
    if (input.noticePeriodDays !== undefined) t.noticePeriodDays = input.noticePeriodDays
    if (input.lockInMonths !== undefined) t.lockInMonths = input.lockInMonths
    if (input.escalationPercent !== undefined) t.escalationPercent = input.escalationPercent
    if (input.maintenanceIncluded !== undefined) t.maintenanceIncluded = input.maintenanceIncluded
    if (input.electricityBorneBy !== undefined) t.electricityBorneBy = input.electricityBorneBy
    if (input.permittedUse !== undefined) t.permittedUse = input.permittedUse
  }

  // Editing after sending invalidates what the tenant was looking at, so it
  // goes back to draft and has to be sent again deliberately.
  const wasSent = agreement.status === 'sent'
  if (wasSent) {
    agreement.status = 'draft'
    agreement.sentAt = null
  }

  agreement.audit.push({
    action: 'edited',
    at: new Date(),
    byName: await actorName(req),
    reason: input.reason ?? '',
    details:
      (changes.join(', ') || 'Details updated') +
      (wasSent ? ' — returned to draft, resend to share the new version' : ''),
  })
  await agreement.save()

  res.json({ agreement: toPublicAgreement(agreement) })
}

/** Sign as the landlord and share it with the tenant. */
export async function sendAgreement(req: Request, res: Response) {
  const org = orgId(req)
  const { signature } = signAgreementSchema.parse(req.body)
  const agreement = await Agreement.findOne({ _id: oid(req.params.id), org })
  if (!agreement) throw new HttpError(404, 'Agreement not found.')
  if (isLocked(agreement.status)) throw new HttpError(409, 'This agreement is already signed.')

  const origin = requestOrigin(req)
  agreement.ownerSignature = { name: signature, signedAt: new Date(), ...origin }
  agreement.status = 'sent'
  agreement.sentAt = new Date()
  agreement.audit.push({
    action: 'sent',
    at: new Date(),
    byName: await actorName(req),
    details: `Signed by ${signature} and sent to ${agreement.tenantName}`,
  })
  await agreement.save()

  res.json({ agreement: toPublicAgreement(agreement) })
}

/** End a live agreement early. */
export async function terminateAgreement(req: Request, res: Response) {
  const org = orgId(req)
  const { reason } = reasonSchema.parse(req.body)
  const agreement = await Agreement.findOne({ _id: oid(req.params.id), org })
  if (!agreement) throw new HttpError(404, 'Agreement not found.')
  if (agreement.status === 'terminated') throw new HttpError(409, 'Already ended.')

  agreement.status = 'terminated'
  agreement.terminatedAt = new Date()
  agreement.terminationReason = reason
  agreement.audit.push({
    action: 'terminated',
    at: new Date(),
    byName: await actorName(req),
    reason,
    details: 'Ended by the landlord',
  })
  await agreement.save()

  res.json({ agreement: toPublicAgreement(agreement) })
}

export async function deleteAgreement(req: Request, res: Response) {
  const org = orgId(req)
  const agreement = await Agreement.findOne({ _id: oid(req.params.id), org })
  if (!agreement) throw new HttpError(404, 'Agreement not found.')

  // A signed agreement is a record of what both parties committed to; ending
  // it keeps that record, deleting it would erase the tenant's copy too.
  if (isLocked(agreement.status)) {
    throw new HttpError(
      409,
      'A signed agreement cannot be deleted — the tenant has a copy of it too. End it instead.'
    )
  }
  reasonSchema.parse(req.body)
  await agreement.deleteOne()
  res.json({ ok: true })
}

/* ========================================================================== */
/*                                 tenant side                                */
/* ========================================================================== */

/** Only what has actually been shared — a tenant never sees a draft. */
export async function listMyAgreements(req: Request, res: Response) {
  const agreements = await Agreement.find({
    tenant: req.auth!.sub,
    status: { $ne: 'draft' },
  }).sort({ createdAt: -1 })
  res.json({ agreements: agreements.map(toPublicAgreement) })
}

export async function getMyAgreement(req: Request, res: Response) {
  const agreement = await Agreement.findOne({
    _id: oid(req.params.id),
    tenant: req.auth!.sub,
    status: { $ne: 'draft' },
  })
  if (!agreement) throw new HttpError(404, 'Agreement not found.')
  res.json({ agreement: toPublicAgreement(agreement) })
}

/**
 * The tenant accepts.
 *
 * The typed name must match the name on the agreement, allowing for case and
 * spacing — a signature that does not match the party named in the document is
 * worth very little as evidence.
 */
export async function signMyAgreement(req: Request, res: Response) {
  const { signature } = signAgreementSchema.parse(req.body)
  const agreement = await Agreement.findOne({ _id: oid(req.params.id), tenant: req.auth!.sub })
  if (!agreement) throw new HttpError(404, 'Agreement not found.')
  if (agreement.status !== 'sent') {
    throw new HttpError(
      409,
      agreement.status === 'draft'
        ? 'This agreement has not been shared with you yet.'
        : 'This agreement has already been dealt with.'
    )
  }

  const normalise = (v: string) => v.trim().toLowerCase().replace(/\s+/g, ' ')
  if (normalise(signature) !== normalise(agreement.tenantName)) {
    throw new HttpError(
      400,
      `Please type your full name exactly as it appears on the agreement: ${agreement.tenantName}`
    )
  }

  const origin = requestOrigin(req)
  agreement.tenantSignature = { name: signature, signedAt: new Date(), ...origin }
  agreement.status = 'active'
  agreement.signedAt = new Date()
  agreement.audit.push({
    action: 'signed',
    at: new Date(),
    byName: agreement.tenantName,
    details: `Accepted by ${signature}`,
  })
  await agreement.save()

  res.json({ agreement: toPublicAgreement(agreement) })
}

/** The tenant declines, with a reason the landlord can act on. */
export async function declineMyAgreement(req: Request, res: Response) {
  const { reason } = declineAgreementSchema.parse(req.body)
  const agreement = await Agreement.findOne({ _id: oid(req.params.id), tenant: req.auth!.sub })
  if (!agreement) throw new HttpError(404, 'Agreement not found.')
  if (agreement.status !== 'sent') throw new HttpError(409, 'This agreement is not awaiting you.')

  agreement.status = 'declined'
  agreement.declineReason = reason
  agreement.audit.push({
    action: 'declined',
    at: new Date(),
    byName: agreement.tenantName,
    reason,
    details: 'Declined by the tenant',
  })
  await agreement.save()

  res.json({ agreement: toPublicAgreement(agreement) })
}

export { effectiveAgreementStatus }
