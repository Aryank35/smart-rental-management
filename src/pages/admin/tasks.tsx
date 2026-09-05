import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import {
  AlarmClock,
  Bell,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CircleCheck,
  Clock3,
  ListTodo,
  MessageSquareWarning,
  Pencil,
  Plus,
  Repeat,
  RotateCcw,
  Search,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { ConfirmDeleteModal } from '@/components/ui/confirm-delete'
import { EmptyState } from '@/components/ui/empty-state'
import { FormField } from '@/components/ui/form-field'
import { Input } from '@/components/ui/input'
import { PageContainer } from '@/components/layout/page-container'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import {
  addChecklistItem,
  bulkUpdateTasks,
  createTask,
  deleteTask,
  setTaskStatus,
  snoozeTask,
  toggleChecklistItem,
  type BulkAction,
  type TaskFilters,
} from '@/features/tasks/api'
import { useRefreshTasks, useTasks } from '@/features/tasks/queries'
import type { Task, TaskPriority, TaskSort, TaskView } from '@/features/tasks/types'
import {
  dateTimeLabel,
  dueLabel,
  priorityBadge,
  priorityLabels,
  recurrenceLabels,
  viewLabels,
} from '@/features/tasks/utils'
import { toast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import { ErrorState, StatCard } from './components/admin-ui'
import { TaskFormModal } from './components/task-form-modal'

const ALL = 'all'
const VIEWS: TaskView[] = ['open', 'today', 'overdue', 'done', 'all']

/**
 * The owner's to-do list.
 *
 * Two things share it: jobs the owner writes down, and jobs raised
 * automatically when a tenant reports a problem. They sit together because
 * that is how the day actually works — a leaking tap and "call the accountant"
 * are both just things to get done.
 */
export function AdminTasksPage() {
  const [filters, setFilters] = useState<TaskFilters>({ view: 'open', sort: 'smart' })
  const [searchDraft, setSearchDraft] = useState('')
  const [quickAdd, setQuickAdd] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Task | null>(null)
  const [deleting, setDeleting] = useState<Task | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())

  const tasks = useTasks(filters)
  const refresh = useRefreshTasks()

  const setFilter = <K extends keyof TaskFilters>(key: K, value: TaskFilters[K]) =>
    setFilters((prev) => ({ ...prev, [key]: value }))

  /** The fastest possible capture: type it, press Enter, carry on. */
  const add = useMutation({
    mutationFn: (title: string) => createTask({ title }),
    onSuccess: () => {
      refresh()
      setQuickAdd('')
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const bulk = useMutation({
    mutationFn: ({ ids, action }: { ids: string[]; action: BulkAction }) =>
      bulkUpdateTasks(ids, action),
    onSuccess: (result, { action }) => {
      refresh()
      setSelected(new Set())
      const moved = (result.updated ?? 0) + (result.deleted ?? 0) + (result.archived ?? 0)
      toast.success(`${moved} task${moved === 1 ? '' : 's'} ${pastTense(action)}.`)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const remove = useMutation({
    mutationFn: (id: string) => deleteTask(id),
    onSuccess: () => {
      refresh()
      toast.success('Task deleted.')
      setDeleting(null)
    },
    onError: (err: Error) => {
      toast.error(err.message)
      setDeleting(null)
    },
  })

  const toggleSelected = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const counts = tasks.data?.counts
  const rows = tasks.data?.rows ?? []
  const activeFilters = [
    filters.priority,
    filters.source,
    filters.label,
    filters.search,
  ].filter(Boolean).length

  return (
    <PageContainer
      title="To-do"
      description="What needs doing — yours, and anything your tenants have reported."
      actions={
        <Button
          onClick={() => {
            setEditing(null)
            setFormOpen(true)
          }}
        >
          <Plus className="size-4" /> New task
        </Button>
      }
    >
      {tasks.isError ? (
        <ErrorState onRetry={tasks.refetch} />
      ) : (
        <div className="space-y-5">
          {/* Where the day stands */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
              label="Still to do"
              value={counts?.open ?? 0}
              icon={ListTodo}
              hint={counts?.dueToday ? `${counts.dueToday} due today` : 'Nothing due today'}
            />
            <StatCard
              label="Late"
              value={counts?.overdue ?? 0}
              icon={TriangleAlert}
              iconClassName="bg-destructive/10 text-destructive"
              hint="Past their due date"
              emphasize={(counts?.overdue ?? 0) > 0}
            />
            <StatCard
              label="Reminders"
              value={counts?.reminders ?? 0}
              icon={Bell}
              iconClassName="bg-warning/10 text-warning"
              hint="Asking for you now"
            />
            <StatCard
              label="Done today"
              value={counts?.doneToday ?? 0}
              icon={CheckCircle2}
              iconClassName="bg-success/10 text-success"
              hint={`${counts?.done ?? 0} finished in total`}
            />
          </div>

          {/* Quick add */}
          <Card>
            <CardContent className="p-3">
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  const title = quickAdd.trim()
                  if (title.length < 2) return
                  add.mutate(title)
                }}
              >
                <Input
                  placeholder="Write something down…"
                  value={quickAdd}
                  onChange={(e) => setQuickAdd(e.target.value)}
                  leadingIcon={<Plus />}
                />
                <Button type="submit" loading={add.isPending} disabled={quickAdd.trim().length < 2}>
                  Add
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Views + filters */}
          <div className="space-y-3">
            <div className="-mx-1 overflow-x-auto px-1 pb-1 scrollbar-thin">
              <div className="inline-flex h-10 items-center gap-1 rounded-lg bg-muted p-1 text-muted-foreground">
                {VIEWS.map((view) => (
                  <button
                    key={view}
                    type="button"
                    onClick={() => setFilter('view', view)}
                    className={cn(
                      'inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-all',
                      filters.view === view
                        ? 'bg-card text-foreground shadow-sm'
                        : 'hover:text-foreground'
                    )}
                  >
                    {viewLabels[view]}
                    {view === 'overdue' && !!counts?.overdue && (
                      <Badge variant="destructive">{counts.overdue}</Badge>
                    )}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-end gap-2">
              <form
                className="w-full min-w-[180px] flex-1 sm:w-auto"
                onSubmit={(e) => {
                  e.preventDefault()
                  setFilter('search', searchDraft.trim() || undefined)
                }}
              >
                <Input
                  placeholder="Search tasks and notes…"
                  leadingIcon={<Search />}
                  value={searchDraft}
                  onChange={(e) => setSearchDraft(e.target.value)}
                  onBlur={() => setFilter('search', searchDraft.trim() || undefined)}
                />
              </form>

              <FormField className="w-[calc(50%-0.25rem)] sm:w-36">
                <Select
                  value={filters.priority ?? ALL}
                  onValueChange={(v) =>
                    setFilter('priority', v === ALL ? undefined : (v as TaskPriority))
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Priority" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>Any priority</SelectItem>
                    {(Object.keys(priorityLabels) as TaskPriority[]).map((p) => (
                      <SelectItem key={p} value={p}>
                        {priorityLabels[p]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>

              <FormField className="w-[calc(50%-0.25rem)] sm:w-40">
                <Select
                  value={filters.source ?? ALL}
                  onValueChange={(v) =>
                    setFilter('source', v === ALL ? undefined : (v as 'manual' | 'complaint'))
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Source" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>Everything</SelectItem>
                    <SelectItem value="manual">Written by me</SelectItem>
                    <SelectItem value="complaint">From complaints</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>

              {(tasks.data?.labels.length ?? 0) > 0 && (
                <FormField className="w-[calc(50%-0.25rem)] sm:w-36">
                  <Select
                    value={filters.label ?? ALL}
                    onValueChange={(v) => setFilter('label', v === ALL ? undefined : v)}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Label" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL}>Any label</SelectItem>
                      {(tasks.data?.labels ?? []).map((label) => (
                        <SelectItem key={label} value={label}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
              )}

              <FormField className="w-[calc(50%-0.25rem)] sm:w-40">
                <Select
                  value={filters.sort ?? 'smart'}
                  onValueChange={(v) => setFilter('sort', v as TaskSort)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="smart">Most pressing</SelectItem>
                    <SelectItem value="due">By due date</SelectItem>
                    <SelectItem value="priority">By priority</SelectItem>
                    <SelectItem value="created">Newest first</SelectItem>
                    <SelectItem value="title">A to Z</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>

              {activeFilters > 0 && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    setSearchDraft('')
                    setFilters({ view: filters.view, sort: filters.sort })
                  }}
                >
                  <X className="size-4" /> Clear
                </Button>
              )}
            </div>
          </div>

          {/* Bulk actions appear only once something is picked. */}
          {selected.size > 0 && (
            <Card className="border-primary/40">
              <CardContent className="flex flex-wrap items-center gap-2 p-3">
                <span className="text-sm font-medium">{selected.size} selected</span>
                <div className="ml-auto flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    onClick={() => bulk.mutate({ ids: [...selected], action: 'complete' })}
                    loading={bulk.isPending}
                  >
                    <CircleCheck className="size-4" /> Tick off
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => bulk.mutate({ ids: [...selected], action: 'reopen' })}
                  >
                    <RotateCcw className="size-4" /> Reopen
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => bulk.mutate({ ids: [...selected], action: 'archive' })}
                  >
                    Clear away
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
                    Cancel
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* The list */}
          {tasks.isLoading && !tasks.data ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-[76px] rounded-lg" />
              ))}
            </div>
          ) : rows.length === 0 ? (
            <EmptyState
              icon={ListTodo}
              title={emptyTitle(filters.view ?? 'open', activeFilters > 0)}
              description={emptyBody(filters.view ?? 'open', activeFilters > 0)}
              action={
                <Button
                  onClick={() => {
                    setEditing(null)
                    setFormOpen(true)
                  }}
                >
                  <Plus className="size-4" /> New task
                </Button>
              }
            />
          ) : (
            <div className={cn('space-y-2', tasks.isFetching && 'opacity-60 transition-opacity')}>
              {rows.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  selected={selected.has(task.id)}
                  onSelect={() => toggleSelected(task.id)}
                  onEdit={() => {
                    setEditing(task)
                    setFormOpen(true)
                  }}
                  onDelete={() => setDeleting(task)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      <TaskFormModal
        open={formOpen}
        onOpenChange={(o) => {
          setFormOpen(o)
          if (!o) setEditing(null)
        }}
        editing={editing}
      />

      <ConfirmDeleteModal
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
        loading={remove.isPending}
        title="Delete this task?"
        itemLabel={deleting?.title}
        description="It will be gone for good. To keep the record, clear it away instead."
      />
    </PageContainer>
  )
}

/* --------------------------------- one row -------------------------------- */

function TaskRow({
  task,
  selected,
  onSelect,
  onEdit,
  onDelete,
}: {
  task: Task
  selected: boolean
  onSelect: () => void
  onEdit: () => void
  onDelete: () => void
}) {
  const [expanded, setExpanded] = useState(false)
  const [stepDraft, setStepDraft] = useState('')
  const refresh = useRefreshTasks()

  const priority = priorityBadge(task.priority)
  const due = dueLabel(task.dueState, task.dueDate)
  const hasDetail =
    !!task.notes || task.checklist.length > 0 || !!task.remindAt || task.recurrence !== 'none'

  const status = useMutation({
    mutationFn: (next: Task['status']) => setTaskStatus(task.id, next),
    onSuccess: (result) => {
      refresh()
      if (result.repeated && result.nextDueDate) {
        toast.success(`Done — back on the list for ${new Date(result.nextDueDate).toLocaleDateString('en-IN')}.`)
      } else if (result.complaintMoved) {
        // Ticking a task off changes a record the tenant can see, so say so.
        toast.success(`Done — the complaint “${result.complaintMoved.title}” is marked ${result.complaintMoved.status}.`)
      }
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const snooze = useMutation({
    mutationFn: (days: number) => snoozeTask(task.id, { days }),
    onSuccess: () => {
      refresh()
      toast.success('Reminder pushed back.')
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const step = useMutation({
    mutationFn: ({ itemId, done }: { itemId: string; done: boolean }) =>
      toggleChecklistItem(task.id, itemId, done),
    onSuccess: () => refresh(),
    onError: (err: Error) => toast.error(err.message),
  })

  const addStep = useMutation({
    mutationFn: (text: string) => addChecklistItem(task.id, text),
    onSuccess: () => {
      refresh()
      setStepDraft('')
    },
    onError: (err: Error) => toast.error(err.message),
  })

  return (
    <Card
      className={cn(
        'transition-colors',
        task.dueState === 'overdue' && task.isOpen && 'border-destructive/40',
        !task.isOpen && 'opacity-70',
        selected && 'border-primary'
      )}
    >
      <CardContent className="p-3">
        <div className="flex items-start gap-3">
          {/* Tick it off */}
          <button
            type="button"
            aria-label={task.status === 'done' ? 'Put back on the list' : 'Tick off'}
            disabled={status.isPending}
            onClick={() => status.mutate(task.status === 'done' ? 'todo' : 'done')}
            className={cn(
              'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors',
              task.status === 'done'
                ? 'border-success bg-success text-success-foreground'
                : 'border-muted-foreground/40 hover:border-primary'
            )}
          >
            {task.status === 'done' && <CheckCircle2 className="size-3.5" />}
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <p
                className={cn(
                  'font-medium',
                  task.status === 'done' && 'text-muted-foreground line-through'
                )}
              >
                {task.title}
              </p>
              {task.priority !== 'medium' && (
                <Badge variant={priority.variant}>{priority.label}</Badge>
              )}
              {task.source === 'complaint' && (
                <Badge variant="info" className="gap-1">
                  <MessageSquareWarning className="size-3" /> Complaint
                </Badge>
              )}
              {task.reminderDue && task.isOpen && (
                <Badge variant="warning" className="gap-1">
                  <Bell className="size-3" /> Reminder
                </Badge>
              )}
              {task.recurrence !== 'none' && (
                <Badge variant="outline" className="gap-1">
                  <Repeat className="size-3" /> {recurrenceLabels[task.recurrence]}
                </Badge>
              )}
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              {due.text && (
                <span className={cn('flex items-center gap-1', due.className)}>
                  <CalendarDays className="size-3.5" /> {due.text}
                </span>
              )}
              {task.checklist.length > 0 && (
                <span className="text-muted-foreground">
                  {task.checklistProgress.done}/{task.checklistProgress.total} steps
                </span>
              )}
              {task.tenantName && (
                <span className="text-muted-foreground">{task.tenantName}</span>
              )}
              {task.propertyName && (
                <span className="text-muted-foreground">{task.propertyName}</span>
              )}
              {task.staffName && (
                <span className="text-muted-foreground">→ {task.staffName}</span>
              )}
              {task.labels.map((label) => (
                <Badge key={label} variant="secondary">
                  {label}
                </Badge>
              ))}
            </div>
          </div>

          {/* Row actions */}
          <div className="flex shrink-0 items-center gap-0.5">
            {task.reminderDue && task.isOpen && (
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                aria-label="Remind me tomorrow"
                title="Remind me tomorrow"
                onClick={() => snooze.mutate(1)}
              >
                <AlarmClock className="size-4" />
              </Button>
            )}
            {task.isOpen && task.status !== 'in-progress' && (
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                aria-label="Mark as doing"
                title="Mark as doing"
                onClick={() => status.mutate('in-progress')}
              >
                <Clock3 className="size-4" />
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              aria-label="Edit"
              onClick={onEdit}
            >
              <Pencil className="size-4" />
            </Button>
            {task.deletable && (
              <Button
                variant="ghost"
                size="icon"
                className="size-8 text-destructive"
                aria-label="Delete"
                onClick={onDelete}
              >
                <Trash2 className="size-4" />
              </Button>
            )}
            {hasDetail && (
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                aria-label={expanded ? 'Hide details' : 'Show details'}
                onClick={() => setExpanded((v) => !v)}
              >
                {expanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
              </Button>
            )}
            <Checkbox
              checked={selected}
              onCheckedChange={onSelect}
              aria-label={`Select ${task.title}`}
              className="ml-1"
            />
          </div>
        </div>

        {expanded && (
          <div className="mt-3 space-y-3 border-t border-border pt-3">
            {task.notes && (
              <p className="whitespace-pre-wrap text-sm text-muted-foreground">{task.notes}</p>
            )}

            {task.remindAt && (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Bell className="size-3.5" /> Reminder set for {dateTimeLabel(task.remindAt)}
              </p>
            )}

            <div className="space-y-1.5">
              {task.checklist.map((item) => (
                <label key={item.id} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={item.done}
                    onCheckedChange={(v) => step.mutate({ itemId: item.id, done: !!v })}
                  />
                  <span className={cn(item.done && 'text-muted-foreground line-through')}>
                    {item.text}
                  </span>
                </label>
              ))}

              <form
                className="flex gap-2 pt-1"
                onSubmit={(e) => {
                  e.preventDefault()
                  const text = stepDraft.trim()
                  if (text) addStep.mutate(text)
                }}
              >
                <Input
                  className="h-8"
                  placeholder="Add a step"
                  value={stepDraft}
                  onChange={(e) => setStepDraft(e.target.value)}
                />
                <Button type="submit" size="sm" variant="outline" disabled={!stepDraft.trim()}>
                  <Plus className="size-4" />
                </Button>
              </form>
            </div>

            {task.source === 'complaint' && (
              <p className="rounded-md bg-info/10 px-3 py-2 text-xs text-info">
                Raised from a tenant complaint. Ticking this off marks the complaint resolved.
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

/* --------------------------------- copy ----------------------------------- */

function pastTense(action: BulkAction) {
  switch (action) {
    case 'complete':
      return 'ticked off'
    case 'reopen':
      return 'put back on the list'
    case 'archive':
      return 'cleared away'
    case 'unarchive':
      return 'restored'
    case 'delete':
      return 'removed'
  }
}

function emptyTitle(view: TaskView, filtered: boolean) {
  if (filtered) return 'Nothing matches'
  switch (view) {
    case 'overdue':
      return 'Nothing is late'
    case 'today':
      return 'Nothing due today'
    case 'done':
      return 'Nothing finished yet'
    default:
      return 'Your list is clear'
  }
}

function emptyBody(view: TaskView, filtered: boolean) {
  if (filtered) return 'Try widening the filters.'
  switch (view) {
    case 'overdue':
      return 'Everything on your list is still within its due date.'
    case 'today':
      return 'Nothing needs doing today. Anything your tenants report will show up here.'
    case 'done':
      return 'Tasks you tick off are kept here.'
    default:
      return 'Write down whatever you need to remember. Complaints your tenants raise are added here on their own.'
  }
}
