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
import { createPot, updatePot, type PotPayload } from '@/features/finance/api'
import { useFinanceCategories, usePots, useRefreshFinance } from '@/features/finance/queries'
import { potSchema, type PotInput } from '@/features/finance/schemas'
import type { Pot, PotType } from '@/features/finance/types'
import {
  POT_COLORS,
  POT_ICON_NAMES,
  accentOf,
  potIcon,
  potTypeHints,
  potTypeLabels,
} from '@/features/finance/utils'
import { toast } from '@/hooks/use-toast'
import { cn, formatCurrency } from '@/lib/utils'

type EditablePotType = Exclude<PotType, 'main'>
const POT_TYPES: EditablePotType[] = ['expense', 'savings', 'owner', 'emergency']

/**
 * Create a pot, or change one that exists.
 *
 * An opening allocation is deliberately a real transfer out of the Main Pot
 * rather than a starting balance typed onto the pot — money the house never
 * received must not be able to appear here.
 */
export function PotFormModal({
  open,
  onOpenChange,
  editing,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  editing?: Pot | null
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
  } = useForm<PotInput>({
    resolver: zodResolver(potSchema),
    defaultValues: {
      name: '',
      description: '',
      type: 'expense',
      categoryId: '',
      targetAmount: undefined,
      targetDate: '',
      icon: 'Wallet',
      color: 'primary',
      initialAllocation: undefined,
    },
  })

  useEffect(() => {
    if (!open) return
    reset({
      name: editing?.name ?? '',
      description: editing?.description ?? '',
      type: (editing?.type as EditablePotType) ?? 'expense',
      categoryId: editing?.categoryId ?? '',
      targetAmount: editing?.targetAmount || undefined,
      targetDate: editing?.targetDate ? editing.targetDate.slice(0, 10) : '',
      icon: editing?.icon ?? 'Wallet',
      color: editing?.color ?? 'primary',
      initialAllocation: undefined,
    })
  }, [open, editing, reset])

  const type = watch('type')
  const icon = watch('icon') ?? 'Wallet'
  const color = watch('color') ?? 'primary'
  const initial = Number(watch('initialAllocation')) || 0

  const mainPot = (pots.data ?? []).find((p) => p.type === 'main')
  const mainAvailable = mainPot?.available ?? 0
  const expenseCategories = (categories.data ?? []).filter(
    (c) => c.kind === 'expense' && c.status === 'active'
  )

  const mutation = useMutation({
    mutationFn: (input: PotInput) => {
      const payload: PotPayload = {
        name: input.name,
        description: input.description,
        type: input.type,
        categoryId: input.categoryId || null,
        targetAmount: input.targetAmount ?? 0,
        targetDate: input.targetDate || null,
        icon: input.icon,
        color: input.color,
      }
      if (editing) return updatePot(editing.id, payload)
      return createPot({ ...payload, initialAllocation: input.initialAllocation ?? 0 })
    },
    onSuccess: () => {
      refresh()
      toast.success(editing ? 'Pot updated.' : 'Pot created.')
      onOpenChange(false)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const tooMuch = !editing && initial > mainAvailable

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent className="max-h-[92vh] overflow-y-auto">
        <ModalHeader>
          <ModalTitle>{editing ? `Edit ${editing.name}` : 'New pot'}</ModalTitle>
          <ModalDescription>
            {editing
              ? 'Rename it, re-target it, or give it a different look.'
              : 'Set money aside for something specific, so you always know what is spoken for.'}
          </ModalDescription>
        </ModalHeader>

        <form className="space-y-4" onSubmit={handleSubmit((v) => mutation.mutate(v))} noValidate>
          <FormField label="Name" htmlFor="name" required error={errors.name?.message}>
            <Input
              id="name"
              placeholder="House Painting"
              error={!!errors.name}
              {...register('name')}
            />
          </FormField>

          <FormField label="What it is for" hint={potTypeHints[type as EditablePotType]}>
            <Select value={type} onValueChange={(v) => setValue('type', v as EditablePotType)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {POT_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {potTypeLabels[t]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Target amount (₹)"
              htmlFor="targetAmount"
              hint="Optional — what you are saving towards."
              error={errors.targetAmount?.message}
            >
              <Input
                id="targetAmount"
                type="number"
                min={0}
                placeholder="30000"
                {...register('targetAmount')}
              />
            </FormField>
            <FormField label="Needed by" htmlFor="targetDate">
              <Input id="targetDate" type="date" {...register('targetDate')} />
            </FormField>
          </div>

          {!editing && (
            <FormField
              label="Put in now (₹)"
              htmlFor="initialAllocation"
              hint={`Moved out of the Main Pot, which holds ${formatCurrency(mainAvailable)}.`}
              error={tooMuch ? `The Main Pot only holds ${formatCurrency(mainAvailable)}.` : undefined}
            >
              <Input
                id="initialAllocation"
                type="number"
                min={0}
                placeholder="5000"
                error={tooMuch}
                {...register('initialAllocation')}
              />
            </FormField>
          )}

          <FormField label="Default expense category" hint="Optional — used when spending from here.">
            <Select
              value={watch('categoryId') || ''}
              onValueChange={(v) => setValue('categoryId', v)}
            >
              <SelectTrigger>
                <SelectValue placeholder="None" />
              </SelectTrigger>
              <SelectContent>
                {expenseCategories.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          <FormField label="Icon">
            <div className="flex flex-wrap gap-1.5">
              {POT_ICON_NAMES.map((name) => {
                const Icon = potIcon(name)
                const active = icon === name
                return (
                  <button
                    key={name}
                    type="button"
                    aria-label={name}
                    onClick={() => setValue('icon', name)}
                    className={cn(
                      'flex size-9 items-center justify-center rounded-md border transition-colors',
                      active
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border text-muted-foreground hover:bg-accent'
                    )}
                  >
                    <Icon className="size-4" />
                  </button>
                )
              })}
            </div>
          </FormField>

          <FormField label="Colour">
            <div className="flex flex-wrap gap-1.5">
              {POT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={c}
                  onClick={() => setValue('color', c)}
                  className={cn(
                    'flex size-9 items-center justify-center rounded-md border-2 transition-colors',
                    accentOf(c).chip,
                    color === c ? 'border-foreground' : 'border-transparent'
                  )}
                >
                  <span className={cn('size-3 rounded-full', accentOf(c).bar)} />
                </button>
              ))}
            </div>
          </FormField>

          <FormField label="Notes" htmlFor="description" error={errors.description?.message}>
            <Textarea
              id="description"
              rows={2}
              placeholder="Exterior painting planned for October"
              {...register('description')}
            />
          </FormField>

          <ModalFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending} disabled={tooMuch}>
              {editing ? 'Save changes' : 'Create pot'}
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  )
}
