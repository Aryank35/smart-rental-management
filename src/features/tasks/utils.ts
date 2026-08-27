import type { BadgeProps } from '@/components/ui/badge'
import type { DueState, TaskPriority, TaskRecurrence, TaskStatus, TaskView } from './types'

/* --------------------------------- labels --------------------------------- */

export const priorityLabels: Record<TaskPriority, string> = {
  urgent: 'Urgent',
  high: 'High',
  medium: 'Normal',
  low: 'Low',
}

export const statusLabels: Record<TaskStatus, string> = {
  todo: 'To do',
  'in-progress': 'Doing',
  done: 'Done',
  cancelled: 'Dropped',
}

export const recurrenceLabels: Record<TaskRecurrence, string> = {
  none: 'One-off',
  daily: 'Every day',
  weekly: 'Every week',
  fortnightly: 'Every 2 weeks',
  monthly: 'Every month',
  quarterly: 'Every 3 months',
  yearly: 'Every year',
}

export const viewLabels: Record<TaskView, string> = {
  open: 'To do',
  today: 'Today',
  overdue: 'Late',
  done: 'Done',
  all: 'Everything',
}

/* --------------------------------- badges --------------------------------- */

export function priorityBadge(priority: TaskPriority): {
  variant: BadgeProps['variant']
  label: string
} {
  switch (priority) {
    case 'urgent':
      return { variant: 'destructive', label: 'Urgent' }
    case 'high':
      return { variant: 'warning', label: 'High' }
    case 'medium':
      return { variant: 'secondary', label: 'Normal' }
    case 'low':
      return { variant: 'outline', label: 'Low' }
  }
}

export function statusBadge(status: TaskStatus): {
  variant: BadgeProps['variant']
  label: string
} {
  switch (status) {
    case 'todo':
      return { variant: 'secondary', label: 'To do' }
    case 'in-progress':
      return { variant: 'info', label: 'Doing' }
    case 'done':
      return { variant: 'success', label: 'Done' }
    case 'cancelled':
      return { variant: 'outline', label: 'Dropped' }
  }
}

/**
 * How a due date reads on the card.
 *
 * Only lateness and today are coloured — everything else is quiet, so the two
 * things that actually need doing are the two things that stand out.
 */
export function dueLabel(state: DueState, dueDate: string | null) {
  switch (state) {
    case 'overdue': {
      const days = daysLate(dueDate)
      return {
        text: days === 1 ? '1 day late' : `${days} days late`,
        className: 'text-destructive font-medium',
      }
    }
    case 'today':
      return { text: 'Due today', className: 'text-warning font-medium' }
    case 'tomorrow':
      return { text: 'Due tomorrow', className: 'text-muted-foreground' }
    case 'later':
      return { text: dueDate ? `Due ${shortDate(dueDate)}` : '', className: 'text-muted-foreground' }
    default:
      return { text: '', className: 'text-muted-foreground' }
  }
}

function daysLate(dueDate: string | null) {
  if (!dueDate) return 0
  const due = new Date(dueDate)
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  due.setHours(0, 0, 0, 0)
  return Math.max(Math.round((start.getTime() - due.getTime()) / 86_400_000), 1)
}

/** "12 Sep" — the year is only worth showing when it is not this one. */
export function shortDate(value: string) {
  const date = new Date(value)
  const sameYear = date.getFullYear() === new Date().getFullYear()
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  }).format(date)
}

/** "12 Sep, 9:00 am" — for a reminder, where the time is the point. */
export function dateTimeLabel(value: string) {
  const date = new Date(value)
  return `${shortDate(value)}, ${new Intl.DateTimeFormat('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date)}`
}

/** Today as "YYYY-MM-DD", for a date input's value. */
export function todayInput() {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** `offset` days from today as "YYYY-MM-DD" — the quick due-date buttons. */
export function dayOffsetInput(offset: number) {
  const date = new Date()
  date.setDate(date.getDate() + offset)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** An ISO date trimmed to what a date input accepts. */
export const dateInputValue = (iso: string | null) => (iso ? iso.slice(0, 10) : '')
