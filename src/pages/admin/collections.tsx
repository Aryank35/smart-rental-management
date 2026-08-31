import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import {
  CalendarDays,
  Eye,
  EyeOff,
  HandCoins,
  Plus,
  Search,
  Users,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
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
import { Textarea } from '@/components/ui/textarea'
import { createCollection, type ParticipantPayload } from '@/features/admin/api'
import { adminKeys, useCollections, useTenantOptions } from '@/features/admin/queries'
import { collectionSchema, type CollectionInput } from '@/features/admin/schemas'
import type { CollectionRow } from '@/features/admin/types'
import { collectionCategoryLabels, collectionStatusBadge, tenantLabel } from '@/features/admin/utils'
import { toast } from '@/hooks/use-toast'
import { cn, formatCurrency, formatDate } from '@/lib/utils'
import { ErrorState, StatCard } from './components/admin-ui'
import { ContributionProgress } from './components/contribution-progress'

export function AdminCollectionsPage() {
  const collections = useCollections()
  const [query, setQuery] = useState('')
  const [formOpen, setFormOpen] = useState(false)

  const filtered = useMemo(() => {
    const rows = collections.data ?? []
    const q = query.trim().toLowerCase()
    if (!q) return rows
    return rows.filter((c) =>
      [c.title, c.description, collectionCategoryLabels[c.category]]
        .join(' ')
        .toLowerCase()
        .includes(q)
    )
  }, [collections.data, query])

  const openCount = (collections.data ?? []).filter((c) => c.status === 'open').length
  const collectedSum = (collections.data ?? []).reduce((s, c) => s + c.collectedTotal, 0)

  return (
    <PageContainer
      title="Collections"
      description="Track money pooled by tenants and the owner for events, celebrations, and shared buys."
      actions={
        <Button onClick={() => setFormOpen(true)}>
          <Plus className="size-4" />
          New collection
        </Button>
      }
    >
      {collections.isError ? (
        <ErrorState onRetry={collections.refetch} />
      ) : collections.isLoading || !collections.data ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-[210px] rounded-lg" />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard label="Collections" value={collections.data.length} icon={HandCoins} />
            <StatCard
              label="Open"
              value={openCount}
              icon={HandCoins}
              iconClassName="bg-success/10 text-success"
            />
            <StatCard
              label="Collected so far"
              value={formatCurrency(collectedSum)}
              icon={HandCoins}
              iconClassName="bg-info/10 text-info"
            />
          </div>

          <div className="max-w-sm">
            <Input
              placeholder="Search collections…"
              leadingIcon={<Search />}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={HandCoins}
              title={query ? 'No matches' : 'No collections yet'}
              description={
                query
                  ? 'Try a different search.'
                  : 'Start a collection for a puja, party, or a shared purchase.'
              }
              action={!query ? <Button onClick={() => setFormOpen(true)}>New collection</Button> : undefined}
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((c) => (
                <CollectionCard key={c.id} collection={c} />
              ))}
            </div>
          )}
        </div>
      )}

      <CollectionFormModal open={formOpen} onOpenChange={setFormOpen} />
    </PageContainer>
  )
}

function CollectionCard({ collection: c }: { collection: CollectionRow }) {
  const status = collectionStatusBadge(c.status)
  return (
    <Link to={`/admin/collections/${c.id}`} className="block">
      <Card className="h-full transition-colors hover:border-primary/40">
        <CardContent className="flex h-full flex-col p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="truncate font-semibold">{c.title}</h3>
              <Badge variant="secondary" className="mt-1">
                {collectionCategoryLabels[c.category]}
              </Badge>
            </div>
            <Badge variant={status.variant}>{status.label}</Badge>
          </div>

          <div className="mt-4">
            <ContributionProgress collected={c.collectedTotal} expected={c.expectedTotal} />
          </div>

          <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Users className="size-3.5" />
              {c.paidCount}/{c.participantCount} contributed
            </span>
            <span className="flex items-center gap-1.5">
              {c.visibility === 'full' ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
              {c.visibility === 'full' ? 'Shared list' : 'Private'}
            </span>
          </div>

          {c.dueDate && (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
              <CalendarDays className="size-3.5" /> Collect by {formatDate(c.dueDate)}
            </p>
          )}
        </CardContent>
      </Card>
    </Link>
  )
}

type AmountMode = 'same' | 'per-person' | 'any'

function CollectionFormModal({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const tenantOptions = useTenantOptions()

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<CollectionInput>({
    resolver: zodResolver(collectionSchema),
    defaultValues: { title: '', category: 'festival', description: '', dueDate: '', visibility: 'summary' },
  })

  const [includeOwner, setIncludeOwner] = useState(true)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [amountMode, setAmountMode] = useState<AmountMode>('same')
  const [sameAmount, setSameAmount] = useState('')
  const [perAmounts, setPerAmounts] = useState<Record<string, string>>({})

  const resetAll = () => {
    reset()
    setIncludeOwner(true)
    setSelected(new Set())
    setAmountMode('same')
    setSameAmount('')
    setPerAmounts({})
  }

  const toggleTenant = (userId: string) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(userId)) next.delete(userId)
      else next.add(userId)
      return next
    })

  const amountFor = (key: string) => {
    if (amountMode === 'any') return 0
    if (amountMode === 'same') return Number(sameAmount) || 0
    return Number(perAmounts[key]) || 0
  }

  const mutation = useMutation({
    mutationFn: (input: CollectionInput) => {
      const participants: ParticipantPayload[] = []
      if (includeOwner) participants.push({ role: 'owner', expectedAmount: amountFor('owner') })
      for (const userId of selected) {
        participants.push({ role: 'tenant', userId, expectedAmount: amountFor(userId) })
      }
      return createCollection({
        title: input.title,
        category: input.category,
        description: input.description,
        dueDate: input.dueDate || undefined,
        visibility: input.visibility,
        participants,
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminKeys.collections() })
      toast.success('Collection created.')
      resetAll()
      onOpenChange(false)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const onSubmit = (input: CollectionInput) => {
    if (!includeOwner && selected.size === 0) {
      toast.error('Select at least one contributor (or include yourself).')
      return
    }
    mutation.mutate(input)
  }

  const tenants = tenantOptions.data ?? []

  return (
    <Modal
      open={open}
      onOpenChange={(o) => {
        if (!o) resetAll()
        onOpenChange(o)
      }}
    >
      <ModalContent className="max-h-[92vh] overflow-y-auto">
        <ModalHeader>
          <ModalTitle>New collection</ModalTitle>
          <ModalDescription>Set up the event, then choose who contributes.</ModalDescription>
        </ModalHeader>
        <form className="space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
          <FormField label="Title" htmlFor="title" required error={errors.title?.message}>
            <Input id="title" placeholder="Diwali Celebration 2026" error={!!errors.title} {...register('title')} />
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
            <FormField label="Collect by" htmlFor="dueDate" error={errors.dueDate?.message}>
              <Input id="dueDate" type="date" {...register('dueDate')} />
            </FormField>
          </div>

          <FormField label="Description" htmlFor="description" error={errors.description?.message}>
            <Textarea id="description" placeholder="What's this collection for?" {...register('description')} />
          </FormField>

          <FormField
            label="Tenant visibility"
            error={errors.visibility?.message}
          >
            <Select value={watch('visibility')} onValueChange={(v) => setValue('visibility', v as CollectionInput['visibility'])}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="summary">Private — each tenant sees only their own share + totals</SelectItem>
                <SelectItem value="full">Shared — tenants see the full contributor list</SelectItem>
              </SelectContent>
            </Select>
          </FormField>

          {/* Amount mode */}
          <FormField label="Contribution amount">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['same', 'Same for everyone'],
                  ['per-person', 'Set per person'],
                  ['any', 'Any amount'],
                ] as [AmountMode, string][]
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setAmountMode(mode)}
                  className={cn(
                    'rounded-md border px-3 py-1.5 text-sm font-medium transition-colors',
                    amountMode === mode
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border text-muted-foreground hover:bg-accent'
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </FormField>

          {amountMode === 'same' && (
            <FormField label="Amount per contributor (₹)" htmlFor="sameAmount">
              <Input
                id="sameAmount"
                type="number"
                min={0}
                placeholder="500"
                value={sameAmount}
                onChange={(e) => setSameAmount(e.target.value)}
              />
            </FormField>
          )}
          {amountMode === 'any' && (
            <p className="text-xs text-muted-foreground">
              No fixed amount — each contributor can pay whatever they're comfortable with.
            </p>
          )}

          {/* Participants */}
          <div className="space-y-2 rounded-lg border border-border p-3">
            <p className="text-sm font-medium">Contributors</p>

            <label className="flex items-center justify-between gap-3 rounded-md px-1 py-1.5">
              <span className="flex items-center gap-2 text-sm">
                <Checkbox checked={includeOwner} onCheckedChange={(v) => setIncludeOwner(!!v)} />
                Include me (owner)
              </span>
              {amountMode === 'per-person' && includeOwner && (
                <Input
                  type="number"
                  min={0}
                  className="h-8 w-24"
                  placeholder="₹"
                  value={perAmounts['owner'] ?? ''}
                  onChange={(e) => setPerAmounts((p) => ({ ...p, owner: e.target.value }))}
                />
              )}
            </label>

            {tenantOptions.isLoading ? (
              <Skeleton className="h-16 rounded-md" />
            ) : tenants.length === 0 ? (
              <p className="px-1 text-xs text-muted-foreground">No active tenants to add yet.</p>
            ) : (
              <div className="max-h-52 space-y-1 overflow-y-auto">
                {tenants.map((t) => {
                  const checked = selected.has(t.userId)
                  return (
                    <label
                      key={t.userId}
                      className="flex items-center justify-between gap-3 rounded-md px-1 py-1.5 hover:bg-accent"
                    >
                      <span className="flex min-w-0 items-center gap-2 text-sm">
                        <Checkbox checked={checked} onCheckedChange={() => toggleTenant(t.userId)} />
                        <span className="min-w-0">
                          <span className="block truncate">{tenantLabel(t)}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {t.propertyName} · {t.roomNumber}
                          </span>
                        </span>
                      </span>
                      {amountMode === 'per-person' && checked && (
                        <Input
                          type="number"
                          min={0}
                          className="h-8 w-24"
                          placeholder="₹"
                          value={perAmounts[t.userId] ?? ''}
                          onChange={(e) => setPerAmounts((p) => ({ ...p, [t.userId]: e.target.value }))}
                        />
                      )}
                    </label>
                  )
                })}
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              {selected.size + (includeOwner ? 1 : 0)} contributor
              {selected.size + (includeOwner ? 1 : 0) === 1 ? '' : 's'} selected
            </p>
          </div>

          <ModalFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending}>
              Create collection
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  )
}
