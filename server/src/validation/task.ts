import { z } from 'zod'

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier')
const optionalId = objectId.nullable().optional()

const priority = z.enum(['low', 'medium', 'high', 'urgent'])
const status = z.enum(['todo', 'in-progress', 'done', 'cancelled'])
const recurrence = z.enum([
  'none',
  'daily',
  'weekly',
  'fortnightly',
  'monthly',
  'quarterly',
  'yearly',
])

/** Tags the owner invents. Trimmed, de-duplicated and capped so the UI holds. */
const labels = z
  .array(z.string().trim().min(1).max(24))
  .max(8)
  .optional()
  .transform((list) => (list ? [...new Set(list.map((l) => l.toLowerCase()))] : undefined))

const checklist = z
  .array(
    z.object({
      text: z.string().trim().min(1, 'Write the step').max(200),
      done: z.boolean().optional().default(false),
    })
  )
  .max(50, 'That is a lot of steps — consider splitting the task up')
  .optional()

export const createTaskSchema = z.object({
  title: z.string().trim().min(2, 'Give the task a name').max(160),
  notes: z.string().trim().max(4000).optional().default(''),
  priority: priority.optional().default('medium'),
  status: status.optional().default('todo'),
  dueDate: z.coerce.date().nullable().optional(),
  remindAt: z.coerce.date().nullable().optional(),
  recurrence: recurrence.optional().default('none'),
  labels,
  checklist,
  propertyId: optionalId,
  tenantId: optionalId,
  staffId: optionalId,
})

export const updateTaskSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  notes: z.string().trim().max(4000).optional(),
  priority: priority.optional(),
  status: status.optional(),
  dueDate: z.coerce.date().nullable().optional(),
  remindAt: z.coerce.date().nullable().optional(),
  recurrence: recurrence.optional(),
  labels,
  checklist,
  propertyId: optionalId,
  tenantId: optionalId,
  staffId: optionalId,
  sortOrder: z.coerce.number().int().min(-9999).max(9999).optional(),
})

/** Ticking a task off, or putting it back on the list. */
export const setTaskStatusSchema = z.object({
  status,
  /**
   * Whether to move the linked complaint with it. Defaults to true — the task
   * and the complaint are one job, and the owner is told what else changed.
   */
  syncComplaint: z.coerce.boolean().optional().default(true),
})

export const addChecklistItemSchema = z.object({
  text: z.string().trim().min(1, 'Write the step').max(200),
})

export const toggleChecklistItemSchema = z.object({
  done: z.boolean(),
})

/** Push a reminder out without touching anything else. */
export const snoozeTaskSchema = z.object({
  /** Whole days to push the reminder back by. */
  days: z.coerce.number().int().min(1).max(365).optional().default(1),
  /** Or an exact moment, which wins when both are given. */
  remindAt: z.coerce.date().optional(),
})

export const taskQuerySchema = z.object({
  /** 'open' is the working list; 'all' includes finished and cancelled. */
  view: z.enum(['open', 'today', 'overdue', 'done', 'all']).optional().default('open'),
  status: status.optional(),
  priority: priority.optional(),
  source: z.enum(['manual', 'complaint']).optional(),
  label: z.string().trim().max(24).optional(),
  propertyId: objectId.optional(),
  tenantId: objectId.optional(),
  staffId: objectId.optional(),
  search: z.string().trim().max(120).optional(),
  /** Archived tasks are out of the way unless asked for. */
  includeArchived: z.coerce.boolean().optional().default(false),
  sort: z.enum(['smart', 'due', 'created', 'priority', 'title']).optional().default('smart'),
})

export const reorderTasksSchema = z.object({
  /** Task ids in the order they should appear, top first. */
  ids: z.array(objectId).min(1).max(200),
})

export const bulkTaskSchema = z.object({
  ids: z.array(objectId).min(1).max(200),
  action: z.enum(['complete', 'reopen', 'archive', 'unarchive', 'delete']),
})
