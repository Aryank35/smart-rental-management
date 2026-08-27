/**
 * The owner's to-do list — their own tasks, plus the ones tenants' complaints
 * raise automatically.
 *
 * Whether something is overdue, and where it sits in the list, is decided on
 * the server (services/task-rules.ts) and rendered as sent. Nothing in the UI
 * re-derives it, so the list, the counts and the notification bell can never
 * disagree about what is late.
 */

export type TaskStatus = 'todo' | 'in-progress' | 'done' | 'cancelled'
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent'
export type TaskSource = 'manual' | 'complaint'
export type TaskRecurrence =
  | 'none'
  | 'daily'
  | 'weekly'
  | 'fortnightly'
  | 'monthly'
  | 'quarterly'
  | 'yearly'

/** Where a task stands against today's date. */
export type DueState = 'none' | 'later' | 'tomorrow' | 'today' | 'overdue'

/** Which slice of the list is on screen. */
export type TaskView = 'open' | 'today' | 'overdue' | 'done' | 'all'
export type TaskSort = 'smart' | 'due' | 'created' | 'priority' | 'title'

export interface ChecklistItem {
  id: string
  text: string
  done: boolean
  doneAt: string | null
}

export interface ChecklistProgress {
  done: number
  total: number
  percent: number
}

export interface Task {
  id: string
  title: string
  notes: string
  status: TaskStatus
  priority: TaskPriority
  dueDate: string | null
  remindAt: string | null
  completedAt: string | null
  recurrence: TaskRecurrence
  checklist: ChecklistItem[]
  checklistProgress: ChecklistProgress
  labels: string[]
  source: TaskSource
  /** The complaint this task tracks, when it came from one. */
  complaintId: string | null
  propertyId: string | null
  propertyName: string | null
  tenantId: string | null
  tenantName: string | null
  staffId: string | null
  staffName: string | null
  sortOrder: number
  archivedAt: string | null
  dueState: DueState
  reminderDue: boolean
  isOpen: boolean
  /** False for complaint-sourced tasks — they are cancelled, not deleted. */
  deletable: boolean
  createdAt: string | null
  updatedAt: string | null
}

export interface TaskCounts {
  open: number
  overdue: number
  dueToday: number
  reminders: number
  done: number
  /** Finished today — what the owner has to show for the day. */
  doneToday: number
}

export interface TaskList {
  counts: TaskCounts
  /** Every label in use, so the filter can offer them. */
  labels: string[]
  rows: Task[]
}

/** What else moved when a task's status changed. */
export interface ComplaintMoved {
  complaintId: string
  status: 'open' | 'in-progress' | 'resolved' | 'closed'
  title: string
}

export interface TaskStatusResult extends Task {
  /** Set when a repeating task rolled forward instead of closing. */
  repeated: boolean
  nextDueDate: string | null
  complaintMoved: ComplaintMoved | null
}
