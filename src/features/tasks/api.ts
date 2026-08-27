import { api } from '@/lib/api-client'
import type {
  Task,
  TaskList,
  TaskPriority,
  TaskRecurrence,
  TaskSort,
  TaskStatus,
  TaskStatusResult,
  TaskView,
} from './types'

export interface TaskFilters {
  view?: TaskView
  status?: TaskStatus
  priority?: TaskPriority
  source?: 'manual' | 'complaint'
  label?: string
  propertyId?: string
  tenantId?: string
  staffId?: string
  search?: string
  includeArchived?: boolean
  sort?: TaskSort
}

/** Drop blanks so an untouched filter never narrows the query. */
export function taskQueryString(filters: TaskFilters) {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === null || value === '' || value === false) continue
    search.set(key, String(value))
  }
  return search.toString()
}

export const getTasks = (filters: TaskFilters = {}) => {
  const qs = taskQueryString(filters)
  return api.get<TaskList>(`/admin/tasks${qs ? `?${qs}` : ''}`)
}

export const getTask = (id: string) => api.get<Task>(`/admin/tasks/${id}`)

export interface TaskPayload {
  title: string
  notes?: string
  priority?: TaskPriority
  status?: TaskStatus
  dueDate?: string | null
  remindAt?: string | null
  recurrence?: TaskRecurrence
  labels?: string[]
  checklist?: { text: string; done?: boolean }[]
  propertyId?: string | null
  tenantId?: string | null
  staffId?: string | null
}

export const createTask = (input: TaskPayload) => api.post<Task>('/admin/tasks', input)

export const updateTask = (id: string, input: Partial<TaskPayload> & { sortOrder?: number }) =>
  api.patch<Task & { complaintMoved: TaskStatusResult['complaintMoved'] }>(
    `/admin/tasks/${id}`,
    input
  )

/**
 * Tick a task off or put it back on the list.
 *
 * `syncComplaint` defaults to true on the server: the task and the complaint it
 * came from are one job, and the response says what else moved.
 */
export const setTaskStatus = (id: string, status: TaskStatus, syncComplaint = true) =>
  api.post<TaskStatusResult>(`/admin/tasks/${id}/status`, { status, syncComplaint })

/** "Not now — remind me in a day or two." */
export const snoozeTask = (id: string, input: { days?: number; remindAt?: string }) =>
  api.post<Task>(`/admin/tasks/${id}/snooze`, input)

export const deleteTask = (id: string) => api.delete<void>(`/admin/tasks/${id}`)

/* -------------------------------- checklist ------------------------------- */

export const addChecklistItem = (id: string, text: string) =>
  api.post<Task>(`/admin/tasks/${id}/checklist`, { text })

export const toggleChecklistItem = (id: string, itemId: string, done: boolean) =>
  api.patch<Task>(`/admin/tasks/${id}/checklist/${itemId}`, { done })

export const deleteChecklistItem = (id: string, itemId: string) =>
  api.delete<Task>(`/admin/tasks/${id}/checklist/${itemId}`)

/* ------------------------------ bulk actions ------------------------------ */

/** Task ids in the order they should appear, top first. */
export const reorderTasks = (ids: string[]) =>
  api.post<{ ok: true; reordered: number }>('/admin/tasks/reorder', { ids })

export type BulkAction = 'complete' | 'reopen' | 'archive' | 'unarchive' | 'delete'

export const bulkUpdateTasks = (ids: string[], action: BulkAction) =>
  api.post<{ ok: true; updated?: number; deleted?: number; archived?: number }>(
    '/admin/tasks/bulk',
    { ids, action }
  )
