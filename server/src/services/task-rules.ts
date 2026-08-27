/**
 * The rules a to-do list runs on.
 *
 * Pure functions: no database, no Express, no React. When something is due,
 * whether a reminder should be showing, where a task belongs in the list, and
 * what a tenant's complaint turns into — all worked out here and nowhere else,
 * so the API and the tests agree by construction.
 */

export type TaskStatus = 'todo' | 'in-progress' | 'done' | 'cancelled'
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent'
export type TaskRecurrence =
  | 'none'
  | 'daily'
  | 'weekly'
  | 'fortnightly'
  | 'monthly'
  | 'quarterly'
  | 'yearly'

export type ComplaintPriority = 'low' | 'medium' | 'high' | 'urgent'
export type ComplaintStatus = 'open' | 'in-progress' | 'resolved' | 'closed'

/** Where a task stands against today's date. */
export type DueState = 'none' | 'later' | 'tomorrow' | 'today' | 'overdue'

/** A task reduced to what the rules need. */
export interface TaskRow {
  id: string
  status: TaskStatus
  priority: TaskPriority
  dueDate: Date | null
  remindAt: Date | null
  sortOrder?: number
  createdAt?: Date
}

export interface ChecklistItem {
  text: string
  done: boolean
}

/* -------------------------------- open/shut ------------------------------- */

/** A task still asking for attention. */
export const isOpen = (task: Pick<TaskRow, 'status'>) =>
  task.status === 'todo' || task.status === 'in-progress'

/** A task nobody has to look at again. */
export const isClosed = (task: Pick<TaskRow, 'status'>) => !isOpen(task)

/* ---------------------------------- dates --------------------------------- */

/** Midnight at the start of the given day, in local time — the app's timezone. */
export function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

/** Whole days from `now` to `date`; negative when it has already passed. */
export function daysBetween(now: Date, date: Date) {
  return Math.round((startOfDay(date).getTime() - startOfDay(now).getTime()) / 86_400_000)
}

/**
 * Where a task sits relative to today.
 *
 * Compared by whole days rather than by the exact instant: a task due "today"
 * is not overdue at one minute past midnight, which is what anyone reading the
 * list would expect. A finished task is never overdue, however late it was.
 */
export function dueState(task: TaskRow, now: Date = new Date()): DueState {
  if (!task.dueDate || isClosed(task)) return 'none'
  const days = daysBetween(now, task.dueDate)
  if (days < 0) return 'overdue'
  if (days === 0) return 'today'
  if (days === 1) return 'tomorrow'
  return 'later'
}

/**
 * Whether the reminder on this task should be showing.
 *
 * Reminders only ever fire for open tasks — being reminded about something
 * already dealt with is noise, not help.
 */
export function reminderDue(task: TaskRow, now: Date = new Date()) {
  if (!task.remindAt || isClosed(task)) return false
  return task.remindAt.getTime() <= now.getTime()
}

/** Anything the owner should be told about right now. */
export function needsAttention(task: TaskRow, now: Date = new Date()) {
  const state = dueState(task, now)
  return state === 'overdue' || state === 'today' || reminderDue(task, now)
}

const RECURRENCE_STEP: Record<Exclude<TaskRecurrence, 'none'>, { days?: number; months?: number }> =
  {
    daily: { days: 1 },
    weekly: { days: 7 },
    fortnightly: { days: 14 },
    monthly: { months: 1 },
    quarterly: { months: 3 },
    yearly: { months: 12 },
  }

/**
 * When a repeating task comes back round.
 *
 * Counted from the date it was due, not the date it was ticked off, so a weekly
 * job done two days late is still due on its usual day next week rather than
 * drifting further every time. If it is so overdue that the next date is still
 * in the past, it rolls forward until it is not.
 */
export function nextDueDate(
  dueDate: Date | null,
  recurrence: TaskRecurrence,
  now: Date = new Date()
): Date | null {
  if (recurrence === 'none') return null
  const step = RECURRENCE_STEP[recurrence]
  const from = dueDate ?? now

  let next = advance(from, step)
  // Guard the loop as well as the condition: a corrupt step would otherwise spin.
  for (let i = 0; i < 500 && startOfDay(next) <= startOfDay(now); i++) {
    next = advance(next, step)
  }
  return next
}

function advance(from: Date, step: { days?: number; months?: number }) {
  const next = new Date(from)
  if (step.days) next.setDate(next.getDate() + step.days)
  if (step.months) next.setMonth(next.getMonth() + step.months)
  return next
}

/** Shift a reminder by the same gap it had from the old due date. */
export function nextRemindAt(
  remindAt: Date | null,
  oldDue: Date | null,
  newDue: Date | null
): Date | null {
  if (!remindAt || !oldDue || !newDue) return null
  const gap = oldDue.getTime() - remindAt.getTime()
  return new Date(newDue.getTime() - gap)
}

/* --------------------------------- ordering ------------------------------- */

const PRIORITY_RANK: Record<TaskPriority, number> = { urgent: 0, high: 1, medium: 2, low: 3 }

/**
 * The order the list reads in: what is late first, then what is most important,
 * then what is due soonest. Undated tasks sink below dated ones — a job with a
 * deadline is the one at risk of being missed.
 *
 * `sortOrder` breaks ties, so a task the owner has deliberately pinned stays
 * where they put it among its equals.
 */
export function compareTasks(a: TaskRow, b: TaskRow, now: Date = new Date()): number {
  const lateA = dueState(a, now) === 'overdue' ? 0 : 1
  const lateB = dueState(b, now) === 'overdue' ? 0 : 1
  if (lateA !== lateB) return lateA - lateB

  const priority = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]
  if (priority !== 0) return priority

  const dueA = a.dueDate ? a.dueDate.getTime() : Number.POSITIVE_INFINITY
  const dueB = b.dueDate ? b.dueDate.getTime() : Number.POSITIVE_INFINITY
  if (dueA !== dueB) return dueA - dueB

  const order = (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
  if (order !== 0) return order

  return (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0)
}

/** Sort a copy, leaving the caller's array alone. */
export function sortTasks<T extends TaskRow>(tasks: T[], now: Date = new Date()): T[] {
  return [...tasks].sort((a, b) => compareTasks(a, b, now))
}

/* -------------------------------- checklist ------------------------------- */

/** How far through a task's steps the owner is. */
export function checklistProgress(items: ChecklistItem[]) {
  const total = items.length
  const done = items.filter((i) => i.done).length
  return { done, total, percent: total ? Math.round((done / total) * 100) : 0 }
}

/** Every step ticked, on a task that actually has steps. */
export const checklistComplete = (items: ChecklistItem[]) =>
  items.length > 0 && items.every((i) => i.done)

/* --------------------------------- counters ------------------------------- */

export interface TaskCounts {
  open: number
  overdue: number
  dueToday: number
  reminders: number
  done: number
  /** Finished today — what the owner has to show for the day. */
  doneToday: number
}

export function taskCounts(tasks: (TaskRow & { completedAt?: Date | null })[], now = new Date()) {
  const counts: TaskCounts = { open: 0, overdue: 0, dueToday: 0, reminders: 0, done: 0, doneToday: 0 }
  for (const task of tasks) {
    if (isOpen(task)) {
      counts.open += 1
      const state = dueState(task, now)
      if (state === 'overdue') counts.overdue += 1
      if (state === 'today') counts.dueToday += 1
      if (reminderDue(task, now)) counts.reminders += 1
      continue
    }
    if (task.status !== 'done') continue
    counts.done += 1
    if (task.completedAt && daysBetween(now, task.completedAt) === 0) counts.doneToday += 1
  }
  return counts
}

/* ---------------------- complaints becoming to-dos ------------------------ */

/**
 * How long the owner gives themselves to deal with a reported problem.
 *
 * A tenant with no water cannot wait a fortnight, and a scuffed wall does not
 * need seeing to today. These are only starting points — the owner can move any
 * due date afterwards.
 */
const RESPONSE_DAYS: Record<ComplaintPriority, number> = {
  urgent: 0,
  high: 2,
  medium: 7,
  low: 14,
}

export interface ComplaintLike {
  id: string
  title: string
  category: string
  priority: ComplaintPriority
  status: ComplaintStatus
  description: string
  location: string
  referenceNo: string
  raisedAt: Date
  tenantName?: string
}

/** A complaint is settled once it is resolved or closed. */
export const complaintIsSettled = (status: ComplaintStatus) =>
  status === 'resolved' || status === 'closed'

/**
 * The to-do a tenant's complaint becomes.
 *
 * The task carries the complaint's own words rather than a summary, so the
 * owner working from the list has everything they need without opening
 * Complaints — the location and reference number included, because those are
 * what turn "leaking tap" into something actionable.
 */
export function taskFromComplaint(complaint: ComplaintLike) {
  const due = new Date(complaint.raisedAt)
  due.setDate(due.getDate() + RESPONSE_DAYS[complaint.priority])

  const notes = [
    complaint.description,
    '',
    `Location: ${complaint.location}`,
    `Reported: ${complaint.referenceNo}${complaint.tenantName ? ` by ${complaint.tenantName}` : ''}`,
  ].join('\n')

  return {
    title: complaint.title,
    notes,
    priority: complaint.priority,
    dueDate: startOfDay(due),
    /** Urgent problems nag from the moment they are reported. */
    remindAt: complaint.priority === 'urgent' ? complaint.raisedAt : null,
    status: (complaintIsSettled(complaint.status) ? 'done' : 'todo') as TaskStatus,
  }
}

/**
 * What a complaint's status means for its task, and the other way round.
 *
 * The two are one job seen from two screens, so they are kept in step: settling
 * the complaint ticks the task off, and ticking the task off settles the
 * complaint. Anything else leaves an owner who works from their to-do list with
 * a Complaints page full of problems they have already fixed.
 */
export function taskStatusForComplaint(status: ComplaintStatus): TaskStatus {
  if (complaintIsSettled(status)) return 'done'
  return status === 'in-progress' ? 'in-progress' : 'todo'
}

export function complaintStatusForTask(status: TaskStatus): ComplaintStatus {
  switch (status) {
    case 'done':
      return 'resolved'
    case 'in-progress':
      return 'in-progress'
    case 'cancelled':
      return 'closed'
    default:
      return 'open'
  }
}
