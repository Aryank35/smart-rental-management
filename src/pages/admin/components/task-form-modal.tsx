import { useEffect, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { Plus, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { FormField } from '@/components/ui/form-field'
import { Input } from '@/components/ui/input'
import {
  Modal,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from '@/components/ui/modal'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useProperties, useStaff, useTenantOptions } from '@/features/admin/queries'
import { createTask, updateTask, type TaskPayload } from '@/features/tasks/api'
import { useRefreshTasks } from '@/features/tasks/queries'
import { fromRemindAt, taskSchema, toRemindAt, type TaskInput } from '@/features/tasks/schemas'
import type { Task, TaskPriority, TaskRecurrence } from '@/features/tasks/types'
import {
  dateInputValue,
  dayOffsetInput,
  priorityLabels,
  recurrenceLabels,
} from '@/features/tasks/utils'
import { toast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'

const NOBODY = 'none'

/** The one-tap due dates that cover most of what anyone actually picks. */
const QUICK_DUE: [string, number][] = [
  ['Today', 0],
  ['Tomorrow', 1],
  ['Next week', 7],
]

/**
 * Write a task down, or change one already on the list.
 *
 * A complaint's task can be edited like any other — the owner may want their
 * own due date or steps on it — but its title and notes carry the tenant's
 * words, so the form says where it came from rather than letting them be
 * changed by accident.
 */
export function TaskFormModal({
  open,
  onOpenChange,
  editing,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  editing?: Task | null
}) {
  const properties = useProperties()
  const tenants = useTenantOptions()
  const staff = useStaff()
  const refresh = useRefreshTasks()

  const [labels, setLabels] = useState<string[]>([])
  const [labelDraft, setLabelDraft] = useState('')
  const [steps, setSteps] = useState<{ text: string; done: boolean }[]>([])
  const [stepDraft, setStepDraft] = useState('')

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<TaskInput>({
    resolver: zodResolver(taskSchema),
    defaultValues: {
      title: '',
      notes: '',
      priority: 'medium',
      dueDate: '',
      remindDate: '',
      remindTime: '09:00',
      recurrence: 'none',
      propertyId: '',
      tenantId: '',
      staffId: '',
    },
  })

  useEffect(() => {
    if (!open) return
    const remind = fromRemindAt(editing?.remindAt ?? null)
    reset({
      title: editing?.title ?? '',
      notes: editing?.notes ?? '',
      priority: editing?.priority ?? 'medium',
      dueDate: dateInputValue(editing?.dueDate ?? null),
      remindDate: remind.remindDate,
      remindTime: remind.remindTime,
      recurrence: editing?.recurrence ?? 'none',
      propertyId: editing?.propertyId ?? '',
      tenantId: editing?.tenantId ?? '',
      staffId: editing?.staffId ?? '',
    })
    setLabels(editing?.labels ?? [])
    setSteps((editing?.checklist ?? []).map((s) => ({ text: s.text, done: s.done })))
    setLabelDraft('')
    setStepDraft('')
  }, [open, editing, reset])

  const addLabel = () => {
    const value = labelDraft.trim().toLowerCase()
    if (!value || labels.includes(value) || labels.length >= 8) {
      setLabelDraft('')
      return
    }
    setLabels((prev) => [...prev, value])
    setLabelDraft('')
  }

  const addStep = () => {
    const value = stepDraft.trim()
    if (!value || steps.length >= 50) return
    setSteps((prev) => [...prev, { text: value, done: false }])
    setStepDraft('')
  }

  const mutation = useMutation({
    mutationFn: (input: TaskInput) => {
      const payload: TaskPayload = {
        title: input.title,
        notes: input.notes ?? '',
        priority: input.priority,
        dueDate: input.dueDate || null,
        remindAt: toRemindAt(input.remindDate, input.remindTime),
        recurrence: input.recurrence,
        labels,
        checklist: steps,
        propertyId: input.propertyId || null,
        tenantId: input.tenantId || null,
        staffId: input.staffId || null,
      }
      if (editing) return updateTask(editing.id, payload)
      return createTask(payload)
    },
    onSuccess: () => {
      refresh()
      toast.success(editing ? 'Task updated.' : 'Added to your list.')
      onOpenChange(false)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const dueDate = watch('dueDate')
  const fromComplaint = editing?.source === 'complaint'

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent className="max-h-[92vh] overflow-y-auto">
        <ModalHeader>
          <ModalTitle>{editing ? 'Edit task' : 'New task'}</ModalTitle>
          <ModalDescription>
            {fromComplaint
              ? 'This came from a tenant complaint. Ticking it off will resolve the complaint too.'
              : 'Something to do, or just something worth writing down for later.'}
          </ModalDescription>
        </ModalHeader>

        <form className="space-y-4" onSubmit={handleSubmit((v) => mutation.mutate(v))} noValidate>
          <FormField label="What needs doing" htmlFor="title" required error={errors.title?.message}>
            <Input
              id="title"
              placeholder="Service the water pump"
              error={!!errors.title}
              {...register('title')}
            />
          </FormField>

          <FormField
            label="Notes"
            htmlFor="notes"
            hint="Anything you want to remember when you come back to this."
            error={errors.notes?.message}
          >
            <Textarea
              id="notes"
              rows={3}
              placeholder="Ask the electrician about the meter box while he's here."
              {...register('notes')}
            />
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="How important">
              <Select
                value={watch('priority')}
                onValueChange={(v) => setValue('priority', v as TaskPriority)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(priorityLabels) as TaskPriority[]).map((p) => (
                    <SelectItem key={p} value={p}>
                      {priorityLabels[p]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <FormField label="Repeats" hint="A repeating task comes back when you tick it off.">
              <Select
                value={watch('recurrence')}
                onValueChange={(v) => setValue('recurrence', v as TaskRecurrence)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(recurrenceLabels) as TaskRecurrence[]).map((r) => (
                    <SelectItem key={r} value={r}>
                      {recurrenceLabels[r]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
          </div>

          <FormField label="Due" htmlFor="dueDate" error={errors.dueDate?.message}>
            <div className="space-y-2">
              <Input id="dueDate" type="date" {...register('dueDate')} />
              <div className="flex flex-wrap gap-1.5">
                {QUICK_DUE.map(([label, offset]) => {
                  const value = dayOffsetInput(offset)
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setValue('dueDate', value)}
                      className={cn(
                        'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                        dueDate === value
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border text-muted-foreground hover:bg-accent'
                      )}
                    >
                      {label}
                    </button>
                  )
                })}
                {dueDate && (
                  <button
                    type="button"
                    onClick={() => setValue('dueDate', '')}
                    className="rounded-md border border-border px-2.5 py-1 text-xs font-medium text-muted-foreground hover:bg-accent"
                  >
                    No deadline
                  </button>
                )}
              </div>
            </div>
          </FormField>

          <FormField
            label="Remind me"
            hint="Reminders show up in your notifications and at the top of this list."
          >
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <Input type="date" {...register('remindDate')} />
              <Input type="time" className="w-32" {...register('remindTime')} />
            </div>
          </FormField>

          {/* Steps */}
          <FormField label="Steps" hint="Break a bigger job into the parts you tick off.">
            <div className="space-y-2">
              {steps.length > 0 && (
                <ul className="space-y-1">
                  {steps.map((step, i) => (
                    <li
                      key={`${step.text}-${i}`}
                      className="flex items-center justify-between gap-2 rounded-md border border-border px-2.5 py-1.5 text-sm"
                    >
                      <span className={cn('min-w-0 truncate', step.done && 'text-muted-foreground line-through')}>
                        {step.text}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove ${step.text}`}
                        className="shrink-0 text-muted-foreground hover:text-destructive"
                        onClick={() => setSteps((prev) => prev.filter((_, index) => index !== i))}
                      >
                        <X className="size-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex gap-2">
                <Input
                  placeholder="Add a step"
                  value={stepDraft}
                  onChange={(e) => setStepDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter') return
                    // Enter adds a step; it must not submit the whole form.
                    e.preventDefault()
                    addStep()
                  }}
                />
                <Button type="button" variant="outline" onClick={addStep}>
                  <Plus className="size-4" />
                </Button>
              </div>
            </div>
          </FormField>

          {/* Labels */}
          <FormField label="Labels" hint="Your own tags — “garden”, “before monsoon”.">
            <div className="space-y-2">
              {labels.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {labels.map((label) => (
                    <Badge key={label} variant="secondary" className="gap-1">
                      {label}
                      <button
                        type="button"
                        aria-label={`Remove ${label}`}
                        onClick={() => setLabels((prev) => prev.filter((l) => l !== label))}
                      >
                        <X className="size-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              )}
              <div className="flex gap-2">
                <Input
                  placeholder="Add a label"
                  value={labelDraft}
                  onChange={(e) => setLabelDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter') return
                    e.preventDefault()
                    addLabel()
                  }}
                />
                <Button type="button" variant="outline" onClick={addLabel}>
                  <Plus className="size-4" />
                </Button>
              </div>
            </div>
          </FormField>

          {/* Context — all optional */}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Property">
              <Select
                value={watch('propertyId') || NOBODY}
                onValueChange={(v) => setValue('propertyId', v === NOBODY ? '' : v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NOBODY}>Not tied to one</SelectItem>
                  {(properties.data ?? []).map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <FormField label="Tenant">
              <Select
                value={watch('tenantId') || NOBODY}
                onValueChange={(v) => setValue('tenantId', v === NOBODY ? '' : v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NOBODY}>Nobody in particular</SelectItem>
                  {(tenants.data ?? []).map((t) => (
                    <SelectItem key={t.userId} value={t.userId}>
                      {t.name} · {t.roomNumber}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
          </div>

          <FormField label="Who is doing it">
            <Select
              value={watch('staffId') || NOBODY}
              onValueChange={(v) => setValue('staffId', v === NOBODY ? '' : v)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NOBODY}>Me</SelectItem>
                {(staff.data ?? []).map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          <ModalFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending}>
              {editing ? 'Save changes' : 'Add to list'}
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  )
}
