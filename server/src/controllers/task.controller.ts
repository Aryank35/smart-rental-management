import type { Request, Response } from 'express'
import { Types } from 'mongoose'
import { Property } from '../models/Property.js'
import { Staff } from '../models/Staff.js'
import { Task } from '../models/Task.js'
import { User } from '../models/User.js'
import {
  checklistProgress,
  dueState,
  isOpen,
  nextDueDate,
  nextRemindAt,
  reminderDue,
  sortTasks,
  taskCounts,
  complaintStatusForTask,
  type TaskRow,
} from '../services/task-rules.js'
import { ensureTasksForComplaints, syncComplaintFromTask } from '../services/task-sync.js'
import { HttpError } from '../utils/http.js'
import {
  addChecklistItemSchema,
  bulkTaskSchema,
  createTaskSchema,
  reorderTasksSchema,
  setTaskStatusSchema,
  snoozeTaskSchema,
  taskQuerySchema,
  toggleChecklistItemSchema,
  updateTaskSchema,
} from '../validation/task.js'

/**
 * The owner's to-do list.
 *
 * Tasks the owner writes themselves sit alongside tasks raised automatically
 * from tenants' complaints, in one list — because from the owner's point of
 * view they are the same thing: jobs waiting to be done.
 *
 * No date arithmetic happens here. Whether something is overdue, when a
 * repeating job comes back round and what order the list reads in all come from
 * services/task-rules, which is pure and tested.
 */

/** A live Mongoose document, as `find`/`findOne` hand it back. */
type TaskDocument = InstanceType<typeof Task>

/* -------------------------------- helpers --------------------------------- */

function orgId(req: Request): Types.ObjectId {
  const org = req.auth?.org
  if (!org) throw new HttpError(401, 'No organization on this session. Please sign in again.')
  return new Types.ObjectId(org)
}

const id = (value: Types.ObjectId | null | undefined) => (value ? value.toString() : null)
const toObjectId = (value?: string | null) => (value ? new Types.ObjectId(value) : null)

/** A stored task in the shape the rules expect. */
const taskRowOf = (task: TaskDocument): TaskRow => ({
  id: task._id.toString(),
  status: task.status,
  priority: task.priority,
  dueDate: task.dueDate ?? null,
  remindAt: task.remindAt ?? null,
  sortOrder: task.sortOrder ?? 0,
  createdAt: task.createdAt,
})

/** Names for the ids on a task, so a card reads in plain words. */
async function buildLabelMaps(org: Types.ObjectId) {
  const [properties, tenants, staff] = await Promise.all([
    Property.find({ org }).select('name'),
    User.find({ org, role: 'tenant' }).select('name'),
    Staff.find({ org }).select('name profession'),
  ])
  return {
    propertyNames: new Map(properties.map((p) => [p._id.toString(), p.name])),
    tenantNames: new Map(tenants.map((t) => [t._id.toString(), t.name])),
    staffNames: new Map(staff.map((s) => [s._id.toString(), s.name])),
  }
}

type LabelMaps = Awaited<ReturnType<typeof buildLabelMaps>>

function taskJson(task: TaskDocument, labels: LabelMaps, now = new Date()) {
  const row = taskRowOf(task)
  const checklist = (task.checklist ?? []).map((item) => ({
    id: (item as { _id?: Types.ObjectId })._id?.toString() ?? '',
    text: item.text,
    done: !!item.done,
    doneAt: item.doneAt ? new Date(item.doneAt).toISOString() : null,
  }))

  return {
    id: task._id.toString(),
    title: task.title,
    notes: task.notes ?? '',
    status: task.status,
    priority: task.priority,
    dueDate: task.dueDate ? task.dueDate.toISOString() : null,
    remindAt: task.remindAt ? task.remindAt.toISOString() : null,
    completedAt: task.completedAt ? task.completedAt.toISOString() : null,
    recurrence: task.recurrence,
    checklist,
    checklistProgress: checklistProgress(checklist),
    labels: task.labels ?? [],
    source: task.source,
    complaintId: id(task.complaint),
    propertyId: id(task.property),
    propertyName: task.property
      ? (labels.propertyNames.get(task.property.toString()) ?? '')
      : null,
    tenantId: id(task.tenant),
    tenantName: task.tenant ? (labels.tenantNames.get(task.tenant.toString()) ?? 'Tenant') : null,
    staffId: id(task.staff),
    staffName: task.staff ? (labels.staffNames.get(task.staff.toString()) ?? '') : null,
    sortOrder: task.sortOrder ?? 0,
    archivedAt: task.archivedAt ? task.archivedAt.toISOString() : null,
    /** Worked out server-side so every screen agrees on what "overdue" means. */
    dueState: dueState(row, now),
    reminderDue: reminderDue(row, now),
    isOpen: isOpen(row),
    /** A complaint's task cannot be deleted — it would return on the next sync. */
    deletable: task.source === 'manual',
    createdAt: task.createdAt?.toISOString() ?? null,
    updatedAt: task.updatedAt?.toISOString() ?? null,
  }
}

async function taskOrThrow(org: Types.ObjectId, taskId: string) {
  const task = await Task.findOne({ _id: taskId, org })
  if (!task) throw new HttpError(404, 'Task not found.')
  return task
}

/** Apply the shared create/update fields that both handlers accept. */
function applyFields(
  task: TaskDocument,
  input: {
    title?: string
    notes?: string
    priority?: TaskDocument['priority']
    dueDate?: Date | null
    remindAt?: Date | null
    recurrence?: TaskDocument['recurrence']
    labels?: string[]
    checklist?: { text: string; done?: boolean }[]
    propertyId?: string | null
    tenantId?: string | null
    staffId?: string | null
    sortOrder?: number
  }
) {
  if (input.title !== undefined) task.title = input.title
  if (input.notes !== undefined) task.notes = input.notes
  if (input.priority !== undefined) task.priority = input.priority
  if (input.dueDate !== undefined) task.dueDate = input.dueDate
  if (input.remindAt !== undefined) task.remindAt = input.remindAt
  if (input.recurrence !== undefined) task.recurrence = input.recurrence
  if (input.labels !== undefined) task.labels = input.labels
  if (input.propertyId !== undefined) task.property = toObjectId(input.propertyId)
  if (input.tenantId !== undefined) task.tenant = toObjectId(input.tenantId)
  if (input.staffId !== undefined) task.staff = toObjectId(input.staffId)
  if (input.sortOrder !== undefined) task.sortOrder = input.sortOrder
  if (input.checklist !== undefined) {
    task.set(
      'checklist',
      input.checklist.map((item) => ({
        text: item.text,
        done: !!item.done,
        doneAt: item.done ? new Date() : null,
      }))
    )
  }
}

/**
 * Move a task to a status, handling everything that follows from it.
 *
 * Completing a repeating task does not close it — it schedules the next one,
 * which is the whole point of marking something as repeating. Everything else
 * simply records when it was finished.
 */
function applyStatus(task: TaskDocument, status: TaskDocument['status'], now = new Date()) {
  if (status === 'done' && task.recurrence !== 'none') {
    const upcoming = nextDueDate(task.dueDate ?? null, task.recurrence, now)
    task.remindAt = nextRemindAt(task.remindAt ?? null, task.dueDate ?? null, upcoming)
    task.dueDate = upcoming
    task.status = 'todo'
    task.completedAt = null
    // A fresh round starts with its steps unticked.
    for (const item of task.checklist ?? []) {
      item.done = false
      item.doneAt = null
    }
    return { repeated: true, nextDueDate: upcoming }
  }

  task.status = status
  task.completedAt = status === 'done' ? now : null
  return { repeated: false, nextDueDate: null }
}

/* ================================== list ================================== */

/**
 * The working list, plus the counts the header shows.
 *
 * Complaints are turned into tasks before reading, so a problem a tenant
 * reported is on the owner's list the first time they open it — no separate
 * step to remember, and nothing lost for complaints raised before this existed.
 */
export async function listTasks(req: Request, res: Response) {
  const org = orgId(req)
  const query = taskQuerySchema.parse(req.query)

  try {
    await ensureTasksForComplaints(org)
  } catch (err) {
    // A sync problem must not take the whole list down.
    console.warn('Complaint-to-task sync skipped:', err)
  }

  const filter: Record<string, unknown> = { org }
  if (!query.includeArchived) filter.archivedAt = null
  if (query.status) filter.status = query.status
  if (query.priority) filter.priority = query.priority
  if (query.source) filter.source = query.source
  if (query.label) filter.labels = query.label.toLowerCase()
  if (query.propertyId) filter.property = new Types.ObjectId(query.propertyId)
  if (query.tenantId) filter.tenant = new Types.ObjectId(query.tenantId)
  if (query.staffId) filter.staff = new Types.ObjectId(query.staffId)
  if (query.search) {
    const safe = query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    filter.$or = [
      { title: { $regex: safe, $options: 'i' } },
      { notes: { $regex: safe, $options: 'i' } },
    ]
  }

  const [rows, labels] = await Promise.all([
    Task.find(filter).limit(500),
    buildLabelMaps(org),
  ])

  const now = new Date()
  // Counts describe the whole list, not the filtered view — the header should
  // not stop saying "3 overdue" because the owner searched for something else.
  const all = await Task.find({ org, archivedAt: null }).select(
    'status priority dueDate remindAt completedAt'
  )
  const counts = taskCounts(
    all.map((t) => ({ ...taskRowOf(t), completedAt: t.completedAt ?? null })),
    now
  )

  const inView = rows.filter((task) => {
    const row = taskRowOf(task)
    switch (query.view) {
      case 'open':
        return isOpen(row)
      case 'today':
        return isOpen(row) && (dueState(row, now) === 'today' || dueState(row, now) === 'overdue')
      case 'overdue':
        return isOpen(row) && dueState(row, now) === 'overdue'
      case 'done':
        return task.status === 'done'
      default:
        return true
    }
  })

  const ordered = orderTasks(inView, query.sort, now)

  res.json({
    counts,
    /** Every label in use, so the filter can offer them. */
    labels: [...new Set(rows.flatMap((t) => t.labels ?? []))].sort(),
    rows: ordered.map((task) => taskJson(task, labels, now)),
  })
}

function orderTasks(tasks: TaskDocument[], sort: string, now: Date): TaskDocument[] {
  switch (sort) {
    case 'due':
      return [...tasks].sort((a, b) => {
        const x = a.dueDate?.getTime() ?? Number.POSITIVE_INFINITY
        const y = b.dueDate?.getTime() ?? Number.POSITIVE_INFINITY
        return x - y
      })
    case 'created':
      return [...tasks].sort(
        (a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0)
      )
    case 'title':
      return [...tasks].sort((a, b) => a.title.localeCompare(b.title))
    case 'priority':
    case 'smart':
    default: {
      // sortTasks works on the reduced rows; map back to the documents.
      const byId = new Map(tasks.map((t) => [t._id.toString(), t]))
      return sortTasks(tasks.map(taskRowOf), now).map((row) => byId.get(row.id)!)
    }
  }
}

/* ================================= single ================================= */

export async function getTask(req: Request, res: Response) {
  const org = orgId(req)
  const task = await taskOrThrow(org, req.params.id)
  const labels = await buildLabelMaps(org)
  res.json(taskJson(task, labels))
}

export async function createTask(req: Request, res: Response) {
  const org = orgId(req)
  const input = createTaskSchema.parse(req.body)

  // New tasks go to the top of their band rather than the bottom of the list.
  const first = await Task.findOne({ org }).sort({ sortOrder: 1 }).select('sortOrder')
  const task = new Task({
    org,
    source: 'manual',
    status: input.status,
    sortOrder: (first?.sortOrder ?? 0) - 1,
    createdBy: new Types.ObjectId(req.auth!.sub),
  })
  applyFields(task, {
    ...input,
    dueDate: input.dueDate ?? null,
    remindAt: input.remindAt ?? null,
  })
  if (input.status === 'done') task.completedAt = new Date()
  await task.save()

  const labels = await buildLabelMaps(org)
  res.status(201).json(taskJson(task, labels))
}

export async function updateTask(req: Request, res: Response) {
  const org = orgId(req)
  const input = updateTaskSchema.parse(req.body)
  const task = await taskOrThrow(org, req.params.id)

  applyFields(task, input)

  let complaintMoved = null
  if (input.status !== undefined && input.status !== task.status) {
    applyStatus(task, input.status)
    complaintMoved = await syncComplaintFromTask(
      org,
      task._id,
      complaintStatusForTask(input.status)
    )
  }

  await task.save()
  const labels = await buildLabelMaps(org)
  res.json({ ...taskJson(task, labels), complaintMoved })
}

/**
 * Tick a task off, or put it back on the list.
 *
 * The linked complaint moves with it unless the owner says otherwise, and the
 * response says what happened so the UI can tell them rather than changing a
 * tenant-facing record silently.
 */
export async function setTaskStatus(req: Request, res: Response) {
  const org = orgId(req)
  const input = setTaskStatusSchema.parse(req.body)
  const task = await taskOrThrow(org, req.params.id)

  const outcome = applyStatus(task, input.status)
  await task.save()

  const complaintMoved = input.syncComplaint
    ? await syncComplaintFromTask(org, task._id, complaintStatusForTask(input.status))
    : null

  const labels = await buildLabelMaps(org)
  res.json({
    ...taskJson(task, labels),
    /** Set when a repeating task rolled forward instead of closing. */
    repeated: outcome.repeated,
    nextDueDate: outcome.nextDueDate ? outcome.nextDueDate.toISOString() : null,
    complaintMoved,
  })
}

/** Push a reminder out — "not now, remind me tomorrow". */
export async function snoozeTask(req: Request, res: Response) {
  const org = orgId(req)
  const input = snoozeTaskSchema.parse(req.body)
  const task = await taskOrThrow(org, req.params.id)

  if (input.remindAt) {
    task.remindAt = input.remindAt
  } else {
    // Count from now, not from the old reminder, so snoozing something long
    // overdue actually buys the owner the day they asked for.
    const from = new Date()
    from.setDate(from.getDate() + input.days)
    task.remindAt = from
  }
  await task.save()

  const labels = await buildLabelMaps(org)
  res.json(taskJson(task, labels))
}

/**
 * Delete a task the owner wrote. A complaint's task is cancelled instead — the
 * complaint still exists, so deleting its task would only bring it back.
 */
export async function deleteTask(req: Request, res: Response) {
  const org = orgId(req)
  const task = await taskOrThrow(org, req.params.id)

  if (task.source === 'complaint') {
    throw new HttpError(
      409,
      'This came from a tenant complaint. Cancel or archive it instead — deleting it would bring it back.'
    )
  }

  await task.deleteOne()
  res.status(204).end()
}

/* ================================ checklist =============================== */

export async function addChecklistItem(req: Request, res: Response) {
  const org = orgId(req)
  const input = addChecklistItemSchema.parse(req.body)
  const task = await taskOrThrow(org, req.params.id)

  if ((task.checklist?.length ?? 0) >= 50) {
    throw new HttpError(409, 'That is as many steps as one task can hold.')
  }
  task.checklist.push({ text: input.text, done: false, doneAt: null })
  await task.save()

  const labels = await buildLabelMaps(org)
  res.status(201).json(taskJson(task, labels))
}

export async function toggleChecklistItem(req: Request, res: Response) {
  const org = orgId(req)
  const input = toggleChecklistItemSchema.parse(req.body)
  const task = await taskOrThrow(org, req.params.id)

  const item = task.checklist.find(
    (entry) => (entry as { _id?: Types.ObjectId })._id?.toString() === req.params.itemId
  )
  if (!item) throw new HttpError(404, 'Step not found.')

  item.done = input.done
  item.doneAt = input.done ? new Date() : null
  await task.save()

  const labels = await buildLabelMaps(org)
  res.json(taskJson(task, labels))
}

export async function deleteChecklistItem(req: Request, res: Response) {
  const org = orgId(req)
  const task = await taskOrThrow(org, req.params.id)

  const before = task.checklist.length
  task.set(
    'checklist',
    task.checklist.filter(
      (entry) => (entry as { _id?: Types.ObjectId })._id?.toString() !== req.params.itemId
    )
  )
  if (task.checklist.length === before) throw new HttpError(404, 'Step not found.')
  await task.save()

  const labels = await buildLabelMaps(org)
  res.json(taskJson(task, labels))
}

/* ============================== bulk actions ============================== */

/** Reorder the list — the owner's own priority, kept across sessions. */
export async function reorderTasks(req: Request, res: Response) {
  const org = orgId(req)
  const { ids } = reorderTasksSchema.parse(req.body)

  await Task.bulkWrite(
    ids.map((taskId, index) => ({
      updateOne: {
        filter: { _id: new Types.ObjectId(taskId), org },
        update: { $set: { sortOrder: index } },
      },
    }))
  )
  res.json({ ok: true, reordered: ids.length })
}

/**
 * Act on several tasks at once — clearing away a finished week, mostly.
 *
 * Delete only ever touches the owner's own tasks; complaint-sourced ones in the
 * selection are archived instead, and the count says how many.
 */
export async function bulkUpdateTasks(req: Request, res: Response) {
  const org = orgId(req)
  const { ids, action } = bulkTaskSchema.parse(req.body)
  const objectIds = ids.map((taskId) => new Types.ObjectId(taskId))
  const now = new Date()

  if (action === 'delete') {
    const deleted = await Task.deleteMany({ _id: { $in: objectIds }, org, source: 'manual' })
    const archived = await Task.updateMany(
      { _id: { $in: objectIds }, org, source: 'complaint' },
      { $set: { archivedAt: now } }
    )
    return res.json({
      ok: true,
      deleted: deleted.deletedCount ?? 0,
      archived: archived.modifiedCount ?? 0,
    })
  }

  const update =
    action === 'complete'
      ? { status: 'done' as const, completedAt: now }
      : action === 'reopen'
        ? { status: 'todo' as const, completedAt: null }
        : action === 'archive'
          ? { archivedAt: now }
          : { archivedAt: null }

  // Repeating tasks are left out of a bulk complete: rolling several of them
  // forward at once, silently, is not what "tick these off" means.
  const filter: Record<string, unknown> = { _id: { $in: objectIds }, org }
  if (action === 'complete') filter.recurrence = 'none'

  const result = await Task.updateMany(filter, { $set: update })

  if (action === 'complete' || action === 'reopen') {
    const nextStatus = action === 'complete' ? 'resolved' : 'open'
    const linked = await Task.find({ _id: { $in: objectIds }, org, complaint: { $ne: null } })
    for (const task of linked) await syncComplaintFromTask(org, task._id, nextStatus)
  }

  res.json({ ok: true, updated: result.modifiedCount ?? 0 })
}
