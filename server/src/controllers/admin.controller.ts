import type { Request, Response } from 'express'
import bcrypt from 'bcryptjs'
import { Types } from 'mongoose'
import { Organization, toPublicOrg } from '../models/Organization.js'
import { Property } from '../models/Property.js'
import { Unit } from '../models/Unit.js'
import { Tenancy } from '../models/Tenancy.js'
import { Bill, effectiveStatus } from '../models/Bill.js'
import { Complaint } from '../models/Complaint.js'
import { Notice } from '../models/Notice.js'
import { DocumentModel } from '../models/Document.js'
import { Meter } from '../models/Meter.js'
import { UtilityBill } from '../models/UtilityBill.js'
import { Staff } from '../models/Staff.js'
import { Collection, type CollectionDoc } from '../models/Collection.js'
import { User } from '../models/User.js'
import { assertWithinLimit } from '../services/entitlements.js'
import { syncBillTransactions } from '../services/finance-sync.js'
import { syncTaskFromComplaint } from '../services/task-sync.js'
import { HttpError } from '../utils/http.js'
import { compareNatural } from '../utils/sort.js'
import {
  createBillSchema,
  createCollectionSchema,
  createDocumentSchema,
  createNoticeSchema,
  createPropertySchema,
  createStaffSchema,
  createTenantSchema,
  createUnitSchema,
  markPaidSchema,
  markUnpaidSchema,
  offboardSchema,
  participantSchema,
  recordEntrySchema,
  updateBillSchema,
  updateCollectionSchema,
  updateComplaintSchema,
  updateDocumentSchema,
  updateNoticeSchema,
  updatePropertySchema,
  updateSettingsSchema,
  updateStaffSchema,
  updateTenantSchema,
  updateUnitSchema,
} from '../validation/admin.js'

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

/** The org the authenticated admin belongs to. */
function orgId(req: Request): Types.ObjectId {
  const org = req.auth?.org
  if (!org) throw new HttpError(401, 'No organization on this session. Please sign in again.')
  return new Types.ObjectId(org)
}

/** Name of the acting admin, for audit entries. */
async function actorName(req: Request) {
  const user = await User.findById(req.auth!.sub).select('name')
  return user?.name ?? ''
}

/** The most recent payment correction on a bill, for display. */
function lastAuditOf(bill: { audit?: { action: string; at?: Date | null; byName?: string; reason?: string; details?: string }[] }) {
  const entry = bill.audit?.[bill.audit.length - 1]
  if (!entry) return null
  return {
    action: entry.action,
    at: entry.at ? new Date(entry.at).toISOString() : null,
    byName: entry.byName ?? '',
    reason: entry.reason ?? '',
    details: entry.details ?? '',
  }
}

const rand = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min
const periodLabel = (d: Date) => `${MONTHS[d.getMonth()]} ${d.getFullYear()}`
const receiptNo = (prefix: string) => `${prefix}-${new Date().getFullYear()}-${rand(100000, 999999)}`

/* ============================== Dashboard ============================== */

export async function getDashboard(req: Request, res: Response) {
  const org = orgId(req)
  const [org_, properties, units, tenants, bills, openComplaints] = await Promise.all([
    Organization.findById(org),
    Property.countDocuments({ org }),
    Unit.find({ org }),
    User.countDocuments({ org, role: 'tenant', status: 'active' }),
    Bill.find({ org }),
    Complaint.countDocuments({ org, status: { $in: ['open', 'in-progress'] } }),
  ])

  const occupied = units.filter((u) => u.status === 'occupied').length
  const vacant = units.filter((u) => u.status === 'vacant').length
  const maintenance = units.filter((u) => u.status === 'maintenance').length
  const occupancyRate = units.length ? Math.round((occupied / units.length) * 100) : 0

  const now = new Date()
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)

  const paid = bills.filter((b) => effectiveStatus(b) === 'paid' && b.paidOn)
  const collectedThisMonth = paid
    .filter((b) => b.paidOn! >= startOfMonth)
    .reduce((s, b) => s + b.amount, 0)

  const unpaid = bills.filter((b) => effectiveStatus(b) !== 'paid')
  const totalOutstanding = unpaid.reduce((s, b) => s + b.amount, 0)
  const overdueAmount = bills
    .filter((b) => effectiveStatus(b) === 'overdue')
    .reduce((s, b) => s + b.amount, 0)

  // Collections for the last 6 months (oldest → newest) for the chart.
  const revenueByMonth = Array.from({ length: 6 }).map((_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1)
    const next = new Date(d.getFullYear(), d.getMonth() + 1, 1)
    const amount = paid
      .filter((b) => b.paidOn! >= d && b.paidOn! < next)
      .reduce((s, b) => s + b.amount, 0)
    return { month: MONTHS[d.getMonth()].slice(0, 3), amount }
  })

  const recentPayments = paid
    .sort((a, b) => b.paidOn!.getTime() - a.paidOn!.getTime())
    .slice(0, 6)

  // Resolve tenant names for the recent-payments feed.
  const payerIds = [...new Set(recentPayments.map((b) => b.user.toString()))]
  const payers = await User.find({ _id: { $in: payerIds } })
  const nameById = new Map(payers.map((u) => [u._id.toString(), u.name]))

  res.json({
    org: org_ ? toPublicOrg(org_) : null,
    stats: {
      properties,
      units: units.length,
      occupied,
      vacant,
      maintenance,
      occupancyRate,
      tenants,
      collectedThisMonth,
      totalOutstanding,
      overdueAmount,
      openComplaints,
    },
    revenueByMonth,
    recentPayments: recentPayments.map((b) => ({
      id: b._id.toString(),
      tenantName: nameById.get(b.user.toString()) ?? 'Tenant',
      type: b.type,
      period: b.period,
      amount: b.amount,
      method: b.method ?? 'Cash',
      paidOn: b.paidOn!.toISOString(),
    })),
  })
}

/* ============================== Properties ============================= */

export async function listProperties(req: Request, res: Response) {
  const org = orgId(req)
  const [properties, units] = await Promise.all([
    // Ordered by the numbering in the name — "Block 2" before "Block 10".
    Property.find({ org }).then((rows) => rows.sort((a, b) => compareNatural(a.name, b.name))),
    Unit.find({ org }),
  ])

  res.json(
    properties.map((p) => {
      const own = units.filter((u) => u.property.toString() === p._id.toString())
      const occupied = own.filter((u) => u.status === 'occupied').length
      return {
        id: p._id.toString(),
        name: p.name,
        type: p.type,
        addressLine: p.addressLine,
        city: p.city,
        state: p.state,
        pincode: p.pincode,
        notes: p.notes,
        unitCount: own.length,
        occupiedCount: occupied,
        vacantCount: own.length - occupied,
        createdAt: p.createdAt.toISOString(),
      }
    })
  )
}

export async function createProperty(req: Request, res: Response) {
  const org = orgId(req)
  // Plan ceilings are checked before the write, never after — a limit enforced
  // afterwards is a limit that has already been exceeded.
  await assertWithinLimit(org, 'properties')
  const input = createPropertySchema.parse(req.body)
  const property = await Property.create({ org, ...input })
  res.status(201).json({ id: property._id.toString(), name: property.name })
}

export async function getProperty(req: Request, res: Response) {
  const org = orgId(req)
  const property = await Property.findOne({ _id: req.params.id, org })
  if (!property) throw new HttpError(404, 'Property not found.')

  // Mongo sorts labels as text, so "10" lands before "2". Reorder by number.
  const units = (await Unit.find({ property: property._id, org })).sort((a, b) =>
    compareNatural(a.label, b.label)
  )
  const tenancies = await Tenancy.find({ property: property._id, org })
  const tenantByUnit = new Map(
    tenancies.filter((t) => t.unit).map((t) => [t.unit!.toString(), t])
  )
  const tenantUserIds = tenancies.map((t) => t.user)
  const users = await User.find({ _id: { $in: tenantUserIds } })
  const userById = new Map(users.map((u) => [u._id.toString(), u]))

  res.json({
    id: property._id.toString(),
    name: property.name,
    type: property.type,
    addressLine: property.addressLine,
    city: property.city,
    state: property.state,
    pincode: property.pincode,
    notes: property.notes,
    units: units.map((u) => {
      const tenancy = tenantByUnit.get(u._id.toString())
      const tenant = tenancy ? userById.get(tenancy.user.toString()) : null
      return {
        id: u._id.toString(),
        label: u.label,
        floor: u.floor,
        bedrooms: u.bedrooms,
        bathrooms: u.bathrooms,
        sizeSqft: u.sizeSqft,
        rentAmount: u.rentAmount,
        depositAmount: u.depositAmount,
        furnished: u.furnished,
        amenities: u.amenities ?? [],
        status: u.status,
        tenantName: tenant?.name ?? null,
        tenancyId: tenancy?._id.toString() ?? null,
      }
    }),
  })
}

export async function updateProperty(req: Request, res: Response) {
  const org = orgId(req)
  const input = updatePropertySchema.parse(req.body)
  const property = await Property.findOneAndUpdate({ _id: req.params.id, org }, input, { new: true })
  if (!property) throw new HttpError(404, 'Property not found.')
  res.json({ id: property._id.toString() })
}

export async function deleteProperty(req: Request, res: Response) {
  const org = orgId(req)
  const property = await Property.findOne({ _id: req.params.id, org })
  if (!property) throw new HttpError(404, 'Property not found.')

  const occupied = await Unit.countDocuments({ property: property._id, org, status: 'occupied' })
  if (occupied > 0) {
    throw new HttpError(409, 'Offboard the tenants in this property before deleting it.')
  }

  await Unit.deleteMany({ property: property._id, org })
  await property.deleteOne()
  res.status(204).end()
}

/* ================================ Units =============================== */

export async function createUnit(req: Request, res: Response) {
  const org = orgId(req)
  const property = await Property.findOne({ _id: req.params.id, org })
  if (!property) throw new HttpError(404, 'Property not found.')

  await assertWithinLimit(org, 'units')
  const input = createUnitSchema.parse(req.body)
  const unit = await Unit.create({
    org,
    property: property._id,
    ...input,
    status: input.status ?? 'vacant',
  })
  res.status(201).json({ id: unit._id.toString() })
}

export async function updateUnit(req: Request, res: Response) {
  const org = orgId(req)
  const input = updateUnitSchema.parse(req.body)
  const unit = await Unit.findOne({ _id: req.params.id, org })
  if (!unit) throw new HttpError(404, 'Unit not found.')

  // Don't let an occupied unit be flipped to vacant/maintenance directly.
  if (input.status && input.status !== 'occupied' && unit.status === 'occupied') {
    throw new HttpError(409, 'This unit is occupied. Offboard the tenant to change its status.')
  }
  Object.assign(unit, input)
  await unit.save()
  res.json({ id: unit._id.toString() })
}

export async function deleteUnit(req: Request, res: Response) {
  const org = orgId(req)
  const unit = await Unit.findOne({ _id: req.params.id, org })
  if (!unit) throw new HttpError(404, 'Unit not found.')
  if (unit.status === 'occupied') {
    throw new HttpError(409, 'Offboard the tenant before deleting this unit.')
  }
  await unit.deleteOne()
  res.status(204).end()
}

/* =============================== Tenants ============================== */

export async function listTenants(req: Request, res: Response) {
  const org = orgId(req)
  const tenancies = await Tenancy.find({ org }).sort({ createdAt: -1 })
  const userIds = tenancies.map((t) => t.user)
  const [users, bills] = await Promise.all([
    User.find({ _id: { $in: userIds } }),
    Bill.find({ org }),
  ])
  const userById = new Map(users.map((u) => [u._id.toString(), u]))

  const duesByUser = new Map<string, number>()
  for (const b of bills) {
    if (effectiveStatus(b) !== 'paid') {
      const key = b.user.toString()
      duesByUser.set(key, (duesByUser.get(key) ?? 0) + b.amount)
    }
  }

  res.json(
    tenancies.map((t) => {
      const user = userById.get(t.user.toString())
      return {
        id: t._id.toString(),
        userId: t.user.toString(),
        name: user?.name ?? 'Unknown',
        referenceName: t.referenceName ?? '',
        email: user?.email ?? '',
        phone: user?.phone ?? '',
        status: user?.status ?? 'active',
        propertyName: t.propertyName,
        roomNumber: t.roomNumber,
        floor: t.floor,
        monthlyRent: t.monthlyRent,
        occupancy: t.occupancy,
        movedInAt: t.movedInAt.toISOString(),
        agreementEndsAt: t.agreementEndsAt.toISOString(),
        outstanding: duesByUser.get(t.user.toString()) ?? 0,
      }
    })
  )
}

export async function createTenant(req: Request, res: Response) {
  const org = orgId(req)
  await assertWithinLimit(org, 'tenants')
  const input = createTenantSchema.parse(req.body)

  const unit = await Unit.findOne({ _id: input.unitId, org }).populate<{ property: { name: string } }>(
    'property'
  )
  if (!unit) throw new HttpError(404, 'Unit not found.')
  if (unit.status === 'occupied') throw new HttpError(409, 'That unit is already occupied.')

  const dupe = await User.findOne({
    $or: input.email ? [{ email: input.email }, { phone: input.phone }] : [{ phone: input.phone }],
  })
  if (dupe) throw new HttpError(409, 'A user with this email or phone already exists.')

  const property = await Property.findById(unit.property).select('name')
  const passwordHash = await bcrypt.hash(input.password, 10)
  const monthlyRent = input.monthlyRent ?? unit.rentAmount
  const securityDeposit = input.securityDeposit ?? unit.depositAmount
  const orgDoc = await Organization.findById(org)
  const dueDay = orgDoc?.settings?.dueDayOfMonth ?? 5

  const movedInAt = input.moveInDate ?? new Date()
  const agreementEndsAt = new Date(movedInAt)
  agreementEndsAt.setMonth(agreementEndsAt.getMonth() + input.agreementMonths)

  const user = await User.create({
    name: input.name,
    email: input.email,
    phone: input.phone,
    passwordHash,
    role: 'tenant',
    org,
    occupation: input.occupation,
    profileComplete: true,
    status: 'active',
  })

  const tenancy = await Tenancy.create({
    user: user._id,
    org,
    property: unit.property,
    unit: unit._id,
    referenceName: input.referenceName ?? '',
    propertyName: property?.name ?? 'Property',
    roomNumber: unit.label,
    floor: unit.floor,
    occupancy: 'active',
    movedInAt,
    agreementEndsAt,
    monthlyRent,
    securityDeposit,
    dueDayOfMonth: dueDay,
    penaltyPerDay: orgDoc?.settings?.penaltyPerDay ?? 100,
    graceDays: orgDoc?.settings?.graceDays ?? 3,
    furnished: unit.furnished,
    amenities: unit.amenities ?? [],
  })

  unit.status = 'occupied'
  unit.currentTenancy = tenancy._id
  await unit.save()

  // A sub-meter's initial reading is the baseline for the first bill — it is
  // never charged as consumption.
  if (input.subMeterLabel?.trim()) {
    const existing = await Meter.findOne({
      org,
      unit: unit._id,
      kind: 'electricity',
      scope: 'sub',
      status: 'active',
    })
    if (existing) {
      existing.label = input.subMeterLabel.trim()
      if (input.initialReading !== undefined && existing.lastReading == null) {
        existing.initialReading = input.initialReading
      }
      await existing.save()
    } else {
      await Meter.create({
        org,
        property: unit.property,
        kind: 'electricity',
        scope: 'sub',
        label: input.subMeterLabel.trim(),
        unit: unit._id,
        initialReading: input.initialReading ?? 0,
        initialReadingDate: movedInAt,
      })
    }
  }

  // Aadhaar is optional: a tenant without one is still a valid tenant.
  if (input.aadhaar) {
    await DocumentModel.create({
      org,
      title: `Aadhaar — ${input.name}`,
      category: 'id-proof',
      fileName: input.aadhaar.fileName,
      mimeType: input.aadhaar.mimeType,
      dataUrl: input.aadhaar.dataUrl,
      sizeBytes: input.aadhaar.sizeBytes,
      audience: 'tenant',
      tenant: user._id,
      uploadedBy: req.auth!.sub,
    })
  }

  if (input.generateFirstRent) {
    const now = new Date()
    await Bill.create({
      user: user._id,
      org,
      type: 'rent',
      period: periodLabel(now),
      amount: monthlyRent,
      dueDate: new Date(now.getFullYear(), now.getMonth(), dueDay),
      status: 'pending',
      receiptNo: receiptNo('RCPT'),
    })
  }

  res.status(201).json({ id: tenancy._id.toString(), userId: user._id.toString() })
}

export async function getTenant(req: Request, res: Response) {
  const org = orgId(req)
  const tenancy = await Tenancy.findOne({ _id: req.params.id, org })
  if (!tenancy) throw new HttpError(404, 'Tenant not found.')

  const [user, bills, complaints, meter, idDocs, utilityBills] = await Promise.all([
    User.findById(tenancy.user),
    Bill.find({ user: tenancy.user, org }).sort({ dueDate: -1 }),
    Complaint.find({ user: tenancy.user, org }).sort({ raisedAt: -1 }),
    tenancy.unit
      ? Meter.findOne({ org, unit: tenancy.unit, kind: 'electricity', scope: 'sub', status: 'active' })
      : null,
    DocumentModel.find({ org, audience: 'tenant', tenant: tenancy.user, category: 'id-proof' })
      .select('title fileName createdAt')
      .sort({ createdAt: -1 }),
    UtilityBill.find({ tenancy: tenancy._id }).sort({ period: -1 }).limit(12),
  ])

  res.json({
    id: tenancy._id.toString(),
    userId: tenancy.user.toString(),
    name: user?.name ?? '',
    referenceName: tenancy.referenceName ?? '',
    email: user?.email ?? '',
    phone: user?.phone ?? '',
    status: user?.status ?? 'active',
    occupation: user?.occupation ?? null,
    emergencyContact: user?.emergencyContact ?? null,
    unitId: tenancy.unit ? tenancy.unit.toString() : null,
    propertyName: tenancy.propertyName,
    roomNumber: tenancy.roomNumber,
    floor: tenancy.floor,
    occupancy: tenancy.occupancy,
    monthlyRent: tenancy.monthlyRent,
    securityDeposit: tenancy.securityDeposit,
    movedInAt: tenancy.movedInAt.toISOString(),
    agreementEndsAt: tenancy.agreementEndsAt.toISOString(),
    offboardReason: tenancy.offboardReason ?? null,
    offboardedAt: tenancy.offboardedAt ? tenancy.offboardedAt.toISOString() : null,
    furnished: tenancy.furnished ?? 'unfurnished',
    amenities: tenancy.amenities ?? [],
    deposit: {
      amount: tenancy.securityDeposit,
      settled: tenancy.depositSettled ?? false,
      deducted: tenancy.depositDeducted ?? 0,
      deductionNote: tenancy.depositDeductionNote ?? '',
      refunded: tenancy.depositRefunded ?? null,
    },
    /** Electricity sub-meter fitted to their unit, with the carried-forward baseline. */
    meter: meter
      ? {
          id: meter._id.toString(),
          label: meter.label,
          initialReading: meter.initialReading ?? 0,
          lastReading: meter.lastReading ?? null,
          nextPreviousReading: meter.lastReading ?? meter.initialReading ?? 0,
        }
      : null,
    /** Aadhaar / ID proof status — informational only, never a blocker. */
    identityDocuments: idDocs.map((d) => ({
      id: d._id.toString(),
      title: d.title,
      fileName: d.fileName,
      uploadedAt: d.createdAt.toISOString(),
    })),
    utilityBills: utilityBills.map((u) => ({
      id: u._id.toString(),
      period: u.period,
      periodLabel: u.periodLabel,
      total: u.total,
      billNo: u.billNo,
    })),
    bills: bills.map((b) => ({
      id: b._id.toString(),
      type: b.type,
      period: b.period,
      amount: b.amount,
      dueDate: b.dueDate.toISOString(),
      paidOn: b.paidOn ? b.paidOn.toISOString() : null,
      method: b.method ?? null,
      status: effectiveStatus(b),
      receiptNo: b.receiptNo,
    })),
    complaints: complaints.map((c) => ({
      id: c._id.toString(),
      title: c.title,
      category: c.category,
      priority: c.priority,
      status: c.status,
      referenceNo: c.referenceNo,
      raisedAt: c.raisedAt.toISOString(),
    })),
  })
}

/**
 * Edit anything about an onboarded tenant. Every check runs before the first
 * write, so a rejected edit never leaves the tenancy half-updated.
 */
export async function updateTenant(req: Request, res: Response) {
  const org = orgId(req)
  const input = updateTenantSchema.parse(req.body)
  const tenancy = await Tenancy.findOne({ _id: req.params.id, org })
  if (!tenancy) throw new HttpError(404, 'Tenant not found.')
  const user = await User.findById(tenancy.user)
  if (!user) throw new HttpError(404, 'Tenant login not found.')

  /* ---- validate ---- */

  const movedInAt = input.movedInAt ?? tenancy.movedInAt
  const agreementEndsAt = input.agreementEndsAt ?? tenancy.agreementEndsAt
  if (agreementEndsAt.getTime() <= movedInAt.getTime()) {
    throw new HttpError(400, 'The agreement must end after the move-in date.')
  }

  const movingUnit = !!input.unitId && input.unitId !== tenancy.unit?.toString()
  let nextUnit = null
  let nextProperty = null
  if (movingUnit) {
    if (tenancy.occupancy === 'vacated') {
      throw new HttpError(409, 'Restore this tenant before assigning them a unit.')
    }
    nextUnit = await Unit.findOne({ _id: input.unitId, org })
    if (!nextUnit) throw new HttpError(404, 'Unit not found.')
    if (
      nextUnit.status === 'occupied' &&
      nextUnit.currentTenancy?.toString() !== tenancy._id.toString()
    ) {
      throw new HttpError(409, 'That unit is already occupied.')
    }
    nextProperty = await Property.findOne({ _id: nextUnit.property, org }).select('name')
  }

  if (input.phone && input.phone !== user.phone) {
    const taken = await User.findOne({ phone: input.phone, _id: { $ne: user._id } })
    if (taken) throw new HttpError(409, 'Another user already uses that phone number.')
  }
  if (input.email) {
    const taken = await User.findOne({ email: input.email, _id: { $ne: user._id } })
    if (taken) throw new HttpError(409, 'Another user already uses that email.')
  }

  /* ---- apply ---- */

  // Transfer: free the old unit, take the new one, and refresh the fields the
  // tenancy denormalizes from it.
  if (nextUnit) {
    if (tenancy.unit) {
      await Unit.updateOne(
        { _id: tenancy.unit, org },
        { $set: { status: 'vacant', currentTenancy: null } }
      )
    }
    nextUnit.status = 'occupied'
    nextUnit.currentTenancy = tenancy._id
    await nextUnit.save()

    tenancy.unit = nextUnit._id
    tenancy.property = nextUnit.property
    tenancy.propertyName = nextProperty?.name ?? tenancy.propertyName
    tenancy.roomNumber = nextUnit.label
    tenancy.floor = nextUnit.floor
    tenancy.furnished = nextUnit.furnished
    tenancy.amenities = nextUnit.amenities ?? []
  }

  if (input.monthlyRent !== undefined) tenancy.monthlyRent = input.monthlyRent
  if (input.securityDeposit !== undefined) tenancy.securityDeposit = input.securityDeposit
  if (input.referenceName !== undefined) tenancy.referenceName = input.referenceName
  tenancy.movedInAt = movedInAt
  tenancy.agreementEndsAt = agreementEndsAt
  await tenancy.save()

  if (input.name) user.name = input.name
  if (input.phone) user.phone = input.phone
  if (input.email !== undefined) {
    // '' removes the email — the tenant then signs in with their phone.
    if (input.email) user.email = input.email
    else user.set('email', undefined)
  }
  if (input.occupation !== undefined) user.occupation = input.occupation
  if (input.status) user.status = input.status
  if (input.password) user.passwordHash = await bcrypt.hash(input.password, 10)
  await user.save()

  res.json({ id: tenancy._id.toString() })
}

/** Vacate a tenant: free the unit, settle the deposit, disable the login. */
export async function offboardTenant(req: Request, res: Response) {
  const org = orgId(req)
  const { reason, depositDeduction, depositDeductionNote } = offboardSchema.parse(req.body)
  const tenancy = await Tenancy.findOne({ _id: req.params.id, org })
  if (!tenancy) throw new HttpError(404, 'Tenant not found.')
  if (tenancy.occupancy === 'vacated') throw new HttpError(409, 'Tenant is already offboarded.')

  const deduction = Math.min(depositDeduction, tenancy.securityDeposit)
  if (depositDeduction > 0 && !depositDeductionNote.trim()) {
    throw new HttpError(400, 'Add a note explaining the deposit deduction.')
  }

  if (tenancy.unit) {
    await Unit.updateOne(
      { _id: tenancy.unit, org },
      { $set: { status: 'vacant', currentTenancy: null } }
    )
  }
  tenancy.occupancy = 'vacated'
  tenancy.offboardReason = reason
  tenancy.offboardedAt = new Date()
  tenancy.depositSettled = true
  tenancy.depositDeducted = deduction
  tenancy.depositDeductionNote = depositDeductionNote
  tenancy.depositRefunded = tenancy.securityDeposit - deduction
  await tenancy.save()
  await User.updateOne({ _id: tenancy.user }, { $set: { status: 'inactive' } })
  res.json({
    id: tenancy._id.toString(),
    depositDeducted: deduction,
    depositRefunded: tenancy.depositRefunded,
  })
}

/** Restore a mistakenly-offboarded tenant, re-occupying their unit if still free. */
export async function restoreTenant(req: Request, res: Response) {
  const org = orgId(req)
  const tenancy = await Tenancy.findOne({ _id: req.params.id, org })
  if (!tenancy) throw new HttpError(404, 'Tenant not found.')
  if (tenancy.occupancy !== 'vacated') throw new HttpError(409, 'This tenant is already active.')

  if (tenancy.unit) {
    const unit = await Unit.findOne({ _id: tenancy.unit, org })
    if (!unit) throw new HttpError(409, 'Their original unit no longer exists.')
    if (unit.status === 'occupied' && unit.currentTenancy?.toString() !== tenancy._id.toString()) {
      throw new HttpError(409, 'Their original unit is now occupied by someone else.')
    }
    unit.status = 'occupied'
    unit.currentTenancy = tenancy._id
    await unit.save()
  }
  tenancy.occupancy = 'active'
  tenancy.offboardReason = null
  tenancy.offboardedAt = null
  tenancy.depositSettled = false
  tenancy.depositDeducted = 0
  tenancy.depositDeductionNote = ''
  tenancy.depositRefunded = null
  await tenancy.save()
  await User.updateOne({ _id: tenancy.user }, { $set: { status: 'active' } })
  res.json({ id: tenancy._id.toString() })
}

/* =============================== Billing ============================== */

export async function listBills(req: Request, res: Response) {
  const org = orgId(req)
  const bills = await Bill.find({ org }).sort({ dueDate: -1 }).limit(500)
  const userIds = [...new Set(bills.map((b) => b.user.toString()))]
  const users = await User.find({ _id: { $in: userIds } })
  const nameById = new Map(users.map((u) => [u._id.toString(), u.name]))

  res.json(
    bills.map((b) => ({
      id: b._id.toString(),
      tenantId: b.user.toString(),
      tenantName: nameById.get(b.user.toString()) ?? 'Tenant',
      type: b.type,
      period: b.period,
      amount: b.amount,
      dueDate: b.dueDate.toISOString(),
      paidOn: b.paidOn ? b.paidOn.toISOString() : null,
      method: b.method ?? null,
      status: effectiveStatus(b),
      receiptNo: b.receiptNo,
      source: b.source ?? 'manual',
      lastAudit: lastAuditOf(b),
    }))
  )
}

export async function createBill(req: Request, res: Response) {
  const org = orgId(req)
  const input = createBillSchema.parse(req.body)

  const tenancy = await Tenancy.findOne({ user: input.tenantId, org })
  if (!tenancy) throw new HttpError(404, 'Tenant not found in your organization.')

  const bill = await Bill.create({
    user: input.tenantId,
    org,
    type: input.type,
    period: input.period,
    amount: input.amount,
    dueDate: input.dueDate,
    status: 'pending',
    receiptNo: receiptNo(input.type === 'rent' ? 'RCPT' : input.type.slice(0, 4).toUpperCase()),
  })
  res.status(201).json({ id: bill._id.toString() })
}

/** Generate the current-month rent bill for every active tenancy that lacks one. */
export async function generateRent(req: Request, res: Response) {
  const org = orgId(req)
  const now = new Date()
  const period = periodLabel(now)
  const tenancies = await Tenancy.find({ org, occupancy: 'active' })

  const existing = await Bill.find({ org, type: 'rent', period })
  const haveRent = new Set(existing.map((b) => b.user.toString()))

  const toCreate = tenancies
    .filter((t) => !haveRent.has(t.user.toString()))
    .map((t) => ({
      user: t.user,
      org,
      type: 'rent' as const,
      period,
      amount: t.monthlyRent,
      dueDate: new Date(now.getFullYear(), now.getMonth(), t.dueDayOfMonth ?? 5),
      status: 'pending' as const,
      receiptNo: receiptNo('RCPT'),
    }))

  if (toCreate.length) await Bill.insertMany(toCreate)
  res.json({ generated: toCreate.length, period })
}

export async function markBillPaid(req: Request, res: Response) {
  const org = orgId(req)
  const input = markPaidSchema.parse(req.body)
  const bill = await Bill.findOne({ _id: req.params.id, org })
  if (!bill) throw new HttpError(404, 'Bill not found.')

  const wasPaid = !!bill.paidOn
  bill.status = 'paid'
  bill.paidOn = input.paidOn ?? new Date()
  bill.method = input.method
  bill.audit.push({
    action: 'marked-paid',
    at: new Date(),
    by: new Types.ObjectId(req.auth!.sub),
    byName: await actorName(req),
    reason: '',
    details: `${wasPaid ? 'Payment corrected' : 'Recorded'} — ${input.method} on ${
      bill.paidOn.toISOString().slice(0, 10)
    }`,
  })
  await bill.save()

  // The payment is house income; Finance picks it up from the bill itself, so
  // the owner never types the same money twice.
  await syncBillTransactions(org, [bill._id])

  res.json({ id: bill._id.toString() })
}

/**
 * Reverse a payment recorded by mistake. The bill goes back to pending and the
 * reason is kept on the bill's audit trail — a reversal without an explanation
 * is exactly what makes a ledger untrustworthy.
 */
export async function markBillUnpaid(req: Request, res: Response) {
  const org = orgId(req)
  const { reason } = markUnpaidSchema.parse(req.body)
  const bill = await Bill.findOne({ _id: req.params.id, org })
  if (!bill) throw new HttpError(404, 'Bill not found.')
  if (!bill.paidOn && bill.status !== 'paid') {
    throw new HttpError(409, 'This bill is not marked paid.')
  }

  const was = `${bill.method ?? 'payment'}${
    bill.paidOn ? ` on ${bill.paidOn.toISOString().slice(0, 10)}` : ''
  }`
  bill.paidOn = null
  bill.method = null
  // effectiveStatus() re-derives 'overdue' from the due date on read.
  bill.status = 'pending'
  bill.audit.push({
    action: 'marked-unpaid',
    at: new Date(),
    by: new Types.ObjectId(req.auth!.sub),
    byName: await actorName(req),
    reason,
    details: `Reversed ${was}`,
  })
  await bill.save()

  // The income has to be reversed with the payment — the sync voids it.
  await syncBillTransactions(org, [bill._id])

  res.json({ id: bill._id.toString(), status: effectiveStatus(bill) })
}

/** Correct a mistaken bill. Paid bills are locked — delete and re-issue instead. */
export async function updateBill(req: Request, res: Response) {
  const org = orgId(req)
  const input = updateBillSchema.parse(req.body)
  const bill = await Bill.findOne({ _id: req.params.id, org })
  if (!bill) throw new HttpError(404, 'Bill not found.')
  if (bill.paidOn || bill.status === 'paid') {
    throw new HttpError(409, 'A paid bill cannot be edited.')
  }
  if (bill.source === 'utility') {
    throw new HttpError(
      409,
      'This charge came from a finalized utility bill. Reopen that billing run to change it.'
    )
  }

  if (input.tenantId && input.tenantId !== bill.user.toString()) {
    const tenancy = await Tenancy.findOne({ user: input.tenantId, org })
    if (!tenancy) throw new HttpError(404, 'Tenant not found in your organization.')
    bill.user = tenancy.user
  }
  if (input.type) bill.type = input.type
  if (input.period) bill.period = input.period
  if (input.amount !== undefined) bill.amount = input.amount
  if (input.dueDate) bill.dueDate = input.dueDate
  await bill.save()
  res.json({ id: bill._id.toString() })
}

export async function deleteBill(req: Request, res: Response) {
  const org = orgId(req)
  const bill = await Bill.findOne({ _id: req.params.id, org })
  if (!bill) throw new HttpError(404, 'Bill not found.')
  if (bill.source === 'utility') {
    throw new HttpError(
      409,
      'This charge came from a finalized utility bill. Reopen that billing run to withdraw it.'
    )
  }
  await bill.deleteOne()
  res.status(204).end()
}

/* =============================== Payments ============================= */

export async function listPayments(req: Request, res: Response) {
  const org = orgId(req)
  const bills = await Bill.find({ org, paidOn: { $ne: null } })
    .sort({ paidOn: -1 })
    .limit(500)
  const userIds = [...new Set(bills.map((b) => b.user.toString()))]
  const users = await User.find({ _id: { $in: userIds } })
  const nameById = new Map(users.map((u) => [u._id.toString(), u.name]))

  res.json(
    bills.map((b) => ({
      id: b._id.toString(),
      tenantName: nameById.get(b.user.toString()) ?? 'Tenant',
      type: b.type,
      period: b.period,
      amount: b.amount,
      method: b.method ?? 'Cash',
      paidOn: b.paidOn!.toISOString(),
      receiptNo: b.receiptNo,
      lastAudit: lastAuditOf(b),
    }))
  )
}

/* ============================== Complaints ============================ */

export async function listComplaints(req: Request, res: Response) {
  const org = orgId(req)
  const complaints = await Complaint.find({ org }).sort({ raisedAt: -1 })
  const userIds = [...new Set(complaints.map((c) => c.user.toString()))]
  const users = await User.find({ _id: { $in: userIds } })
  const nameById = new Map(users.map((u) => [u._id.toString(), u.name]))

  res.json(
    complaints.map((c) => ({
      id: c._id.toString(),
      tenantName: nameById.get(c.user.toString()) ?? 'Tenant',
      title: c.title,
      category: c.category,
      priority: c.priority,
      status: c.status,
      description: c.description,
      location: c.location,
      referenceNo: c.referenceNo,
      raisedAt: c.raisedAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
      resolvedAt: c.resolvedAt ? c.resolvedAt.toISOString() : null,
      assignedTo: c.assignedTo ?? null,
      resolutionNote: c.resolutionNote ?? null,
    }))
  )
}

export async function updateComplaint(req: Request, res: Response) {
  const org = orgId(req)
  const input = updateComplaintSchema.parse(req.body)
  const complaint = await Complaint.findOne({ _id: req.params.id, org })
  if (!complaint) throw new HttpError(404, 'Complaint not found.')

  if (input.status) {
    complaint.status = input.status
    complaint.resolvedAt =
      input.status === 'resolved' || input.status === 'closed' ? new Date() : null
  }
  if (input.assignedTo !== undefined) complaint.assignedTo = input.assignedTo
  if (input.resolutionNote !== undefined) complaint.resolutionNote = input.resolutionNote
  complaint.updatedAt = new Date()
  await complaint.save()

  // The to-do this complaint raised follows it, so a problem marked resolved
  // here does not sit on the owner's list as an outstanding job.
  await syncTaskFromComplaint(org, complaint._id)

  res.json({ id: complaint._id.toString() })
}

/* =============================== Notices ============================= */

export async function listNotices(req: Request, res: Response) {
  const org = orgId(req)
  const notices = await Notice.find({ org }).sort({ date: -1 })
  res.json(
    notices.map((n) => ({
      id: n._id.toString(),
      title: n.title,
      category: n.category,
      date: n.date.toISOString(),
      excerpt: n.excerpt,
      body: n.body ?? '',
      readCount: n.readBy?.length ?? 0,
    }))
  )
}

export async function createNotice(req: Request, res: Response) {
  const org = orgId(req)
  const input = createNoticeSchema.parse(req.body)
  const notice = await Notice.create({
    org,
    title: input.title,
    category: input.category,
    excerpt: input.excerpt,
    body: input.body,
    date: input.date ?? new Date(),
    createdBy: req.auth!.sub,
    readBy: [],
  })
  res.status(201).json({ id: notice._id.toString() })
}

export async function updateNotice(req: Request, res: Response) {
  const org = orgId(req)
  const input = updateNoticeSchema.parse(req.body)
  const notice = await Notice.findOneAndUpdate({ _id: req.params.id, org }, input, { new: true })
  if (!notice) throw new HttpError(404, 'Notice not found.')
  res.json({ id: notice._id.toString() })
}

export async function deleteNotice(req: Request, res: Response) {
  const org = orgId(req)
  const notice = await Notice.findOneAndDelete({ _id: req.params.id, org })
  if (!notice) throw new HttpError(404, 'Notice not found.')
  res.status(204).end()
}

/* ============================== Documents ============================ */

export async function listDocuments(req: Request, res: Response) {
  const org = orgId(req)
  const docs = await DocumentModel.find({ org }).sort({ createdAt: -1 })
  const tenantIds = [...new Set(docs.filter((d) => d.tenant).map((d) => d.tenant!.toString()))]
  const users = await User.find({ _id: { $in: tenantIds } })
  const nameById = new Map(users.map((u) => [u._id.toString(), u.name]))

  res.json(
    docs.map((d) => ({
      id: d._id.toString(),
      title: d.title,
      category: d.category,
      fileName: d.fileName,
      mimeType: d.mimeType,
      sizeBytes: d.sizeBytes,
      audience: d.audience,
      tenantId: d.tenant ? d.tenant.toString() : null,
      tenantName: d.tenant ? nameById.get(d.tenant.toString()) ?? null : null,
      createdAt: d.createdAt.toISOString(),
    }))
  )
}

export async function createDocument(req: Request, res: Response) {
  const org = orgId(req)
  const input = createDocumentSchema.parse(req.body)

  if (input.audience === 'tenant' && !input.tenantId) {
    throw new HttpError(400, 'Choose a tenant to share this document with.')
  }
  const doc = await DocumentModel.create({
    org,
    title: input.title,
    category: input.category,
    fileName: input.fileName,
    mimeType: input.mimeType,
    dataUrl: input.dataUrl,
    sizeBytes: input.sizeBytes,
    audience: input.audience,
    tenant: input.audience === 'tenant' ? input.tenantId : null,
    uploadedBy: req.auth!.sub,
  })
  res.status(201).json({ id: doc._id.toString() })
}

export async function downloadDocument(req: Request, res: Response) {
  const org = orgId(req)
  const doc = await DocumentModel.findOne({ _id: req.params.id, org }).select('+dataUrl')
  if (!doc) throw new HttpError(404, 'Document not found.')
  res.json({ fileName: doc.fileName, mimeType: doc.mimeType, dataUrl: doc.dataUrl })
}

/** Edit a document's metadata — the stored file itself stays as uploaded. */
export async function updateDocument(req: Request, res: Response) {
  const org = orgId(req)
  const input = updateDocumentSchema.parse(req.body)
  const doc = await DocumentModel.findOne({ _id: req.params.id, org })
  if (!doc) throw new HttpError(404, 'Document not found.')

  if (input.title) doc.title = input.title
  if (input.category) doc.category = input.category
  if (input.audience) doc.audience = input.audience
  if (input.audience === 'tenant' || (doc.audience === 'tenant' && input.tenantId !== undefined)) {
    const tenantId = input.tenantId ?? (doc.tenant ? doc.tenant.toString() : null)
    if (!tenantId) throw new HttpError(400, 'Choose a tenant to share this document with.')
    doc.tenant = tenantId as unknown as typeof doc.tenant
  }
  if (input.audience === 'all') doc.tenant = null
  await doc.save()
  res.json({ id: doc._id.toString() })
}

export async function deleteDocument(req: Request, res: Response) {
  const org = orgId(req)
  const doc = await DocumentModel.findOneAndDelete({ _id: req.params.id, org })
  if (!doc) throw new HttpError(404, 'Document not found.')
  res.status(204).end()
}

/* =============================== Settings ============================ */

export async function getSettings(req: Request, res: Response) {
  const org = orgId(req)
  const orgDoc = await Organization.findById(org)
  if (!orgDoc) throw new HttpError(404, 'Organization not found.')
  res.json(toPublicOrg(orgDoc))
}

export async function updateSettings(req: Request, res: Response) {
  const org = orgId(req)
  const input = updateSettingsSchema.parse(req.body)
  const orgDoc = await Organization.findById(org)
  if (!orgDoc) throw new HttpError(404, 'Organization not found.')

  if (input.name) orgDoc.name = input.name
  if (input.settings) {
    const s = input.settings
    const cur = toPublicOrg(orgDoc).settings
    orgDoc.set('settings', {
      currency: s.currency ?? cur.currency,
      dueDayOfMonth: s.dueDayOfMonth ?? cur.dueDayOfMonth,
      penaltyPerDay: s.penaltyPerDay ?? cur.penaltyPerDay,
      graceDays: s.graceDays ?? cur.graceDays,
      supportEmail: s.supportEmail ?? cur.supportEmail,
      supportPhone: s.supportPhone ?? cur.supportPhone,
      allowTenantSelfPayment: s.allowTenantSelfPayment ?? cur.allowTenantSelfPayment,
      tenantPaymentMethods: s.tenantPaymentMethods ?? cur.tenantPaymentMethods,
    })
  }
  await orgDoc.save()
  res.json(toPublicOrg(orgDoc))
}

/* =============================== Staff =============================== */

function staffJson(s: import('../models/Staff.js').StaffDoc) {
  return {
    id: s._id.toString(),
    name: s.name,
    phone: s.phone,
    email: s.email ?? '',
    address: s.address ?? '',
    profession: s.profession,
    availabilityDays: s.availabilityDays ?? [],
    availableFrom: s.availableFrom ?? '',
    availableTo: s.availableTo ?? '',
    notes: s.notes ?? '',
    status: s.status,
  }
}

export async function listStaff(req: Request, res: Response) {
  const org = orgId(req)
  const staff = await Staff.find({ org }).sort({ name: 1 })
  res.json(staff.map(staffJson))
}

export async function createStaff(req: Request, res: Response) {
  const org = orgId(req)
  await assertWithinLimit(org, 'staff')
  const input = createStaffSchema.parse(req.body)
  const staff = await Staff.create({ org, ...input, status: input.status ?? 'active' })
  res.status(201).json(staffJson(staff))
}

export async function updateStaff(req: Request, res: Response) {
  const org = orgId(req)
  const input = updateStaffSchema.parse(req.body)
  const staff = await Staff.findOneAndUpdate({ _id: req.params.id, org }, input, { new: true })
  if (!staff) throw new HttpError(404, 'Staff member not found.')
  res.json(staffJson(staff))
}

export async function deleteStaff(req: Request, res: Response) {
  const org = orgId(req)
  const staff = await Staff.findOneAndDelete({ _id: req.params.id, org })
  if (!staff) throw new HttpError(404, 'Staff member not found.')
  res.status(204).end()
}

/** Vacant units across the org, for the create-tenant picker. */
export async function listVacantUnits(req: Request, res: Response) {
  const org = orgId(req)
  const units = (await Unit.find({ org, status: 'vacant' })).sort((a, b) =>
    compareNatural(a.label, b.label)
  )
  const propIds = [...new Set(units.map((u) => u.property.toString()))]
  const properties = await Property.find({ _id: { $in: propIds } })
  const nameById = new Map(properties.map((p) => [p._id.toString(), p.name]))

  res.json(
    units.map((u) => ({
      id: u._id.toString(),
      label: u.label,
      floor: u.floor,
      propertyName: nameById.get(u.property.toString()) ?? 'Property',
      rentAmount: u.rentAmount,
      depositAmount: u.depositAmount,
    }))
  )
}

/** Lightweight tenant options for pickers (create bill / share document). */
export async function tenantOptions(req: Request, res: Response) {
  const org = orgId(req)
  const tenancies = await Tenancy.find({ org, occupancy: 'active' })
  const users = await User.find({ _id: { $in: tenancies.map((t) => t.user) } })
  const byId = new Map(users.map((u) => [u._id.toString(), u]))
  res.json(
    tenancies.map((t) => ({
      userId: t.user.toString(),
      name: byId.get(t.user.toString())?.name ?? 'Tenant',
      referenceName: t.referenceName ?? '',
      roomNumber: t.roomNumber,
      propertyName: t.propertyName,
      monthlyRent: t.monthlyRent,
    }))
  )
}

/* ============================= Collections =========================== */

/** Loosely-typed view of an embedded contribution subdocument. */
type AnyEntry = {
  _id: Types.ObjectId
  user?: Types.ObjectId | null
  name: string
  role: string
  expectedAmount?: number
  paidAmount?: number
  status: string
  method?: string | null
  paidOn?: Date | null
  note?: string
}

function entryJson(e: AnyEntry) {
  return {
    id: e._id.toString(),
    userId: e.user ? e.user.toString() : null,
    name: e.name,
    role: e.role,
    expectedAmount: e.expectedAmount ?? 0,
    paidAmount: e.paidAmount ?? 0,
    status: e.status,
    method: e.method ?? null,
    paidOn: e.paidOn ? e.paidOn.toISOString() : null,
    note: e.note ?? '',
  }
}

/** Serialize a collection, with derived totals; entries only when requested. */
function collectionJson(c: CollectionDoc, opts: { withEntries?: boolean } = {}) {
  const entries = (c.entries ?? []) as unknown as AnyEntry[]
  const expectedTotal = entries.reduce((s, e) => s + (e.expectedAmount ?? 0), 0)
  const collectedTotal = entries.reduce(
    (s, e) => s + (e.status === 'paid' ? e.paidAmount ?? 0 : 0),
    0
  )
  const base = {
    id: c._id.toString(),
    title: c.title,
    category: c.category,
    description: c.description ?? '',
    dueDate: c.dueDate ? c.dueDate.toISOString() : null,
    status: c.status,
    visibility: c.visibility,
    participantCount: entries.length,
    paidCount: entries.filter((e) => e.status === 'paid').length,
    expectedTotal,
    collectedTotal,
    createdAt: (c as { createdAt?: Date }).createdAt?.toISOString() ?? new Date().toISOString(),
  }
  return opts.withEntries ? { ...base, entries: entries.map(entryJson) } : base
}

type ParticipantInput = {
  userId?: string
  name?: string
  role: 'owner' | 'tenant' | 'guest'
  expectedAmount?: number
}

/** Build a fresh (pending) contribution entry from a chosen participant. */
function buildEntry(p: ParticipantInput, adminId: string, nameById: Map<string, string>) {
  const base = {
    expectedAmount: p.expectedAmount ?? 0,
    paidAmount: 0,
    status: 'pending' as const,
    method: null as string | null,
    paidOn: null as Date | null,
    note: '',
  }
  if (p.role === 'owner') {
    return {
      ...base,
      user: new Types.ObjectId(adminId),
      name: nameById.get(adminId) ?? 'Owner',
      role: 'owner' as const,
    }
  }
  if (p.userId) {
    const name = nameById.get(p.userId)
    if (!name) throw new HttpError(400, 'A selected member is not part of your organization.')
    return { ...base, user: new Types.ObjectId(p.userId), name, role: 'tenant' as const }
  }
  return { ...base, user: null, name: (p.name ?? '').trim() || 'Guest', role: 'guest' as const }
}

export async function listCollections(req: Request, res: Response) {
  const org = orgId(req)
  const collections = await Collection.find({ org }).sort({ createdAt: -1 })
  res.json(collections.map((c) => collectionJson(c)))
}

export async function createCollection(req: Request, res: Response) {
  const org = orgId(req)
  const input = createCollectionSchema.parse(req.body)
  const adminId = req.auth!.sub

  const memberIds = input.participants
    .filter((p) => p.role !== 'owner' && p.userId)
    .map((p) => p.userId as string)
  const ids = [...new Set([...memberIds, adminId])]
  const users = await User.find({ _id: { $in: ids }, org })
  const nameById = new Map(users.map((u) => [u._id.toString(), u.name]))

  const entries = input.participants.map((p) => buildEntry(p, adminId, nameById))

  const collection = await Collection.create({
    org,
    title: input.title,
    category: input.category,
    description: input.description,
    dueDate: input.dueDate ?? null,
    visibility: input.visibility,
    status: 'open',
    createdBy: adminId,
    entries,
  })
  res.status(201).json(collectionJson(collection, { withEntries: true }))
}

export async function getCollection(req: Request, res: Response) {
  const org = orgId(req)
  const collection = await Collection.findOne({ _id: req.params.id, org })
  if (!collection) throw new HttpError(404, 'Collection not found.')
  res.json(collectionJson(collection, { withEntries: true }))
}

export async function updateCollection(req: Request, res: Response) {
  const org = orgId(req)
  const input = updateCollectionSchema.parse(req.body)
  const collection = await Collection.findOne({ _id: req.params.id, org })
  if (!collection) throw new HttpError(404, 'Collection not found.')

  if (input.title !== undefined) collection.title = input.title
  if (input.category !== undefined) collection.category = input.category
  if (input.description !== undefined) collection.description = input.description
  if (input.visibility !== undefined) collection.visibility = input.visibility
  if (input.status !== undefined) collection.status = input.status
  if (input.dueDate !== undefined) collection.dueDate = input.dueDate ?? null
  await collection.save()
  res.json(collectionJson(collection, { withEntries: true }))
}

export async function deleteCollection(req: Request, res: Response) {
  const org = orgId(req)
  const collection = await Collection.findOneAndDelete({ _id: req.params.id, org })
  if (!collection) throw new HttpError(404, 'Collection not found.')
  res.status(204).end()
}

export async function addCollectionEntry(req: Request, res: Response) {
  const org = orgId(req)
  const input = participantSchema.parse(req.body)
  const adminId = req.auth!.sub
  const collection = await Collection.findOne({ _id: req.params.id, org })
  if (!collection) throw new HttpError(404, 'Collection not found.')

  const nameById = new Map<string, string>()
  if (input.role === 'owner') {
    const admin = await User.findOne({ _id: adminId, org })
    nameById.set(adminId, admin?.name ?? 'Owner')
  } else if (input.userId) {
    const member = await User.findOne({ _id: input.userId, org })
    if (!member) throw new HttpError(400, 'That member is not part of your organization.')
    nameById.set(input.userId, member.name)
  }

  const entry = buildEntry(input, adminId, nameById)
  ;(collection.entries as unknown as Types.DocumentArray<AnyEntry>).push(entry as unknown as AnyEntry)
  await collection.save()
  res.status(201).json(collectionJson(collection, { withEntries: true }))
}

export async function updateCollectionEntry(req: Request, res: Response) {
  const org = orgId(req)
  const input = recordEntrySchema.parse(req.body)
  const collection = await Collection.findOne({ _id: req.params.id, org })
  if (!collection) throw new HttpError(404, 'Collection not found.')

  const entry = (collection.entries as unknown as Types.DocumentArray<AnyEntry>).id(
    req.params.entryId
  )
  if (!entry) throw new HttpError(404, 'Contribution entry not found.')

  if (input.expectedAmount !== undefined) entry.expectedAmount = input.expectedAmount
  if (input.note !== undefined) entry.note = input.note

  if (input.status === 'paid') {
    entry.status = 'paid'
    entry.paidAmount = input.paidAmount ?? entry.expectedAmount ?? 0
    entry.method = input.method ?? entry.method ?? 'Cash'
    entry.paidOn = input.paidOn ?? entry.paidOn ?? new Date()
  } else if (input.status === 'pending') {
    entry.status = 'pending'
    entry.paidAmount = 0
    entry.method = null
    entry.paidOn = null
  } else {
    if (input.paidAmount !== undefined) entry.paidAmount = input.paidAmount
    if (input.method !== undefined) entry.method = input.method
    if (input.paidOn !== undefined) entry.paidOn = input.paidOn
  }
  await collection.save()
  res.json(collectionJson(collection, { withEntries: true }))
}

export async function deleteCollectionEntry(req: Request, res: Response) {
  const org = orgId(req)
  const collection = await Collection.findOne({ _id: req.params.id, org })
  if (!collection) throw new HttpError(404, 'Collection not found.')

  const arr = collection.entries as unknown as Types.DocumentArray<AnyEntry>
  const entry = arr.id(req.params.entryId)
  if (!entry) throw new HttpError(404, 'Contribution entry not found.')
  arr.pull(req.params.entryId)
  await collection.save()
  res.status(204).end()
}

/**
 * The owner's own audit trail.
 *
 * Every correction made to a payment, drawn from the audit array each bill
 * already carries. This is what the AUDIT_LOG module promises — "every payment
 * correction and edit, with who did it and why" — and until now the data was
 * being recorded with nowhere to read it.
 */
export async function listActivity(req: Request, res: Response) {
  const org = orgId(req)
  const limit = Math.min(Number(req.query.limit) || 200, 500)

  const bills = await Bill.find({ org, 'audit.0': { $exists: true } })
    .select('receiptNo type period amount user audit')
    .limit(limit)

  const tenantIds = [...new Set(bills.map((b) => b.user?.toString()).filter(Boolean))]
  const tenants = await User.find({ _id: { $in: tenantIds } }).select('name')
  const nameBy = new Map(tenants.map((t) => [t._id.toString(), t.name]))

  const entries = bills.flatMap((bill) =>
    (bill.audit ?? []).map((entry) => ({
      id: `${bill._id.toString()}-${entry.at ? new Date(entry.at).getTime() : 0}`,
      action: entry.action,
      at: entry.at ? new Date(entry.at).toISOString() : null,
      byName: entry.byName ?? '',
      reason: entry.reason ?? '',
      details: entry.details ?? '',
      receiptNo: bill.receiptNo,
      billType: bill.type,
      period: bill.period,
      amount: bill.amount,
      tenantName: nameBy.get(bill.user?.toString() ?? '') ?? '',
    }))
  )

  entries.sort((a, b) => new Date(b.at ?? 0).getTime() - new Date(a.at ?? 0).getTime())
  res.json({ entries: entries.slice(0, limit) })
}
