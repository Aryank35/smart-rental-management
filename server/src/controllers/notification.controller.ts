import type { Request, Response } from 'express'
import { Types } from 'mongoose'
import { Bill, effectiveStatus } from '../models/Bill.js'
import { Complaint } from '../models/Complaint.js'
import { DocumentModel } from '../models/Document.js'
import { Notice } from '../models/Notice.js'
import { Task } from '../models/Task.js'
import { Tenancy } from '../models/Tenancy.js'
import { User } from '../models/User.js'
import { UtilityBill } from '../models/UtilityBill.js'
import { dueState, reminderDue } from '../services/task-rules.js'
import { getEntitlements } from '../services/entitlements.js'
import { HttpError } from '../utils/http.js'

/**
 * Notifications are **derived** from the records that already exist — payments,
 * complaints, notices, bills — rather than written to a separate feed at every
 * event. That keeps them true to the data (nothing to fall out of sync) and
 * makes them work retroactively.
 *
 * Only what the user has seen is stored: `notifications.readAt` covers
 * everything older, and `readIds` covers individually opened items.
 */

export type NotificationKind =
  | 'payment'
  | 'complaint'
  | 'tenant'
  | 'notice'
  | 'bill-due'
  | 'bill-overdue'
  | 'utility-bill'
  | 'document'
  | 'task'

interface FeedItem {
  /** Stable across requests, so read state sticks to the right item. */
  id: string
  kind: NotificationKind
  title: string
  description: string
  at: string
  /** Where clicking the notification should take the user. */
  href: string
}

const LOOKBACK_DAYS = 30
const MAX_ITEMS = 30

const money = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`

function since() {
  const date = new Date()
  date.setDate(date.getDate() - LOOKBACK_DAYS)
  return date
}

/** The landlord's feed: money in, problems raised, people and bills. */
async function adminFeed(org: Types.ObjectId): Promise<FeedItem[]> {
  const from = since()
  const [paid, complaints, tenancies, notices, unpaid, tasks] = await Promise.all([
    Bill.find({ org, paidOn: { $gte: from } }).sort({ paidOn: -1 }).limit(MAX_ITEMS),
    Complaint.find({ org, raisedAt: { $gte: from } }).sort({ raisedAt: -1 }).limit(MAX_ITEMS),
    Tenancy.find({ org, createdAt: { $gte: from } }).sort({ createdAt: -1 }).limit(MAX_ITEMS),
    Notice.find({ org, date: { $gte: from } }).sort({ date: -1 }).limit(MAX_ITEMS),
    Bill.find({ org, paidOn: null }).sort({ dueDate: 1 }).limit(200),
    Task.find({ org, archivedAt: null, status: { $in: ['todo', 'in-progress'] } })
      .sort({ dueDate: 1 })
      .limit(200),
  ])

  const userIds = [
    ...new Set([
      ...paid.map((b) => b.user.toString()),
      ...complaints.map((c) => c.user.toString()),
      ...tenancies.map((t) => t.user.toString()),
      ...unpaid.map((b) => b.user.toString()),
    ]),
  ]
  const users = await User.find({ _id: { $in: userIds } }).select('name')
  const nameOf = (id: Types.ObjectId | string) =>
    users.find((u) => u._id.toString() === id.toString())?.name ?? 'A tenant'

  const items: FeedItem[] = []

  for (const bill of paid) {
    items.push({
      id: `payment:${bill._id.toString()}`,
      kind: 'payment',
      title: 'Payment received',
      description: `${nameOf(bill.user)} paid ${money(bill.amount)} for ${bill.type} · ${bill.period}${
        bill.method ? ` via ${bill.method}` : ''
      }.`,
      at: (bill.paidOn ?? bill.updatedAt).toISOString(),
      href: '/admin/payments',
    })
  }

  for (const complaint of complaints) {
    items.push({
      id: `complaint:${complaint._id.toString()}`,
      kind: 'complaint',
      title: `New complaint · ${complaint.priority} priority`,
      description: `${complaint.title} — raised by ${nameOf(complaint.user)}.`,
      at: complaint.raisedAt.toISOString(),
      href: '/admin/complaints',
    })
  }

  for (const tenancy of tenancies) {
    items.push({
      id: `tenant:${tenancy._id.toString()}`,
      kind: 'tenant',
      title: 'Tenant onboarded',
      description: `${nameOf(tenancy.user)} moved into ${tenancy.propertyName} · Unit ${tenancy.roomNumber}.`,
      at: tenancy.createdAt.toISOString(),
      href: '/admin/tenants',
    })
  }

  for (const notice of notices) {
    items.push({
      id: `notice:${notice._id.toString()}`,
      kind: 'notice',
      title: 'Notice published',
      description: notice.title,
      at: notice.date.toISOString(),
      href: '/admin/notices',
    })
  }

  // One summary line rather than a row per overdue bill.
  const overdue = unpaid.filter((b) => effectiveStatus(b) === 'overdue')
  if (overdue.length > 0) {
    const total = overdue.reduce((sum, b) => sum + b.amount, 0)
    const newest = overdue.reduce(
      (latest, b) => (b.dueDate > latest ? b.dueDate : latest),
      overdue[0].dueDate
    )
    items.push({
      id: `overdue:${overdue.length}:${newest.toISOString().slice(0, 10)}`,
      kind: 'bill-overdue',
      title: `${overdue.length} overdue ${overdue.length === 1 ? 'bill' : 'bills'}`,
      description: `${money(total)} is past its due date across ${
        new Set(overdue.map((b) => b.user.toString())).size
      } tenant(s).`,
      at: newest.toISOString(),
      href: '/admin/billing',
    })
  }

  // Task reminders. A to-do earns a place in the feed when it is late, due
  // today, or its reminder has come round — the three moments the owner asked
  // to be told about. Anything further off stays on the Tasks screen.
  const now = new Date()
  for (const task of tasks) {
    const row = {
      id: task._id.toString(),
      status: task.status,
      priority: task.priority,
      dueDate: task.dueDate ?? null,
      remindAt: task.remindAt ?? null,
    }
    const state = dueState(row, now)
    const reminded = reminderDue(row, now)
    if (state !== 'overdue' && state !== 'today' && !reminded) continue

    items.push({
      // The state is part of the id so a task going from "due" to "overdue"
      // shows up again rather than staying quietly marked read.
      id: `task:${task._id.toString()}:${state}${reminded ? ':remind' : ''}`,
      kind: 'task',
      title:
        state === 'overdue'
          ? 'To-do overdue'
          : state === 'today'
            ? 'To-do due today'
            : 'Reminder',
      description: `${task.title}${
        task.source === 'complaint' ? ' — raised from a tenant complaint.' : '.'
      }`,
      at: (task.remindAt ?? task.dueDate ?? task.createdAt).toISOString(),
      href: '/admin/tasks',
    })
  }

  return items
}

/** The tenant's feed: what they owe, what was shared, what they raised. */
async function tenantFeed(userId: string, org: Types.ObjectId): Promise<FeedItem[]> {
  const from = since()
  const [bills, utilityBills, notices, complaints, documents] = await Promise.all([
    Bill.find({ user: userId }).sort({ dueDate: -1 }).limit(50),
    UtilityBill.find({ user: userId }).sort({ period: -1 }).limit(6),
    Notice.find({ org, date: { $gte: from } }).sort({ date: -1 }).limit(MAX_ITEMS),
    Complaint.find({ user: userId, updatedAt: { $gte: from } }).sort({ updatedAt: -1 }).limit(10),
    DocumentModel.find({
      org,
      createdAt: { $gte: from },
      $or: [{ audience: 'all' }, { audience: 'tenant', tenant: userId }],
    })
      .sort({ createdAt: -1 })
      .limit(10),
  ])

  const items: FeedItem[] = []

  for (const bill of bills) {
    const status = effectiveStatus(bill)
    if (status === 'paid') {
      if (bill.paidOn && bill.paidOn >= from) {
        items.push({
          id: `receipt:${bill._id.toString()}`,
          kind: 'payment',
          title: 'Payment recorded',
          description: `${money(bill.amount)} for ${bill.type} · ${bill.period}. Receipt ${bill.receiptNo}.`,
          at: bill.paidOn.toISOString(),
          href: '/app/payments',
        })
      }
      continue
    }
    items.push({
      id: `${status}:${bill._id.toString()}`,
      kind: status === 'overdue' ? 'bill-overdue' : 'bill-due',
      title: status === 'overdue' ? 'Bill overdue' : 'Bill due',
      description: `${money(bill.amount)} for ${bill.type} · ${bill.period}.`,
      at: bill.dueDate.toISOString(),
      href: bill.type === 'rent' ? '/app/rent' : '/app/bills',
    })
  }

  for (const bill of utilityBills) {
    items.push({
      id: `utility:${bill._id.toString()}`,
      kind: 'utility-bill',
      title: `Utility bill · ${bill.periodLabel}`,
      description: `${money(bill.total)} — electricity, water and common charges.`,
      at: (bill.generatedAt ?? bill.createdAt).toISOString(),
      href: '/app/bills',
    })
  }

  for (const notice of notices) {
    const read = (notice.readBy ?? []).some((id) => id.toString() === userId)
    if (read) continue
    items.push({
      id: `notice:${notice._id.toString()}`,
      kind: 'notice',
      title: 'New notice',
      description: notice.title,
      at: notice.date.toISOString(),
      href: '/app/notices',
    })
  }

  for (const complaint of complaints) {
    items.push({
      id: `complaint:${complaint._id.toString()}:${complaint.status}`,
      kind: 'complaint',
      title: `Complaint ${complaint.status}`,
      description: `${complaint.title} (${complaint.referenceNo}).`,
      at: complaint.updatedAt.toISOString(),
      href: '/app/complaints',
    })
  }

  for (const doc of documents) {
    items.push({
      id: `document:${doc._id.toString()}`,
      kind: 'document',
      title: 'Document shared',
      description: doc.title,
      at: doc.createdAt.toISOString(),
      href: '/app/documents',
    })
  }

  return items
}

export async function listNotifications(req: Request, res: Response) {
  const auth = req.auth!
  const user = await User.findById(auth.sub).select('notifications org')
  if (!user) throw new HttpError(404, 'User not found.')
  const org = user.org ?? (auth.org ? new Types.ObjectId(auth.org) : null)

  // The super admin belongs to no organization, and the feed is derived
  // entirely from an organization's records — so there is nothing to show, and
  // nothing has gone wrong. An empty feed is the honest answer; the 400 this
  // used to return made the notification bell log an error on every page of
  // the platform console.
  if (!org) {
    res.json({ items: [], unreadCount: 0 })
    return
  }

  // The owner's portfolio-wide feed is what the NOTIFICATIONS module sells; a
  // tenant's own feed is part of the portal itself and is never withheld.
  if (auth.role === 'admin') {
    const entitlements = await getEntitlements(org)
    if (!entitlements.features.includes('NOTIFICATIONS')) {
      res.json({ items: [], unreadCount: 0 })
      return
    }
  }

  const items =
    auth.role === 'admin' ? await adminFeed(org) : await tenantFeed(auth.sub, org)

  const readAt = user.notifications?.readAt ?? null
  const readIds = new Set(user.notifications?.readIds ?? [])

  const feed = items
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .slice(0, MAX_ITEMS)
    .map((item) => ({
      ...item,
      read: readIds.has(item.id) || (!!readAt && new Date(item.at) <= readAt),
    }))

  res.json({ items: feed, unreadCount: feed.filter((i) => !i.read).length })
}

/** Mark specific notifications read, or all of them. */
export async function markNotificationsRead(req: Request, res: Response) {
  const user = await User.findById(req.auth!.sub)
  if (!user) throw new HttpError(404, 'User not found.')

  const ids: unknown = req.body?.ids
  if (Array.isArray(ids) && ids.length > 0) {
    const valid = ids.filter((id): id is string => typeof id === 'string' && id.length <= 200)
    const merged = new Set([...(user.notifications?.readIds ?? []), ...valid])
    // Keep the list bounded — anything older is covered by readAt anyway.
    user.set('notifications.readIds', [...merged].slice(-200))
  } else {
    user.set('notifications.readAt', new Date())
    user.set('notifications.readIds', [])
  }
  await user.save()

  res.json({ ok: true })
}
