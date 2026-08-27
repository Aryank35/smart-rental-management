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
import { createPlannedExpense, updatePlannedExpense } from '@/features/finance/api'
import { useFinanceCategories, usePots, useRefreshFinance } from '@/features/finance/queries'
import { plannedSchema, type PlannedInput } from '@/features/finance/schemas'
import type { PlannedExpense, Recurrence } from '@/features/finance/types'
import {
  currentMonth,
  futureMonthOptions,
  monthLabel,
  recurrenceLabels,
} from '@/features/finance/utils'
import { toast } from '@/hooks/use-toast'

/**
 * Something the owner knows is coming.
 *
 * A plan is never money: it appears in no total and moves nothing until the
 * real expense is recorded against it.
 */
export function PlannedFormModal({
  open,
  onOpenChange,
  editing,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  editing?: PlannedExpense | null
}) {
  const pots = usePots()
  const categories = useFinanceCategories()
  const refresh = useRefreshFinance()

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<PlannedInput>({
    resolver: zodResolver(plannedSchema),
    defaultValues: {
      name: '',
      description: '',
      expectedAmount: undefined,
      dueMonth: currentMonth(),
      potId: '',
      categoryId: '',
      recurrence: 'none',
    },
  })

  useEffect(() => {
    if (!open) return
    reset({
      name: editing?.name ?? '',
      description: editing?.description ?? '',
      expectedAmount: editing ? editing.expectedAmount : undefined,
      dueMonth: editing?.dueMonth ?? currentMonth(),
      potId: editing?.potId ?? '',
      categoryId: editing?.categoryId ?? '',
      recurrence: editing?.recurrence ?? 'none',
    })
  }, [open, editing, reset])

  const mutation = useMutation({
    mutationFn: (input: PlannedInput) => {
      const payload = {
        name: input.name,
        description: input.description,
        expectedAmount: input.expectedAmount,
        dueMonth: input.dueMonth,
        potId: input.potId || null,
        categoryId: input.categoryId || null,
        recurrence: input.recurrence,
      }
      if (editing) return updatePlannedExpense(editing.id, payload)
      return createPlannedExpense(payload)
    },
    onSuccess: () => {
      refresh()
      toast.success(editing ? 'Plan updated.' : 'Plan saved.')
      onOpenChange(false)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent className="max-h-[92vh] overflow-y-auto">
        <ModalHeader>
          <ModalTitle>{editing ? 'Edit plan' : 'Plan an expense'}</ModalTitle>
          <ModalDescription>
            Note what is coming so the money can be set aside. Nothing is counted as spent until it
            actually happens.
          </ModalDescription>
        </ModalHeader>

        <form className="space-y-4" onSubmit={handleSubmit((v) => mutation.mutate(v))} noValidate>
          <FormField label="What is it" htmlFor="name" required error={errors.name?.message}>
            <Input id="name" placeholder="Property tax" error={!!errors.name} {...register('name')} />
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Expected amount (₹)"
              htmlFor="expectedAmount"
              required
              error={errors.expectedAmount?.message}
            >
              <Input
                id="expectedAmount"
                type="number"
                min={1}
                placeholder="10000"
                error={!!errors.expectedAmount}
                {...register('expectedAmount')}
              />
            </FormField>

            <FormField label="Expected in" required error={errors.dueMonth?.message}>
              <Select value={watch('dueMonth')} onValueChange={(v) => setValue('dueMonth', v)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {futureMonthOptions().map((m) => (
                    <SelectItem key={m} value={m}>
                      {monthLabel(m)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Save for it in" hint="Optional — which pot the money is coming from.">
              <Select value={watch('potId') || ''} onValueChange={(v) => setValue('potId', v)}>
                <SelectTrigger>
                  <SelectValue placeholder="No pot yet" />
                </SelectTrigger>
                <SelectContent>
                  {(pots.data ?? [])
                    .filter((p) => p.status !== 'archived')
                    .map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </FormField>

            <FormField label="Repeats">
              <Select
                value={watch('recurrence') ?? 'none'}
                onValueChange={(v) => setValue('recurrence', v as Recurrence)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(recurrenceLabels) as Recurrence[]).map((r) => (
                    <SelectItem key={r} value={r}>
                      {recurrenceLabels[r]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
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
                  .filter((c) => c.kind === 'expense' && c.status === 'active')
                  .map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </FormField>

          <FormField label="Notes" htmlFor="description" error={errors.description?.message}>
            <Textarea
              id="description"
              rows={2}
              placeholder="Annual municipal tax, usually due in December"
              {...register('description')}
            />
          </FormField>

          <ModalFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending}>
              {editing ? 'Save changes' : 'Save plan'}
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  )
}
