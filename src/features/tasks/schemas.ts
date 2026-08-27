import { z } from 'zod'

export const taskSchema = z.object({
  title: z.string().trim().min(2, 'Give the task a name').max(160),
  notes: z.string().trim().max(4000).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']),
  dueDate: z.string().optional(),
  /** A date input; paired with `remindTime` to make a moment. */
  remindDate: z.string().optional(),
  remindTime: z.string().optional(),
  recurrence: z.enum([
    'none',
    'daily',
    'weekly',
    'fortnightly',
    'monthly',
    'quarterly',
    'yearly',
  ]),
  propertyId: z.string().optional(),
  tenantId: z.string().optional(),
  staffId: z.string().optional(),
})
export type TaskInput = z.infer<typeof taskSchema>

/**
 * Combine the reminder's date and time into one moment.
 *
 * A date on its own means nine in the morning — being reminded at midnight,
 * when nobody is looking, is the same as not being reminded at all.
 */
export function toRemindAt(date?: string, time?: string): string | null {
  if (!date) return null
  const [year, month, day] = date.split('-').map(Number)
  if (!year || !month || !day) return null
  const [hour, minute] = (time || '09:00').split(':').map(Number)
  return new Date(year, month - 1, day, hour || 0, minute || 0).toISOString()
}

/** Split a stored reminder back into the two inputs the form shows. */
export function fromRemindAt(iso: string | null) {
  if (!iso) return { remindDate: '', remindTime: '09:00' }
  const at = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return {
    remindDate: `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`,
    remindTime: `${pad(at.getHours())}:${pad(at.getMinutes())}`,
  }
}
