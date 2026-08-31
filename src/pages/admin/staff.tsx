import { useMemo, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { Clock, Mail, MapPin, Pencil, Phone, Plus, Search, Trash2, Users } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { ConfirmDeleteModal } from '@/components/ui/confirm-delete'
import { EmptyState } from '@/components/ui/empty-state'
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
import { PageContainer } from '@/components/layout/page-container'
import { ExportMenu } from '@/components/ui/export-menu'
import { exportFilename } from '@/lib/export'
import { STAFF_COLUMNS } from '@/features/admin/export-columns'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { createStaff, deleteStaff, updateStaff } from '@/features/admin/api'
import { adminKeys, useStaff } from '@/features/admin/queries'
import { staffSchema, type StaffInput } from '@/features/admin/schemas'
import type { Staff } from '@/features/admin/types'
import { professionLabels, WEEKDAYS } from '@/features/admin/utils'
import { toast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import { ErrorState, StatCard } from './components/admin-ui'

export function AdminStaffPage() {
  const staff = useStaff()
  const queryClient = useQueryClient()
  const [query, setQuery] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Staff | null>(null)
  const [toDelete, setToDelete] = useState<Staff | null>(null)

  const remove = useMutation({
    mutationFn: (id: string) => deleteStaff(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminKeys.staff() })
      toast.success('Staff member removed.')
      setToDelete(null)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const filtered = useMemo(() => {
    const rows = staff.data ?? []
    const q = query.trim().toLowerCase()
    if (!q) return rows
    return rows.filter((s) =>
      [s.name, s.phone, s.email, s.address, professionLabels[s.profession]]
        .join(' ')
        .toLowerCase()
        .includes(q)
    )
  }, [staff.data, query])

  const openCreate = () => {
    setEditing(null)
    setFormOpen(true)
  }
  const openEdit = (s: Staff) => {
    setEditing(s)
    setFormOpen(true)
  }

  return (
    <PageContainer
      title="Staff directory"
      description="Your on-site team and service providers."
      actions={
        <div className="flex gap-2">
          <ExportMenu
            rows={staff.data ?? []}
            columns={STAFF_COLUMNS}
            meta={{
              filename: exportFilename('staff'),
              title: 'Staff directory',
            }}
          />
          <Button onClick={openCreate}>
            <Plus className="size-4" />
            Add staff
          </Button>
        </div>
      }
    >
      {staff.isError ? (
        <ErrorState onRetry={staff.refetch} />
      ) : staff.isLoading || !staff.data ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[200px] rounded-lg" />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard label="Team size" value={staff.data.length} icon={Users} />
            <StatCard
              label="Active"
              value={staff.data.filter((s) => s.status === 'active').length}
              icon={Users}
              iconClassName="bg-success/10 text-success"
            />
            <StatCard
              label="Professions"
              value={new Set(staff.data.map((s) => s.profession)).size}
              icon={Users}
              iconClassName="bg-info/10 text-info"
            />
          </div>

          <div className="max-w-sm">
            <Input
              placeholder="Search staff by name, phone, role…"
              leadingIcon={<Search />}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={Users}
              title={query ? 'No matches' : 'No staff yet'}
              description={query ? 'Try a different search.' : 'Add your caretakers, plumbers, security, and more.'}
              action={!query ? <Button onClick={openCreate}>Add staff</Button> : undefined}
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((s) => (
                <Card key={s.id}>
                  <CardContent className="flex h-full flex-col p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="truncate font-semibold">{s.name}</h3>
                        <Badge variant="secondary" className="mt-1">
                          {professionLabels[s.profession]}
                        </Badge>
                      </div>
                      <Badge variant={s.status === 'active' ? 'success' : 'secondary'}>
                        {s.status === 'active' ? 'Active' : 'Inactive'}
                      </Badge>
                    </div>

                    <div className="mt-3 space-y-1.5 text-sm text-muted-foreground">
                      <p className="flex items-center gap-2">
                        <Phone className="size-3.5 shrink-0" /> {s.phone}
                      </p>
                      {s.email && (
                        <p className="flex items-center gap-2">
                          <Mail className="size-3.5 shrink-0" /> <span className="truncate">{s.email}</span>
                        </p>
                      )}
                      {s.address && (
                        <p className="flex items-center gap-2">
                          <MapPin className="size-3.5 shrink-0" /> <span className="truncate">{s.address}</span>
                        </p>
                      )}
                      {(s.availableFrom || s.availabilityDays.length > 0) && (
                        <p className="flex items-center gap-2">
                          <Clock className="size-3.5 shrink-0" />
                          {s.availabilityDays.join(', ') || 'Days N/A'}
                          {s.availableFrom && ` · ${s.availableFrom}–${s.availableTo || '?'}`}
                        </p>
                      )}
                    </div>

                    {s.notes && (
                      <p className="mt-2 line-clamp-2 text-xs text-muted-foreground/90">{s.notes}</p>
                    )}

                    <div className="mt-auto flex justify-end gap-1 pt-3">
                      <Button variant="ghost" size="icon" className="size-8" aria-label="Edit" onClick={() => openEdit(s)}>
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 text-destructive hover:text-destructive"
                        aria-label="Delete"
                        onClick={() => setToDelete(s)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      <StaffFormModal open={formOpen} onOpenChange={setFormOpen} staff={editing} />
      <ConfirmDeleteModal
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        onConfirm={() => toDelete && remove.mutate(toDelete.id)}
        loading={remove.isPending}
        title="Remove staff member?"
        itemLabel={toDelete?.name}
        actionLabel="Delete staff"
      />
    </PageContainer>
  )
}

function StaffFormModal({
  open,
  onOpenChange,
  staff,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  staff: Staff | null
}) {
  const queryClient = useQueryClient()
  const isEdit = !!staff
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<StaffInput>({
    resolver: zodResolver(staffSchema),
    // Re-seed the form each time a different staff (or "new") is opened.
    values: staff
      ? {
          name: staff.name,
          phone: staff.phone,
          email: staff.email,
          address: staff.address,
          profession: staff.profession,
          availabilityDays: staff.availabilityDays,
          availableFrom: staff.availableFrom,
          availableTo: staff.availableTo,
          notes: staff.notes,
          status: staff.status,
        }
      : {
          name: '',
          phone: '',
          email: '',
          address: '',
          profession: 'caretaker',
          availabilityDays: [],
          availableFrom: '',
          availableTo: '',
          notes: '',
          status: 'active',
        },
  })

  const days = watch('availabilityDays') ?? []
  const toggleDay = (day: string) =>
    setValue(
      'availabilityDays',
      days.includes(day) ? days.filter((d) => d !== day) : [...days, day],
      { shouldDirty: true }
    )

  const mutation = useMutation({
    mutationFn: (input: StaffInput) => (isEdit ? updateStaff(staff!.id, input) : createStaff(input)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminKeys.staff() })
      toast.success(isEdit ? 'Staff member updated.' : 'Staff member added.')
      reset()
      onOpenChange(false)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent className="max-h-[92vh] overflow-y-auto">
        <ModalHeader>
          <ModalTitle>{isEdit ? 'Edit staff member' : 'Add staff member'}</ModalTitle>
          <ModalDescription>Contact details, role, and availability.</ModalDescription>
        </ModalHeader>
        <form className="space-y-4" onSubmit={handleSubmit((d) => mutation.mutate(d))} noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Full name" htmlFor="name" required error={errors.name?.message}>
              <Input id="name" placeholder="Ravi Kumar" error={!!errors.name} {...register('name')} />
            </FormField>
            <FormField label="Profession" required error={errors.profession?.message}>
              <Select value={watch('profession')} onValueChange={(v) => setValue('profession', v as StaffInput['profession'])}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(professionLabels).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Phone" htmlFor="phone" required error={errors.phone?.message}>
              <Input id="phone" placeholder="9876543210" error={!!errors.phone} {...register('phone')} />
            </FormField>
            <FormField label="Email" htmlFor="email" error={errors.email?.message}>
              <Input id="email" placeholder="name@email.com" {...register('email')} />
            </FormField>
          </div>

          <FormField label="Address" htmlFor="address" error={errors.address?.message}>
            <Input id="address" placeholder="Where they're based" {...register('address')} />
          </FormField>

          <FormField label="Available days">
            <div className="flex flex-wrap gap-2">
              {WEEKDAYS.map((day) => {
                const active = days.includes(day)
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleDay(day)}
                    className={cn(
                      'rounded-md border px-3 py-1.5 text-sm font-medium transition-colors',
                      active
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border text-muted-foreground hover:bg-accent'
                    )}
                  >
                    {day}
                  </button>
                )
              })}
            </div>
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Available from" htmlFor="availableFrom">
              <Input id="availableFrom" type="time" {...register('availableFrom')} />
            </FormField>
            <FormField label="Available to" htmlFor="availableTo">
              <Input id="availableTo" type="time" {...register('availableTo')} />
            </FormField>
          </div>

          <FormField label="Status">
            <Select value={watch('status')} onValueChange={(v) => setValue('status', v as StaffInput['status'])}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
              </SelectContent>
            </Select>
          </FormField>

          <FormField label="Notes" htmlFor="notes" error={errors.notes?.message}>
            <Textarea id="notes" placeholder="Anything worth noting" {...register('notes')} />
          </FormField>

          <ModalFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending}>
              {isEdit ? 'Save changes' : 'Add staff'}
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  )
}
