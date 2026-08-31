import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { ArrowLeft, CalendarDays, CheckCircle2, Pencil, Plus, RotateCcw, Trash2, Users } from 'lucide-react'
import { Badge, type BadgeProps } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableWrapper,
} from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import {
  addCollectionEntry,
  deleteCollection,
  deleteCollectionEntry,
  updateCollection,
  updateCollectionEntry,
  type CollectionUpdateInput,
  type ParticipantPayload,
} from '@/features/admin/api'
import { adminKeys, useCollection, useTenantOptions } from '@/features/admin/queries'
import {
  collectionSchema,
  recordEntrySchema,
  type CollectionInput,
  type RecordEntryInput,
} from '@/features/admin/schemas'
import type { ContributionEntry, ContributionRole } from '@/features/admin/types'
import { collectionCategoryLabels, collectionStatusBadge, tenantLabel } from '@/features/admin/utils'
import { toast } from '@/hooks/use-toast'
import { formatCurrency, formatDate } from '@/lib/utils'
import { ErrorState, StatCard } from './components/admin-ui'
import { ContributionProgress } from './components/contribution-progress'

const roleBadge: Record<ContributionRole, { variant: BadgeProps['variant']; label: string }> = {
  owner: { variant: 'info', label: 'Owner' },
  tenant: { variant: 'secondary', label: 'Tenant' },
  guest: { variant: 'outline', label: 'Guest' },
}

const todayISO = () => new Date().toISOString().slice(0, 10)

export function AdminCollectionDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const collection = useCollection(id)

  const [editOpen, setEditOpen] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const [recording, setRecording] = useState<ContributionEntry | null>(null)
  const [toRemove, setToRemove] = useState<ContributionEntry | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: adminKeys.collection(id) })
    queryClient.invalidateQueries({ queryKey: adminKeys.collections() })
  }

  const patchMeta = useMutation({
    mutationFn: (input: CollectionUpdateInput) => updateCollection(id, input),
    onSuccess: () => invalidate(),
    onError: (err: Error) => toast.error(err.message),
  })

  const revertEntry = useMutation({
    mutationFn: (entryId: string) => updateCollectionEntry(id, entryId, { status: 'pending' }),
    onSuccess: () => {
      invalidate()
      toast.success('Marked as pending.')
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const removeEntry = useMutation({
    mutationFn: (entryId: string) => deleteCollectionEntry(id, entryId),
    onSuccess: () => {
      invalidate()
      toast.success('Contributor removed.')
      setToRemove(null)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const removeCollection = useMutation({
    mutationFn: () => deleteCollection(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminKeys.collections() })
      toast.success('Collection deleted.')
      navigate('/admin/collections')
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const data = collection.data
  const status = data ? collectionStatusBadge(data.status) : null

  return (
    <PageContainer
      title={data?.title ?? 'Collection'}
      description={data ? collectionCategoryLabels[data.category] : undefined}
      actions={
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link to="/admin/collections">
              <ArrowLeft className="size-4" />
              Back
            </Link>
          </Button>
          {data && (
            <>
              <Button variant="outline" onClick={() => setEditOpen(true)}>
                <Pencil className="size-4" />
                Edit
              </Button>
              <Button onClick={() => setAddOpen(true)}>
                <Plus className="size-4" />
                Add contributor
              </Button>
            </>
          )}
        </div>
      }
    >
      {collection.isError ? (
        <ErrorState onRetry={collection.refetch} message="Couldn’t load this collection." />
      ) : collection.isLoading || !data || !status ? (
        <div className="space-y-4">
          <Skeleton className="h-[120px] rounded-lg" />
          <Skeleton className="h-[320px] rounded-lg" />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Overview */}
          <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
            <Card>
              <CardContent className="space-y-4 p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={status.variant}>{status.label}</Badge>
                  {data.dueDate && (
                    <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                      <CalendarDays className="size-4" /> Collect by {formatDate(data.dueDate)}
                    </span>
                  )}
                </div>
                {data.description && (
                  <p className="text-sm text-muted-foreground">{data.description}</p>
                )}

                <div className="grid gap-3 pt-1 sm:grid-cols-2">
                  <FormField label="Status">
                    <Select
                      value={data.status}
                      onValueChange={(v) => patchMeta.mutate({ status: v })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="open">Open</SelectItem>
                        <SelectItem value="closed">Closed</SelectItem>
                        <SelectItem value="cancelled">Cancelled</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormField>
                  <FormField label="Tenant visibility">
                    <Select
                      value={data.visibility}
                      onValueChange={(v) => patchMeta.mutate({ visibility: v })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="summary">Private (own share + totals)</SelectItem>
                        <SelectItem value="full">Shared (full list)</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormField>
                </div>

                <div className="pt-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:text-destructive"
                    onClick={() => setDeleteOpen(true)}
                  >
                    <Trash2 className="size-4" />
                    Delete collection
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="flex h-full flex-col justify-center gap-4 p-5">
                <ContributionProgress collected={data.collectedTotal} expected={data.expectedTotal} />
                <div className="grid grid-cols-2 gap-3">
                  <StatCard label="Contributors" value={data.participantCount} icon={Users} />
                  <StatCard
                    label="Paid"
                    value={`${data.paidCount}/${data.participantCount}`}
                    icon={CheckCircle2}
                    iconClassName="bg-success/10 text-success"
                  />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Contributors */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Contributors ({data.entries.length})</CardTitle>
            </CardHeader>
            <CardContent>
              {data.entries.length === 0 ? (
                <EmptyState
                  icon={Users}
                  title="No contributors yet"
                  description="Add the tenants and owner who'll contribute."
                  action={<Button onClick={() => setAddOpen(true)}>Add contributor</Button>}
                  className="py-10"
                />
              ) : (
                <TableWrapper>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Contributor</TableHead>
                        <TableHead className="text-right">Requested</TableHead>
                        <TableHead className="text-right">Paid</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="hidden md:table-cell">Recorded</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.entries.map((e) => {
                        const role = roleBadge[e.role]
                        return (
                          <TableRow key={e.id}>
                            <TableCell>
                              <div className="flex items-center gap-2">
                                <span className="font-medium">{e.name}</span>
                                <Badge variant={role.variant}>{role.label}</Badge>
                              </div>
                              {e.note && (
                                <p className="mt-0.5 text-xs text-muted-foreground">{e.note}</p>
                              )}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {e.expectedAmount > 0 ? (
                                formatCurrency(e.expectedAmount)
                              ) : (
                                <span className="text-xs text-muted-foreground">Any</span>
                              )}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {e.status === 'paid' ? formatCurrency(e.paidAmount) : '—'}
                            </TableCell>
                            <TableCell>
                              {e.status === 'paid' ? (
                                <Badge variant="success">Paid{e.method ? ` · ${e.method}` : ''}</Badge>
                              ) : (
                                <Badge variant="warning">Pending</Badge>
                              )}
                            </TableCell>
                            <TableCell className="hidden text-sm text-muted-foreground md:table-cell">
                              {e.paidOn ? formatDate(e.paidOn) : '—'}
                            </TableCell>
                            <TableCell>
                              <div className="flex justify-end gap-1">
                                {e.status === 'paid' ? (
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="size-8"
                                    aria-label="Mark pending"
                                    title="Mark as pending"
                                    onClick={() => revertEntry.mutate(e.id)}
                                  >
                                    <RotateCcw className="size-4" />
                                  </Button>
                                ) : (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setRecording(e)}
                                  >
                                    Record
                                  </Button>
                                )}
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="size-8 text-destructive hover:text-destructive"
                                  aria-label="Remove contributor"
                                  onClick={() => setToRemove(e)}
                                >
                                  <Trash2 className="size-4" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </TableWrapper>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {data && (
        <>
          <EditCollectionModal collection={data} open={editOpen} onOpenChange={setEditOpen} />
          <AddContributorModal
            collectionId={id}
            existingUserIds={data.entries.map((e) => e.userId).filter(Boolean) as string[]}
            ownerPresent={data.entries.some((e) => e.role === 'owner')}
            open={addOpen}
            onOpenChange={setAddOpen}
          />
          <RecordPaymentModal
            collectionId={id}
            entry={recording}
            onClose={() => setRecording(null)}
          />
        </>
      )}

      <ConfirmDeleteModal
        open={!!toRemove}
        onOpenChange={(o) => !o && setToRemove(null)}
        onConfirm={() => toRemove && removeEntry.mutate(toRemove.id)}
        loading={removeEntry.isPending}
        title="Remove this contributor?"
        itemLabel={toRemove?.name}
        actionLabel="Remove contributor"
      />
      <ConfirmDeleteModal
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        onConfirm={() => removeCollection.mutate()}
        loading={removeCollection.isPending}
        title="Delete this collection?"
        itemLabel={data?.title}
        description="This permanently deletes the collection and all its contribution records."
        actionLabel="Delete collection"
      />
    </PageContainer>
  )
}

function EditCollectionModal({
  collection,
  open,
  onOpenChange,
}: {
  collection: { id: string; title: string; category: CollectionInput['category']; description: string; dueDate: string | null; visibility: CollectionInput['visibility'] }
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<CollectionInput>({
    resolver: zodResolver(collectionSchema),
    values: {
      title: collection.title,
      category: collection.category,
      description: collection.description,
      dueDate: collection.dueDate ? collection.dueDate.slice(0, 10) : '',
      visibility: collection.visibility,
    },
  })

  const mutation = useMutation({
    mutationFn: (input: CollectionInput) =>
      updateCollection(collection.id, {
        title: input.title,
        category: input.category,
        description: input.description,
        dueDate: input.dueDate ? input.dueDate : null,
        visibility: input.visibility,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminKeys.collection(collection.id) })
      queryClient.invalidateQueries({ queryKey: adminKeys.collections() })
      toast.success('Collection updated.')
      onOpenChange(false)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent className="max-h-[92vh] overflow-y-auto">
        <ModalHeader>
          <ModalTitle>Edit collection</ModalTitle>
          <ModalDescription>Update the event details and visibility.</ModalDescription>
        </ModalHeader>
        <form className="space-y-4" onSubmit={handleSubmit((d) => mutation.mutate(d))} noValidate>
          <FormField label="Title" htmlFor="edit-title" required error={errors.title?.message}>
            <Input id="edit-title" error={!!errors.title} {...register('title')} />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Category" required>
              <Select value={watch('category')} onValueChange={(v) => setValue('category', v as CollectionInput['category'])}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(collectionCategoryLabels).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="Collect by" htmlFor="edit-dueDate">
              <Input id="edit-dueDate" type="date" {...register('dueDate')} />
            </FormField>
          </div>
          <FormField label="Description" htmlFor="edit-description" error={errors.description?.message}>
            <Textarea id="edit-description" {...register('description')} />
          </FormField>
          <FormField label="Tenant visibility">
            <Select value={watch('visibility')} onValueChange={(v) => setValue('visibility', v as CollectionInput['visibility'])}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="summary">Private — own share + totals</SelectItem>
                <SelectItem value="full">Shared — full contributor list</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          <ModalFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending}>
              Save changes
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  )
}

function AddContributorModal({
  collectionId,
  existingUserIds,
  ownerPresent,
  open,
  onOpenChange,
}: {
  collectionId: string
  existingUserIds: string[]
  ownerPresent: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const tenantOptions = useTenantOptions()
  const [choice, setChoice] = useState('')
  const [guestName, setGuestName] = useState('')
  const [expected, setExpected] = useState('')

  const available = useMemo(
    () => (tenantOptions.data ?? []).filter((t) => !existingUserIds.includes(t.userId)),
    [tenantOptions.data, existingUserIds]
  )

  const reset = () => {
    setChoice('')
    setGuestName('')
    setExpected('')
  }

  const mutation = useMutation({
    mutationFn: () => {
      const expectedAmount = Number(expected) || 0
      let payload: ParticipantPayload
      if (choice === 'owner') payload = { role: 'owner', expectedAmount }
      else if (choice === 'guest') payload = { role: 'guest', name: guestName.trim(), expectedAmount }
      else payload = { role: 'tenant', userId: choice, expectedAmount }
      return addCollectionEntry(collectionId, payload)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminKeys.collection(collectionId) })
      queryClient.invalidateQueries({ queryKey: adminKeys.collections() })
      toast.success('Contributor added.')
      reset()
      onOpenChange(false)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const submit = () => {
    if (!choice) return toast.error('Choose who to add.')
    if (choice === 'guest' && guestName.trim().length < 2) return toast.error('Enter the guest name.')
    mutation.mutate()
  }

  return (
    <Modal
      open={open}
      onOpenChange={(o) => {
        if (!o) reset()
        onOpenChange(o)
      }}
    >
      <ModalContent>
        <ModalHeader>
          <ModalTitle>Add contributor</ModalTitle>
          <ModalDescription>Add a tenant, yourself, or a guest to this collection.</ModalDescription>
        </ModalHeader>
        <div className="space-y-4">
          <FormField label="Who">
            <Select value={choice} onValueChange={setChoice}>
              <SelectTrigger>
                <SelectValue placeholder="Select a contributor" />
              </SelectTrigger>
              <SelectContent>
                {!ownerPresent && <SelectItem value="owner">Owner (me)</SelectItem>}
                {available.map((t) => (
                  <SelectItem key={t.userId} value={t.userId}>
                    {tenantLabel(t)} · {t.roomNumber}
                  </SelectItem>
                ))}
                <SelectItem value="guest">Guest (someone else)</SelectItem>
              </SelectContent>
            </Select>
          </FormField>

          {choice === 'guest' && (
            <FormField label="Guest name" htmlFor="guestName">
              <Input
                id="guestName"
                placeholder="e.g. Mr. Sharma (visitor)"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
              />
            </FormField>
          )}

          <FormField label="Requested amount (₹) — optional" htmlFor="expected">
            <Input
              id="expected"
              type="number"
              min={0}
              placeholder="Leave blank for any amount"
              value={expected}
              onChange={(e) => setExpected(e.target.value)}
            />
          </FormField>
        </div>
        <ModalFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button type="button" onClick={submit} loading={mutation.isPending}>
            Add contributor
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  )
}

function RecordPaymentModal({
  collectionId,
  entry,
  onClose,
}: {
  collectionId: string
  entry: ContributionEntry | null
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<RecordEntryInput>({
    resolver: zodResolver(recordEntrySchema),
    values: {
      paidAmount: entry ? (entry.paidAmount || entry.expectedAmount || 0) : 0,
      method: (entry?.method ?? 'Cash') as RecordEntryInput['method'],
      paidOn: entry?.paidOn ? entry.paidOn.slice(0, 10) : todayISO(),
      note: entry?.note ?? '',
    },
  })

  const mutation = useMutation({
    mutationFn: (input: RecordEntryInput) =>
      updateCollectionEntry(collectionId, entry!.id, {
        status: 'paid',
        paidAmount: input.paidAmount,
        method: input.method,
        paidOn: input.paidOn || undefined,
        note: input.note,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminKeys.collection(collectionId) })
      queryClient.invalidateQueries({ queryKey: adminKeys.collections() })
      toast.success('Contribution recorded.')
      onClose()
    },
    onError: (err: Error) => toast.error(err.message),
  })

  return (
    <Modal open={!!entry} onOpenChange={(o) => !o && onClose()}>
      <ModalContent>
        <ModalHeader>
          <ModalTitle>Record contribution</ModalTitle>
          <ModalDescription>{entry ? `From ${entry.name}.` : ''}</ModalDescription>
        </ModalHeader>
        <form className="space-y-4" onSubmit={handleSubmit((d) => mutation.mutate(d))} noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Amount (₹)" htmlFor="paidAmount" required error={errors.paidAmount?.message}>
              <Input id="paidAmount" type="number" min={0} error={!!errors.paidAmount} {...register('paidAmount')} />
            </FormField>
            <FormField label="Method" required>
              <Select value={watch('method')} onValueChange={(v) => setValue('method', v as RecordEntryInput['method'])}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(['Cash', 'UPI', 'Card', 'Net Banking'] as const).map((m) => (
                    <SelectItem key={m} value={m}>
                      {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
          </div>
          <FormField label="Received on" htmlFor="paidOn">
            <Input id="paidOn" type="date" {...register('paidOn')} />
          </FormField>
          <FormField label="Note" htmlFor="recordNote" error={errors.note?.message}>
            <Input id="recordNote" placeholder="Optional" {...register('note')} />
          </FormField>
          <ModalFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending}>
              Mark paid
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  )
}
