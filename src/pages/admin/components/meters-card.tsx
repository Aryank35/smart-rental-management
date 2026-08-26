import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Gauge, Plus, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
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
import { createMeter, deleteMeter, updateMeter } from '@/features/utility/api'
import { useMeters, utilityKeys } from '@/features/utility/queries'
import type { Meter, MeterKind, MeterScope } from '@/features/utility/types'
import { useProperty } from '@/features/admin/queries'
import { toast } from '@/hooks/use-toast'
import { formatDate } from '@/lib/utils'

/** Radix Select cannot hold an empty string value, so "none" needs a token. */
const NO_PARENT = '__none__'

const KIND_LABELS: Record<MeterKind, string> = {
  electricity: 'Electricity',
  water: 'Water',
  common: 'Common',
}

export function MetersCard({ propertyId }: { propertyId: string }) {
  const queryClient = useQueryClient()
  const meters = useMeters(propertyId)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Meter | null>(null)
  const [toDelete, setToDelete] = useState<Meter | null>(null)

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: utilityKeys.meters(propertyId) })
    queryClient.invalidateQueries({ queryKey: utilityKeys.runs(propertyId) })
  }

  const remove = useMutation({
    mutationFn: (id: string) => deleteMeter(id),
    onSuccess: () => {
      invalidate()
      toast.success('Meter removed.')
      setToDelete(null)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const rows = meters.data ?? []

  return (
    <Card>
      <CardHeader className="gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <Gauge className="size-4" /> Meters
          </CardTitle>
          <CardDescription>
            Every provider connection (main meter) and every tenant sub-meter. A property can have
            several main meters, and a unit can have several sub-meters — the tenant is billed for
            all of theirs, each at the rate of the connection feeding it. Previous readings carry
            forward automatically.
          </CardDescription>
        </div>
        <Button
          size="sm"
          onClick={() => {
            setEditing(null)
            setFormOpen(true)
          }}
        >
          <Plus className="size-4" />
          Add meter
        </Button>
      </CardHeader>
      <CardContent>
        {meters.isLoading ? (
          <Skeleton className="h-40 w-full" />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={Gauge}
            title="No meters yet"
            description="Add a main meter for each provider connection, then a sub-meter for each unit."
            className="py-10"
            action={
              <Button
                onClick={() => {
                  setEditing(null)
                  setFormOpen(true)
                }}
              >
                Add meter
              </Button>
            }
          />
        ) : (
          <TableWrapper>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Meter</TableHead>
                  <TableHead className="hidden sm:table-cell">Serves</TableHead>
                  <TableHead className="hidden md:table-cell">Initial</TableHead>
                  <TableHead>Next previous</TableHead>
                  <TableHead className="hidden lg:table-cell">Last billed</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{m.label}</span>
                        <Badge variant={m.scope === 'main' ? 'default' : 'secondary'}>
                          {m.scope === 'main' ? 'Main' : 'Sub'}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">{KIND_LABELS[m.kind]}</p>
                    </TableCell>
                    <TableCell className="hidden text-sm sm:table-cell">
                      {m.scope === 'main'
                        ? 'Whole property'
                        : `${m.unitLabel ?? 'Unit'}${m.tenantName ? ` · ${m.tenantName}` : ''}`}
                      {m.scope === 'sub' && (
                        <p className="text-xs text-muted-foreground">
                          {m.parentMeterId
                            ? `Fed by ${
                                rows.find((r) => r.id === m.parentMeterId)?.label ?? 'a connection'
                              }`
                            : 'Not assigned to a connection'}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="hidden tabular-nums md:table-cell">
                      {m.initialReading}
                    </TableCell>
                    <TableCell className="font-medium tabular-nums">
                      {m.nextPreviousReading}
                    </TableCell>
                    <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">
                      {m.lastReadingDate ? formatDate(m.lastReadingDate) : 'Not billed yet'}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setEditing(m)
                            setFormOpen(true)
                          }}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8 text-destructive hover:text-destructive"
                          aria-label="Delete meter"
                          onClick={() => setToDelete(m)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableWrapper>
        )}
      </CardContent>

      <MeterFormModal
        propertyId={propertyId}
        meter={editing}
        open={formOpen}
        onOpenChange={(o) => {
          setFormOpen(o)
          if (!o) setEditing(null)
        }}
        onSaved={invalidate}
      />
      <ConfirmDeleteModal
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        onConfirm={() => toDelete && remove.mutate(toDelete.id)}
        loading={remove.isPending}
        title="Remove this meter?"
        itemLabel={toDelete?.label}
        actionLabel="Remove meter"
      />
    </Card>
  )
}

function MeterFormModal({
  propertyId,
  meter,
  open,
  onOpenChange,
  onSaved,
}: {
  propertyId: string
  meter: Meter | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}) {
  const property = useProperty(propertyId)
  const meters = useMeters(propertyId)
  const [kind, setKind] = useState<MeterKind>('electricity')
  const [scope, setScope] = useState<MeterScope>('sub')
  const [label, setLabel] = useState('')
  const [unitId, setUnitId] = useState('')
  const [parentMeterId, setParentMeterId] = useState('')
  const [initialReading, setInitialReading] = useState('0')

  useEffect(() => {
    if (!open) return
    setKind(meter?.kind ?? 'electricity')
    setScope(meter?.scope ?? 'sub')
    setLabel(meter?.label ?? '')
    setUnitId(meter?.unitId ?? '')
    setParentMeterId(meter?.parentMeterId ?? '')
    setInitialReading(String(meter?.initialReading ?? 0))
  }, [open, meter])

  const mutation = useMutation({
    mutationFn: () =>
      meter
        ? updateMeter(meter.id, {
            label: label.trim(),
            unitId: scope === 'sub' ? unitId : null,
            parentMeterId: scope === 'sub' ? parentMeterId || null : null,
            // Rejected server-side once the meter has been billed.
            ...(meter.lastReading === null ? { initialReading: Number(initialReading) || 0 } : {}),
          })
        : createMeter({
            propertyId,
            kind,
            scope,
            label: label.trim(),
            unitId: scope === 'sub' ? unitId : null,
            parentMeterId: scope === 'sub' ? parentMeterId || null : null,
            initialReading: Number(initialReading) || 0,
          }),
    onSuccess: () => {
      onSaved()
      toast.success(meter ? 'Meter updated.' : 'Meter added.')
      onOpenChange(false)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const units = property.data?.units ?? []
  // Sub-meters can only hang off a main meter of the same utility.
  const mainOptions = (meters.data ?? []).filter((m) => m.scope === 'main' && m.kind === kind)
  // With several connections the link cannot be guessed, so it is required.
  const needsParent = scope === 'sub' && mainOptions.length > 1
  const canSubmit =
    label.trim().length > 0 && (scope === 'main' || !!unitId) && (!needsParent || !!parentMeterId)
  const baselineLocked = !!meter && meter.lastReading !== null

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent>
        <ModalHeader>
          <ModalTitle>{meter ? 'Edit meter' : 'Add meter'}</ModalTitle>
          <ModalDescription>
            {meter
              ? 'Rename the meter or move it to a different unit.'
              : 'A main meter measures the whole property; a sub-meter measures one unit.'}
          </ModalDescription>
        </ModalHeader>
        <div className="space-y-4">
          {!meter && (
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Measures">
                <Select value={kind} onValueChange={(v) => setKind(v as MeterKind)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(KIND_LABELS).map(([value, text]) => (
                      <SelectItem key={value} value={value}>
                        {text}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField label="Scope">
                <Select
                  value={scope}
                  onValueChange={(v) => {
                    setScope(v as MeterScope)
                    if (v === 'main') setUnitId('')
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="main">Main (whole property)</SelectItem>
                    <SelectItem value="sub">Sub-meter (one unit)</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
            </div>
          )}

          <FormField label="Meter number / label" htmlFor="meter-label" required>
            <Input
              id="meter-label"
              placeholder="SM-102"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
          </FormField>

          {scope === 'sub' && (
            <FormField label="Unit" required>
              <Select value={unitId} onValueChange={setUnitId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select the unit this meter serves" />
                </SelectTrigger>
                <SelectContent>
                  {units.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.label}
                      {u.tenantName ? ` · ${u.tenantName}` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
          )}

          {scope === 'sub' && mainOptions.length > 0 && (
            <FormField
              label="Fed by which connection"
              required={mainOptions.length > 1}
              hint={
                mainOptions.length > 1
                  ? 'Required — this meter’s units are billed at that connection’s rate.'
                  : 'Billed at this property’s only connection.'
              }
            >
              <Select
                value={parentMeterId || NO_PARENT}
                onValueChange={(v) => setParentMeterId(v === NO_PARENT ? '' : v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {mainOptions.length === 1 && (
                    <SelectItem value={NO_PARENT}>{mainOptions[0].label} (only connection)</SelectItem>
                  )}
                  {mainOptions.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
          )}

          <FormField
            label="Initial reading"
            htmlFor="meter-initial"
            hint={
              baselineLocked
                ? 'Locked — the baseline now carries forward from the last finalized reading.'
                : 'The starting point. It is never charged as consumption.'
            }
          >
            <Input
              id="meter-initial"
              type="number"
              value={initialReading}
              disabled={baselineLocked}
              onChange={(e) => setInitialReading(e.target.value)}
            />
          </FormField>

          <ModalFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
              Cancel
            </Button>
            <Button
              loading={mutation.isPending}
              disabled={!canSubmit}
              onClick={() => mutation.mutate()}
            >
              {meter ? 'Save changes' : 'Add meter'}
            </Button>
          </ModalFooter>
        </div>
      </ModalContent>
    </Modal>
  )
}
