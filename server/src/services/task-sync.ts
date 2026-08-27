import { Types } from 'mongoose'
import { Complaint, type ComplaintDoc } from '../models/Complaint.js'
import { Task } from '../models/Task.js'
import { User } from '../models/User.js'
import {
  complaintIsSettled,
  taskFromComplaint,
  taskStatusForComplaint,
  type ComplaintLike,
} from './task-rules.js'

/**
 * Turning tenants' complaints into the owner's to-dos, and keeping the two in
 * step afterwards.
 *
 * A complaint is a problem somebody has to deal with — which is exactly what a
 * task is. Asking the owner to copy one into the other by hand would guarantee
 * the two lists disagree, so the app does it, and everything here is written to
 * be safe to run again: each task is keyed to its complaint by a unique index,
 * so a second run updates the existing row instead of adding another.
 */

/** A complaint document in the shape the rules expect. */
function complaintLike(complaint: ComplaintDoc, tenantName?: string): ComplaintLike {
  return {
    id: complaint._id.toString(),
    title: complaint.title,
    category: complaint.category,
    priority: complaint.priority,
    status: complaint.status,
    description: complaint.description,
    location: complaint.location,
    referenceNo: complaint.referenceNo,
    raisedAt: complaint.raisedAt,
    tenantName,
  }
}

/**
 * Raise the to-do for one complaint, or bring an existing one up to date.
 *
 * What the owner has since changed is respected: their due date, notes, labels
 * and assignee are left alone. Only the status follows the complaint, because
 * that is the one fact the two screens must never disagree about.
 *
 * A task the owner cancelled stays cancelled — that is how they say "I do not
 * want this on my list", and the sync is not entitled to overrule it.
 */
export async function syncTaskFromComplaint(org: Types.ObjectId, complaintId: Types.ObjectId) {
  const complaint = await Complaint.findOne({ _id: complaintId, org })
  if (!complaint) return null

  const existing = await Task.findOne({ org, complaint: complaint._id })
  const tenant = await User.findById(complaint.user).select('name')
  const fields = taskFromComplaint(complaintLike(complaint, tenant?.name))

  if (!existing) {
    try {
      return await Task.create({
        org,
        source: 'complaint',
        complaint: complaint._id,
        tenant: complaint.user,
        title: fields.title,
        notes: fields.notes,
        priority: fields.priority,
        dueDate: fields.dueDate,
        remindAt: fields.remindAt,
        status: fields.status,
        completedAt: fields.status === 'done' ? new Date() : null,
        labels: ['complaint', complaint.category],
      })
    } catch {
      // Lost the race against a concurrent request — the other one made it.
      return Task.findOne({ org, complaint: complaint._id })
    }
  }

  if (existing.status === 'cancelled') return existing

  const wanted = taskStatusForComplaint(complaint.status)
  if (existing.status !== wanted) {
    existing.status = wanted
    existing.completedAt = wanted === 'done' ? (existing.completedAt ?? new Date()) : null
    await existing.save()
  }
  return existing
}

/**
 * Make sure every complaint in the organization has its to-do.
 *
 * Cheap enough to run when the Tasks screen is opened: it looks up one indexed
 * set of ids and writes nothing when nothing has changed. It exists so the
 * feature works on complaints raised before it was built, rather than only on
 * ones raised from now on.
 *
 * Settled complaints with no task are skipped — resurrecting a job the owner
 * finished months ago as a fresh to-do would be worse than useless.
 */
export async function ensureTasksForComplaints(org: Types.ObjectId) {
  const complaints = await Complaint.find({ org }).sort({ raisedAt: -1 }).limit(500)
  if (!complaints.length) return { created: 0, updated: 0 }

  const tasks = await Task.find({
    org,
    complaint: { $in: complaints.map((c) => c._id) },
  }).select('complaint status completedAt')
  const byComplaint = new Map(tasks.map((t) => [t.complaint!.toString(), t]))

  let created = 0
  let updated = 0

  for (const complaint of complaints) {
    const task = byComplaint.get(complaint._id.toString())

    if (!task) {
      if (complaintIsSettled(complaint.status)) continue
      await syncTaskFromComplaint(org, complaint._id)
      created += 1
      continue
    }

    if (task.status === 'cancelled') continue
    const wanted = taskStatusForComplaint(complaint.status)
    if (task.status === wanted) continue

    task.status = wanted
    task.completedAt = wanted === 'done' ? (task.completedAt ?? new Date()) : null
    await task.save()
    updated += 1
  }

  return { created, updated }
}

/**
 * Push a task's status back onto the complaint it came from.
 *
 * The owner working through their to-do list is dealing with the tenant's
 * problem; ticking it off has to close the loop, or the tenant is left watching
 * a complaint that says "open" long after the tap was fixed.
 *
 * Returns the complaint's new status when it changed, so the caller can tell
 * the owner what else moved.
 */
export async function syncComplaintFromTask(
  org: Types.ObjectId,
  taskId: Types.ObjectId,
  nextStatus: 'open' | 'in-progress' | 'resolved' | 'closed'
) {
  const task = await Task.findOne({ _id: taskId, org })
  if (!task?.complaint) return null

  const complaint = await Complaint.findOne({ _id: task.complaint, org })
  if (!complaint || complaint.status === nextStatus) return null

  complaint.status = nextStatus
  complaint.resolvedAt = complaintIsSettled(nextStatus) ? new Date() : null
  complaint.updatedAt = new Date()
  await complaint.save()

  return { complaintId: complaint._id.toString(), status: nextStatus, title: complaint.title }
}
