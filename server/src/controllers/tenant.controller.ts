import type { Request, Response } from 'express'
import { z } from 'zod'
import { Tenancy } from '../models/Tenancy.js'
import { Bill, effectiveStatus, type BillDoc } from '../models/Bill.js'
import { Complaint } from '../models/Complaint.js'
import { Notice } from '../models/Notice.js'
import { DocumentModel } from '../models/Document.js'
import { Organization } from '../models/Organization.js'
import { Collection } from '../models/Collection.js'
import { User } from '../models/User.js'
import { syncTaskFromComplaint } from '../services/task-sync.js'
import { HttpError } from '../utils/http.js'
import { tenantDocumentSchema } from '../validation/utility.js'

const TYPE_LABEL: Record<string, string> = {
  rent: 'Rent',
  electricity: 'Electricity',
  water: 'Water',
  penalty: 'Penalty',
}

const paySchema = z.object({
  method: z.enum(['UPI', 'Card', 'Net Banking', 'Cash']),
  /** Specific bills to pay. If omitted, `scope` decides the set. */
  billIds: z.array(z.string()).optional(),
  scope: z.enum(['rent', 'utilities', 'all']).optional(),
})

const createComplaintSchema = z.object({
  title: z.string().trim().min(4).max(80),
  category: z.enum(['maintenance', 'plumbing', 'electrical', 'cleaning', 'security', 'other']),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
  location: z.string().trim().min(2).max(80),
  description: z.string().trim().min(10).max(1000),
})

/** "June 2026" + type "rent" → "June Rent". */
function billLabel(bill: BillDoc) {
  const month = bill.period.split(' ')[0]
  return `${month} ${TYPE_LABEL[bill.type] ?? ''}`.trim()
}

function isUnpaid(bill: BillDoc) {
  return effectiveStatus(bill) !== 'paid'
}

function isOverdue(bill: BillDoc) {
  return effectiveStatus(bill) === 'overdue'
}

async function getTenancyOrThrow(userId: string) {
  const tenancy = await Tenancy.findOne({ user: userId })
  if (!tenancy) throw new HttpError(404, 'No tenancy found for this account.')
  return tenancy
}

export async function getDashboard(req: Request, res: Response) {
  const userId = req.auth!.sub
  const tenancy = await getTenancyOrThrow(userId)
  const [user, bills, notices] = await Promise.all([
    User.findById(userId),
    Bill.find({ user: userId }).sort({ dueDate: -1 }),
    Notice.find({ org: tenancy.org }).sort({ date: -1 }).limit(5),
  ])
  if (!user) throw new HttpError(404, 'User not found.')

  const latestByType = (type: string) =>
    bills.find((b) => b.type === type)?.amount ?? 0

  // "Dues" = amounts already past their due date (not future pending bills).
  const outstandingDues = bills.filter(isOverdue).reduce((sum, b) => sum + b.amount, 0)

  const upcomingPayments = bills
    .filter(isUnpaid)
    .sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime())
    .map((b) => ({
      id: b._id.toString(),
      label: billLabel(b),
      dueDate: b.dueDate.toISOString(),
      amount: b.amount,
      status: effectiveStatus(b),
    }))

  const recentPayments = bills
    .filter((b) => effectiveStatus(b) === 'paid' && b.paidOn)
    .sort((a, b) => (b.paidOn!.getTime() - a.paidOn!.getTime()))
    .slice(0, 5)
    .map((b) => ({
      id: b._id.toString(),
      label: billLabel(b),
      date: b.paidOn!.toISOString(),
      amount: b.amount,
      method: b.method ?? 'UPI',
      status: effectiveStatus(b),
    }))

  const recentNotices = notices.slice(0, 3).map((n) => ({
    id: n._id.toString(),
    title: n.title,
    category: n.category,
    date: n.date.toISOString(),
    excerpt: n.excerpt,
    read: n.readBy?.some((id) => id.toString() === userId) ?? false,
  }))

  res.json({
    tenancy: {
      tenantName: user.name,
      propertyName: tenancy.propertyName,
      roomNumber: tenancy.roomNumber,
      floor: tenancy.floor,
      occupancy: tenancy.occupancy,
      movedInAt: tenancy.movedInAt.toISOString(),
      agreementEndsAt: tenancy.agreementEndsAt.toISOString(),
      furnished: tenancy.furnished ?? 'unfurnished',
      amenities: tenancy.amenities ?? [],
    },
    summary: {
      monthlyRent: tenancy.monthlyRent,
      electricityBill: latestByType('electricity'),
      waterBill: latestByType('water'),
      outstandingDues,
      securityDeposit: tenancy.securityDeposit,
    },
    upcomingPayments,
    recentPayments,
    recentNotices,
  })
}

export async function getRentDetails(req: Request, res: Response) {
  const userId = req.auth!.sub
  const tenancy = await getTenancyOrThrow(userId)
  const [bills, org] = await Promise.all([
    Bill.find({ user: userId, type: { $in: ['rent', 'penalty'] } }),
    Organization.findById(tenancy.org),
  ])

  const overdue = bills.filter(isOverdue)
  const outstandingBalance = overdue.reduce((sum, b) => sum + b.amount, 0)
  const accruedPenalty = overdue
    .filter((b) => b.type === 'penalty')
    .reduce((sum, b) => sum + b.amount, 0)

  const nextRentDue = bills
    .filter((b) => b.type === 'rent' && isUnpaid(b))
    .sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime())[0]

  const nextDueDate =
    nextRentDue?.dueDate.toISOString() ??
    nextMonthDueDate(tenancy.dueDayOfMonth).toISOString()

  res.json({
    monthlyRent: tenancy.monthlyRent,
    securityDeposit: tenancy.securityDeposit,
    dueDayOfMonth: tenancy.dueDayOfMonth,
    nextDueDate,
    outstandingBalance,
    penalty: {
      perDay: tenancy.penaltyPerDay,
      graceDays: tenancy.graceDays,
      accrued: accruedPenalty,
    },
    deposit: {
      amount: tenancy.securityDeposit,
      settled: tenancy.depositSettled ?? false,
      deducted: tenancy.depositDeducted ?? 0,
      deductionNote: tenancy.depositDeductionNote ?? '',
      refunded: tenancy.depositRefunded ?? null,
    },
    paymentPolicy: {
      allowSelfPayment: org?.settings?.allowTenantSelfPayment ?? true,
      methods: org?.settings?.tenantPaymentMethods ?? ['UPI', 'Card', 'Net Banking'],
    },
  })
}

export async function getRentHistory(req: Request, res: Response) {
  const userId = req.auth!.sub
  const bills = await Bill.find({ user: userId, type: 'rent' }).sort({ dueDate: -1 })

  res.json(
    bills.map((b) => ({
      id: b._id.toString(),
      receiptNo: b.receiptNo,
      period: b.period,
      dueDate: b.dueDate.toISOString(),
      paidOn: b.paidOn ? b.paidOn.toISOString() : null,
      amount: b.amount,
      method: b.method ?? null,
      status: effectiveStatus(b),
    }))
  )
}

export async function getUtilityBills(req: Request, res: Response) {
  const userId = req.auth!.sub
  await getTenancyOrThrow(userId)

  const bills = await Bill.find({
    user: userId,
    type: { $in: ['electricity', 'water', 'common'] },
  }).sort({ dueDate: -1 })

  const billRows = bills.map((b) => ({
    id: b._id.toString(),
    type: b.type,
    period: b.period,
    dueDate: b.dueDate.toISOString(),
    paidOn: b.paidOn ? b.paidOn.toISOString() : null,
    amount: b.amount,
    method: b.method ?? null,
    status: effectiveStatus(b),
    receiptNo: b.receiptNo,
  }))

  const unpaidBills = bills.filter(isUnpaid)
  const overdueBills = bills.filter(isOverdue)
  const latestByType = (type: 'electricity' | 'water') =>
    bills.find((b) => b.type === type)?.amount ?? 0

  res.json({
    summary: {
      electricity: latestByType('electricity'),
      water: latestByType('water'),
      unpaidTotal: unpaidBills.reduce((sum, b) => sum + b.amount, 0),
      overdueTotal: overdueBills.reduce((sum, b) => sum + b.amount, 0),
    },
    bills: billRows,
  })
}

export async function payBills(req: Request, res: Response) {
  const userId = req.auth!.sub
  const tenancy = await getTenancyOrThrow(userId)

  const { method, billIds, scope } = paySchema.parse(req.body)

  // Enforce the owner's payment policy: self-payment may be disabled, and Cash
  // is always owner-only (recorded by the admin after verifying).
  const org = await Organization.findById(tenancy.org)
  const allowSelf = org?.settings?.allowTenantSelfPayment ?? true
  const allowedMethods = org?.settings?.tenantPaymentMethods ?? ['UPI', 'Card', 'Net Banking']
  if (!allowSelf) {
    throw new HttpError(
      403,
      'Online payment is currently disabled. Your property manager will record your payment after verifying it.'
    )
  }
  if (method === 'Cash') {
    throw new HttpError(400, 'Cash payments are recorded by your property manager.')
  }
  if (!allowedMethods.includes(method)) {
    throw new HttpError(400, 'That payment method is not available. Please choose another.')
  }

  const all = await Bill.find({ user: userId })
  const unpaid = all.filter(isUnpaid)

  // Resolve the target set so the amount charged matches what each page shows:
  //  • rent page shows the OVERDUE rent + penalty balance
  //  • bills page shows ALL unpaid (pending + overdue) utilities
  let targets: BillDoc[]
  if (billIds && billIds.length > 0) {
    const wanted = new Set(billIds)
    targets = unpaid.filter((b) => wanted.has(b._id.toString()))
  } else if (scope === 'rent') {
    targets = all.filter((b) => (b.type === 'rent' || b.type === 'penalty') && isOverdue(b))
  } else if (scope === 'utilities') {
    targets = unpaid.filter((b) => b.type === 'electricity' || b.type === 'water')
  } else {
    targets = unpaid // 'all'
  }

  if (targets.length === 0) {
    throw new HttpError(400, 'No outstanding bills to pay.')
  }

  const paidOn = new Date()
  await Bill.updateMany(
    { _id: { $in: targets.map((b) => b._id) } },
    { $set: { status: 'paid', paidOn, method } }
  )

  const totalPaid = targets.reduce((sum, b) => sum + b.amount, 0)
  res.json({
    paidCount: targets.length,
    totalPaid,
    method,
    paidOn: paidOn.toISOString(),
    receiptNos: targets.map((b) => b.receiptNo),
  })
}

/** All unpaid bills (pending + overdue) for selection on the Payments page. */
export async function getOutstandingBills(req: Request, res: Response) {
  const userId = req.auth!.sub
  await getTenancyOrThrow(userId)

  const bills = await Bill.find({ user: userId })
  const unpaid = bills
    .filter(isUnpaid)
    .sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime())

  res.json(
    unpaid.map((b) => ({
      id: b._id.toString(),
      type: b.type,
      label: billLabel(b),
      period: b.period,
      amount: b.amount,
      dueDate: b.dueDate.toISOString(),
      status: effectiveStatus(b),
    }))
  )
}

export async function getComplaints(req: Request, res: Response) {
  const userId = req.auth!.sub
  await getTenancyOrThrow(userId)

  const complaints = await Complaint.find({ user: userId }).sort({ raisedAt: -1 })

  res.json(
    complaints.map((c) => ({
      id: c._id.toString(),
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
    }))
  )
}

export async function createComplaint(req: Request, res: Response) {
  const userId = req.auth!.sub
  const tenancy = await getTenancyOrThrow(userId)

  const input = createComplaintSchema.parse(req.body)
  const now = new Date()
  const referenceNo = `CMP-${now.getFullYear()}-${Date.now().toString().slice(-6)}`

  const complaint = await Complaint.create({
    user: userId,
    org: tenancy.org,
    ...input,
    status: 'open',
    referenceNo,
    raisedAt: now,
    updatedAt: now,
  })

  // A reported problem is a job somebody has to do, so it lands on the owner's
  // to-do list straight away rather than waiting to be copied across by hand.
  try {
    await syncTaskFromComplaint(tenancy.org, complaint._id)
  } catch (err) {
    // The tenant's complaint is recorded either way; the sweep on the Tasks
    // screen will pick this up.
    console.warn('Could not raise a task for the complaint:', err)
  }

  res.status(201).json({
    id: complaint._id.toString(),
    title: complaint.title,
    category: complaint.category,
    priority: complaint.priority,
    status: complaint.status,
    description: complaint.description,
    location: complaint.location,
    referenceNo: complaint.referenceNo,
    raisedAt: complaint.raisedAt.toISOString(),
    updatedAt: complaint.updatedAt.toISOString(),
    resolvedAt: null,
    assignedTo: null,
  })
}

function nextMonthDueDate(day: number) {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth() + 1, day)
}

export async function getNotices(req: Request, res: Response) {
  const userId = req.auth!.sub
  const tenancy = await getTenancyOrThrow(userId)
  const notices = await Notice.find({ org: tenancy.org }).sort({ date: -1 })

  res.json(
    notices.map((n) => ({
      id: n._id.toString(),
      title: n.title,
      category: n.category,
      date: n.date.toISOString(),
      excerpt: n.excerpt,
      body: n.body ?? '',
      read: n.readBy?.some((id) => id.toString() === userId) ?? false,
    }))
  )
}

export async function markNoticeRead(req: Request, res: Response) {
  const userId = req.auth!.sub
  const tenancy = await getTenancyOrThrow(userId)
  const notice = await Notice.findOne({ _id: req.params.id, org: tenancy.org })
  if (!notice) throw new HttpError(404, 'Notice not found.')
  await Notice.updateOne({ _id: notice._id }, { $addToSet: { readBy: userId } })
  res.json({ ok: true })
}

export async function getPaymentHistory(req: Request, res: Response) {
  const userId = req.auth!.sub
  await getTenancyOrThrow(userId)
  const bills = await Bill.find({ user: userId, paidOn: { $ne: null } }).sort({ paidOn: -1 })

  res.json(
    bills.map((b) => ({
      id: b._id.toString(),
      type: b.type,
      label: billLabel(b),
      period: b.period,
      amount: b.amount,
      method: b.method ?? 'Cash',
      paidOn: b.paidOn!.toISOString(),
      receiptNo: b.receiptNo,
    }))
  )
}

export async function getDocuments(req: Request, res: Response) {
  const userId = req.auth!.sub
  const tenancy = await getTenancyOrThrow(userId)
  const docs = await DocumentModel.find({
    org: tenancy.org,
    $or: [{ audience: 'all' }, { audience: 'tenant', tenant: userId }],
  }).sort({ createdAt: -1 })

  res.json(
    docs.map((d) => ({
      id: d._id.toString(),
      title: d.title,
      category: d.category,
      fileName: d.fileName,
      mimeType: d.mimeType,
      sizeBytes: d.sizeBytes,
      createdAt: d.createdAt.toISOString(),
    }))
  )
}

/**
 * The tenant uploads their own document — an Aadhaar they were not asked for at
 * registration, for example. It is stored against their tenancy only; nothing
 * here is publicly reachable.
 */
export async function uploadOwnDocument(req: Request, res: Response) {
  const userId = req.auth!.sub
  const tenancy = await getTenancyOrThrow(userId)
  const input = tenantDocumentSchema.parse(req.body)

  const doc = await DocumentModel.create({
    org: tenancy.org,
    title: input.title,
    category: input.category,
    fileName: input.fileName,
    mimeType: input.mimeType,
    dataUrl: input.dataUrl,
    sizeBytes: input.sizeBytes,
    audience: 'tenant',
    tenant: userId,
    uploadedBy: userId,
  })

  res.status(201).json({ id: doc._id.toString() })
}

export async function downloadDocument(req: Request, res: Response) {
  const userId = req.auth!.sub
  const tenancy = await getTenancyOrThrow(userId)
  const doc = await DocumentModel.findOne({
    _id: req.params.id,
    org: tenancy.org,
    $or: [{ audience: 'all' }, { audience: 'tenant', tenant: userId }],
  }).select('+dataUrl')
  if (!doc) throw new HttpError(404, 'Document not found.')
  res.json({ fileName: doc.fileName, mimeType: doc.mimeType, dataUrl: doc.dataUrl })
}

/**
 * Collections the tenant is a participant in. Always returns the tenant's own
 * contribution + overall totals; the full contributor list is included only
 * when the owner set the collection's visibility to "full".
 */
export async function getCollections(req: Request, res: Response) {
  const userId = req.auth!.sub
  const tenancy = await getTenancyOrThrow(userId)
  const collections = await Collection.find({
    org: tenancy.org,
    'entries.user': userId,
  }).sort({ createdAt: -1 })

  type Entry = {
    _id: { toString(): string }
    user?: { toString(): string } | null
    name: string
    role: string
    expectedAmount?: number
    paidAmount?: number
    status: string
    method?: string | null
    paidOn?: Date | null
  }

  res.json(
    collections.map((c) => {
      const entries = (c.entries ?? []) as unknown as Entry[]
      const isMine = (e: Entry) => !!(e.user && e.user.toString() === userId)
      const mine = entries.find(isMine)
      const expectedTotal = entries.reduce((s, e) => s + (e.expectedAmount ?? 0), 0)
      const collectedTotal = entries.reduce(
        (s, e) => s + (e.status === 'paid' ? e.paidAmount ?? 0 : 0),
        0
      )

      return {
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
        myContribution: mine
          ? {
              expectedAmount: mine.expectedAmount ?? 0,
              paidAmount: mine.paidAmount ?? 0,
              status: mine.status,
              method: mine.method ?? null,
              paidOn: mine.paidOn ? mine.paidOn.toISOString() : null,
            }
          : null,
        // Only exposed when the owner opts into a fully-transparent list.
        entries:
          c.visibility === 'full'
            ? entries.map((e) => ({
                id: e._id.toString(),
                name: e.name,
                role: e.role,
                expectedAmount: e.expectedAmount ?? 0,
                paidAmount: e.paidAmount ?? 0,
                status: e.status,
                paidOn: e.paidOn ? e.paidOn.toISOString() : null,
                isMe: isMine(e),
              }))
            : null,
      }
    })
  )
}
