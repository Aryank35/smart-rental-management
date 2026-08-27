import { useEffect } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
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
import { useProperties, useTenantOptions } from '@/features/admin/queries'
import {
  createExpense,
  createIncome,
  createWithdrawal,
  updateTransaction,
  type MovementPayload,
} from '@/features/finance/api'
import { useFinanceCategories, usePots, useRefreshFinance } from '@/features/finance/queries'
import { movementSchema, type MovementInput } from '@/features/finance/schemas'
import type { PaymentMethod, Scope, Transaction } from '@/features/finance/types'
import { PAYMENT_METHODS, scopeLabels, todayInput } from '@/features/finance/utils'
import { toast } from '@/hooks/use-toast'
import { formatCurrency } from '@/lib/utils'

export type MovementKind = 'income' | 'expense' | 'withdrawal'

const copy: Record<MovementKind, { title: string; description: string; action: string }> = {
  income: {
    title: 'Record money in',
    description:
      'Money the house received outside of a tenant bill. Rent and utility payments come across on their own.',
    action: 'Save income',
  },
  expense: {
    title: 'Record money spent',
    description: 'Money that actually left the house — pick the pot it came out of.',
    action: 'Save expense',
  },
  withdrawal: {
    title: 'Record an owner withdrawal',
    description: 'Money you took for yourself. It reduces cash, but is not a cost of the house.',
    action: 'Save withdrawal',
  },
}

interface MovementModalProps {
  kind: MovementKind
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Pre-select a pot, e.g. when spending from the pot's own screen. */
  defaultPotId?: string
  /** Fulfil a planned expense — marks the plan recorded once saved. */
  plannedExpenseId?: string
  /** Editing an existing hand-entered row instead of creating a new one. */
  editing?: Transaction | null
}

/**
 * One form for money in, money spent and owner withdrawals.
 *
 * They differ only in which pot side they touch and whether a tenant can be
 * charged, so a single form keeps the three consistent — the same fields in the
 * same order, whichever the owner is recording.
 */
export function MovementModal({
  kind,
  open,
  onOpenChange,
  defaultPotId,
  plannedExpenseId,
  editing,
}: MovementModalProps) {
  const pots = usePots()
  const categories = useFinanceCategories()
  const tenants = useTenantOptions()
  const properties = useProperties()
  const refresh = useRefreshFinance()

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<MovementInput>({
    resolver: zodResolver(movementSchema),
    defaultValues: {
      amount: undefined,
      date: todayInput(),
      potId: defaultPotId ?? '',
      categoryId: '',
      scope: kind === 'withdrawal' ? 'owner' : 'common',
      tenantId: '',
      propertyId: '',
      paymentMethod: 'Cash',
      description: '',
      recoverable: false,
    },
  })

  // Reopening the form — or opening it to edit — starts from the right values.
  useEffect(() => {
    if (!open) return
    reset({
      amount: editing ? editing.amount : undefined,
      date: editing ? editing.date.slice(0, 10) : todayInput(),
      potId: editing
        ? ((editing.direction === 'in' ? editing.toPotId : editing.fromPotId) ?? '')
        : (defaultPotId ?? ''),
      categoryId: editing?.categoryId ?? '',
      scope: editing?.scope ?? (kind === 'withdrawal' ? 'owner' : 'common'),
      tenantId: editing?.tenantId ?? '',
      propertyId: editing?.propertyId ?? '',
      paymentMethod: editing?.paymentMethod ?? 'Cash',
      description: editing?.description ?? '',
      recoverable: editing?.recoverable ?? false,
    })
  }, [open, editing, defaultPotId, kind, reset])

  const scope = watch('scope')
  const recoverable = watch('recoverable')
  const amount = Number(watch('amount')) || 0
  const potId = watch('potId')

  const activePots = (pots.data ?? []).filter((p) => p.status !== 'archived')
  const mainPot = activePots.find((p) => p.type === 'main')
  const selectedPot = activePots.find((p) => p.id === potId) ?? (kind === 'income' ? mainPot : undefined)
  const categoryKind = kind === 'income' ? 'income' : 'expense'
  const relevantCategories = (categories.data ?? []).filter(
    (c) => c.kind === categoryKind && c.status === 'active'
  )

  /** Warn, never block: spending past an allocation is the owner's call. */
  const willOverspend =
    kind !== 'income' && !!selectedPot && amount > 0 && amount > selectedPot.available

  const mutation = useMutation({
    // The three kinds return different shapes; nothing here reads the result,
    // so the union is collapsed rather than branched on.
    mutationFn: async (input: MovementInput): Promise<void> => {
      const payload: MovementPayload = {
        amount: input.amount,
        date: input.date || undefined,
        potId: input.potId || null,
        categoryId: input.categoryId || null,
        propertyId: input.propertyId || null,
        scope: input.scope,
        tenantId: input.scope === 'tenant' ? input.tenantId || null : null,
        paymentMethod: input.paymentMethod,
        description: input.description,
      }
      if (editing) {
        await updateTransaction(editing.id, payload)
      } else if (kind === 'income') {
        await createIncome(payload)
      } else if (kind === 'withdrawal') {
        await createWithdrawal(payload)
      } else {
        await createExpense({
          ...payload,
          recoverable: input.scope === 'tenant' ? !!input.recoverable : false,
          plannedExpenseId: plannedExpenseId ?? null,
        })
      }
    },
    onSuccess: () => {
      refresh()
      toast.success(editing ? 'Record updated.' : `${copy[kind].title.replace('Record ', '')} saved.`)
      onOpenChange(false)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const text = copy[kind]

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent className="max-h-[92vh] overflow-y-auto">
        <ModalHeader>
          <ModalTitle>{editing ? 'Edit record' : text.title}</ModalTitle>
          <ModalDescription>
            {editing ? 'Change the details — every balance follows automatically.' : text.description}
          </ModalDescription>
        </ModalHeader>

        <form className="space-y-4" onSubmit={handleSubmit((v) => mutation.mutate(v))} noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Amount (₹)" htmlFor="amount" required error={errors.amount?.message}>
              <Input
                id="amount"
                type="number"
                min={1}
                step="0.01"
                placeholder="2500"
                error={!!errors.amount}
                {...register('amount')}
              />
            </FormField>
            <FormField label="Date" htmlFor="date" error={errors.date?.message}>
              <Input id="date" type="date" {...register('date')} />
            </FormField>
          </div>

          <FormField
            label={kind === 'income' ? 'Into which pot' : 'Paid out of'}
            hint={
              selectedPot
                ? kind === 'income'
                  ? `${selectedPot.name} currently holds ${formatCurrency(selectedPot.available)}.`
                  : `${selectedPot.name} has ${formatCurrency(selectedPot.available)} left.`
                : undefined
            }
          >
            <Select
              value={potId || (mainPot?.id ?? '')}
              onValueChange={(v) => setValue('potId', v)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Main House Pot" />
              </SelectTrigger>
              <SelectContent>
                {activePots.map((pot) => (
                  <SelectItem key={pot.id} value={pot.id}>
                    {pot.name} · {formatCurrency(pot.available)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          {willOverspend && (
            <p className="rounded-md bg-warning/10 px-3 py-2 text-xs text-warning">
              This is {formatCurrency(amount - (selectedPot?.available ?? 0))} more than{' '}
              {selectedPot?.name} holds. It will be recorded and the pot shown as overspent.
            </p>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Category">
              <Select
                value={watch('categoryId') || ''}
                onValueChange={(v) => setValue('categoryId', v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Choose a category" />
                </SelectTrigger>
                <SelectContent>
                  {relevantCategories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <FormField label="Payment method">
              <Select
                value={watch('paymentMethod') ?? 'Cash'}
                onValueChange={(v) => setValue('paymentMethod', v as PaymentMethod)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAYMENT_METHODS.map((m) => (
                    <SelectItem key={m} value={m}>
                      {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
          </div>

          {kind !== 'withdrawal' && (
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Who it was for" hint="Common means the whole house.">
                <Select value={scope ?? 'common'} onValueChange={(v) => setValue('scope', v as Scope)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(['common', 'property', 'tenant', 'owner'] as Scope[]).map((s) => (
                      <SelectItem key={s} value={s}>
                        {scopeLabels[s]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>

              {scope === 'tenant' ? (
                <FormField label="Tenant" error={errors.tenantId?.message}>
                  <Select
                    value={watch('tenantId') || ''}
                    onValueChange={(v) => setValue('tenantId', v)}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Choose a tenant" />
                    </SelectTrigger>
                    <SelectContent>
                      {(tenants.data ?? []).map((t) => (
                        <SelectItem key={t.userId} value={t.userId}>
                          {t.name} · {t.roomNumber}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
              ) : (
                <FormField label="Property" hint="Optional — tag it to one property.">
                  <Select
                    value={watch('propertyId') || ''}
                    onValueChange={(v) => setValue('propertyId', v)}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Whole house" />
                    </SelectTrigger>
                    <SelectContent>
                      {(properties.data ?? []).map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
              )}
            </div>
          )}

          {kind === 'expense' && scope === 'tenant' && !editing && (
            <label className="flex items-start gap-2.5 rounded-lg border border-border p-3">
              <Checkbox
                checked={!!recoverable}
                onCheckedChange={(v) => setValue('recoverable', !!v)}
                className="mt-0.5"
              />
              <span className="text-sm">
                Get this back from the tenant
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  Records the spend as a house expense and raises{' '}
                  {amount > 0 ? formatCurrency(amount) : 'the amount'} as owed to you.
                </span>
              </span>
            </label>
          )}

          <FormField label="What was it for" htmlFor="description" error={errors.description?.message}>
            <Textarea
              id="description"
              rows={2}
              placeholder={kind === 'income' ? 'Sale of scrap' : 'Water pump repair'}
              {...register('description')}
            />
          </FormField>

          <ModalFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending}>
              {editing ? 'Save changes' : text.action}
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  )
}
