import { useEffect } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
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
import { useTenantOptions } from '@/features/admin/queries'
import { createDebt, updateDebt } from '@/features/finance/api'
import { useFinanceCategories, useRefreshFinance } from '@/features/finance/queries'
import { debtSchema, type DebtInput } from '@/features/finance/schemas'
import type { Debt, DebtDirection } from '@/features/finance/types'
import { toast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'

const NOBODY = 'none'

/**
 * Record what someone owes the house, or what the house owes someone.
 *
 * Raising a debt moves no money — it is a note of what is outstanding. Cash
 * only changes when it is settled.
 */
export function DebtFormModal({
  open,
  onOpenChange,
  editing,
  defaultDirection = 'receivable',
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  editing?: Debt | null
  defaultDirection?: DebtDirection
}) {
  const tenants = useTenantOptions()
  const categories = useFinanceCategories()
  const refresh = useRefreshFinance()

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<DebtInput>({
    resolver: zodResolver(debtSchema),
    defaultValues: {
      direction: defaultDirection,
      tenantId: '',
      partyName: '',
      amount: undefined,
      categoryId: '',
      description: '',
      dueDate: '',
    },
  })

  useEffect(() => {
    if (!open) return
    reset({
      direction: editing?.direction ?? defaultDirection,
      tenantId: editing?.tenantId ?? '',
      partyName: editing?.partyName ?? '',
      amount: editing ? editing.amount : undefined,
      categoryId: editing?.categoryId ?? '',
      description: editing?.description ?? '',
      dueDate: editing?.dueDate ? editing.dueDate.slice(0, 10) : '',
    })
  }, [open, editing, defaultDirection, reset])

  const direction = watch('direction')
  const tenantId = watch('tenantId')
  const receivable = direction === 'receivable'

  const mutation = useMutation({
    mutationFn: (input: DebtInput) => {
      const payload = {
        tenantId: input.tenantId || null,
        partyName: input.partyName,
        amount: input.amount,
        categoryId: input.categoryId || null,
        description: input.description,
        dueDate: input.dueDate || null,
      }
      if (editing) return updateDebt(editing.id, payload)
      return createDebt({ ...payload, direction: input.direction })
    },
    onSuccess: () => {
      refresh()
      toast.success(editing ? 'Record updated.' : 'Recorded.')
      onOpenChange(false)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent className="max-h-[92vh] overflow-y-auto">
        <ModalHeader>
          <ModalTitle>{editing ? 'Edit record' : receivable ? 'Owed to you' : 'You owe'}</ModalTitle>
          <ModalDescription>
            Nothing moves yet — this only notes what is outstanding. Cash changes when it is
            settled.
          </ModalDescription>
        </ModalHeader>

        <form className="space-y-4" onSubmit={handleSubmit((v) => mutation.mutate(v))} noValidate>
          {!editing && (
            <FormField label="Which way round">
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ['receivable', 'Owed to you'],
                    ['payable', 'You owe'],
                  ] as [DebtDirection, string][]
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setValue('direction', value)}
                    className={cn(
                      'rounded-md border px-3 py-2 text-sm font-medium transition-colors',
                      direction === value
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border text-muted-foreground hover:bg-accent'
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </FormField>
          )}

          {receivable && (
            <FormField label="Tenant" hint="Or leave blank and type a name below.">
              <Select
                value={tenantId || NOBODY}
                onValueChange={(v) => setValue('tenantId', v === NOBODY ? '' : v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NOBODY}>Someone else</SelectItem>
                  {(tenants.data ?? []).map((t) => (
                    <SelectItem key={t.userId} value={t.userId}>
                      {t.name} · {t.roomNumber}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
          )}

          {(!receivable || !tenantId) && (
            <FormField
              label={receivable ? 'Who owes you' : 'Who you owe'}
              htmlFor="partyName"
              required
              error={errors.partyName?.message}
            >
              <Input
                id="partyName"
                placeholder={receivable ? 'Neighbour' : 'Plumber'}
                error={!!errors.partyName}
                {...register('partyName')}
              />
            </FormField>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Amount (₹)" htmlFor="amount" required error={errors.amount?.message}>
              <Input
                id="amount"
                type="number"
                min={1}
                step="0.01"
                placeholder="3000"
                error={!!errors.amount}
                {...register('amount')}
              />
            </FormField>
            <FormField label="Due by" htmlFor="dueDate">
              <Input id="dueDate" type="date" {...register('dueDate')} />
            </FormField>
          </div>

          <FormField label="Category">
            <Select
              value={watch('categoryId') || ''}
              onValueChange={(v) => setValue('categoryId', v)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Choose a category" />
              </SelectTrigger>
              <SelectContent>
                {(categories.data ?? [])
                  .filter((c) => c.status === 'active')
                  .map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </FormField>

          <FormField label="What it is for" htmlFor="description" error={errors.description?.message}>
            <Textarea
              id="description"
              rows={2}
              placeholder="Tap repair recovered from the tenant"
              {...register('description')}
            />
          </FormField>

          <ModalFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending}>
              {editing ? 'Save changes' : 'Record it'}
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  )
}
