import { useEffect } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { ArrowRight } from 'lucide-react'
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
import { allocateMoney } from '@/features/finance/api'
import { usePots, useRefreshFinance } from '@/features/finance/queries'
import { allocateSchema, type AllocateInput } from '@/features/finance/schemas'
import { todayInput } from '@/features/finance/utils'
import { toast } from '@/hooks/use-toast'
import { formatCurrency } from '@/lib/utils'

/**
 * Move money from one pot to another.
 *
 * This is setting money aside, not spending it: the house total is untouched,
 * which the preview below makes explicit so nobody reads an allocation as a
 * cost.
 */
export function AllocateModal({
  open,
  onOpenChange,
  defaultToPotId,
  defaultFromPotId,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  defaultToPotId?: string
  defaultFromPotId?: string
}) {
  const pots = usePots()
  const refresh = useRefreshFinance()

  const active = (pots.data ?? []).filter((p) => p.status !== 'archived')
  const mainPot = active.find((p) => p.type === 'main')

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<AllocateInput>({
    resolver: zodResolver(allocateSchema),
    defaultValues: { fromPotId: '', toPotId: '', amount: undefined, date: todayInput(), note: '' },
  })

  useEffect(() => {
    if (!open) return
    reset({
      fromPotId: defaultFromPotId ?? mainPot?.id ?? '',
      toPotId: defaultToPotId ?? '',
      amount: undefined,
      date: todayInput(),
      note: '',
    })
  }, [open, defaultFromPotId, defaultToPotId, mainPot?.id, reset])

  const fromId = watch('fromPotId')
  const toId = watch('toPotId')
  const amount = Number(watch('amount')) || 0

  const from = active.find((p) => p.id === fromId)
  const to = active.find((p) => p.id === toId)
  const tooMuch = !!from && amount > from.available
  const sameBoth = !!fromId && fromId === toId

  const mutation = useMutation({
    mutationFn: (input: AllocateInput) =>
      allocateMoney({
        fromPotId: input.fromPotId,
        toPotId: input.toPotId,
        amount: input.amount,
        date: input.date || undefined,
        note: input.note,
      }),
    onSuccess: () => {
      refresh()
      toast.success('Money set aside.')
      onOpenChange(false)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent className="max-h-[92vh] overflow-y-auto">
        <ModalHeader>
          <ModalTitle>Set money aside</ModalTitle>
          <ModalDescription>
            Moving money between pots does not spend it — the house still has the same total.
          </ModalDescription>
        </ModalHeader>

        <form className="space-y-4" onSubmit={handleSubmit((v) => mutation.mutate(v))} noValidate>
          <FormField label="From" required error={errors.fromPotId?.message}>
            <Select value={fromId} onValueChange={(v) => setValue('fromPotId', v)}>
              <SelectTrigger>
                <SelectValue placeholder="Choose a pot" />
              </SelectTrigger>
              <SelectContent>
                {active.map((pot) => (
                  <SelectItem key={pot.id} value={pot.id}>
                    {pot.name} · {formatCurrency(pot.available)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          <FormField
            label="To"
            required
            error={sameBoth ? 'Choose two different pots.' : errors.toPotId?.message}
          >
            <Select value={toId} onValueChange={(v) => setValue('toPotId', v)}>
              <SelectTrigger>
                <SelectValue placeholder="Choose a pot" />
              </SelectTrigger>
              <SelectContent>
                {active
                  .filter((pot) => pot.id !== fromId)
                  .map((pot) => (
                    <SelectItem key={pot.id} value={pot.id}>
                      {pot.name} · {formatCurrency(pot.available)}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Amount (₹)"
              htmlFor="amount"
              required
              error={
                tooMuch ? `${from?.name} only holds ${formatCurrency(from.available)}.` : errors.amount?.message
              }
            >
              <Input
                id="amount"
                type="number"
                min={1}
                step="0.01"
                placeholder="5000"
                error={!!errors.amount || tooMuch}
                {...register('amount')}
              />
            </FormField>
            <FormField label="Date" htmlFor="date">
              <Input id="date" type="date" {...register('date')} />
            </FormField>
          </div>

          {from && to && amount > 0 && !tooMuch && (
            <div className="rounded-lg border border-border p-3 text-sm">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span className="truncate">{from.name}</span>
                <ArrowRight className="size-3.5 shrink-0" />
                <span className="truncate">{to.name}</span>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-3 tabular-nums">
                <div>
                  <p className="text-xs text-muted-foreground">{from.name} after</p>
                  <p className="font-semibold">{formatCurrency(from.available - amount)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">{to.name} after</p>
                  <p className="font-semibold">{formatCurrency(to.available + amount)}</p>
                </div>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Total house money is unchanged.
              </p>
            </div>
          )}

          <FormField label="Note" htmlFor="note" error={errors.note?.message}>
            <Input id="note" placeholder="Monthly maintenance allocation" {...register('note')} />
          </FormField>

          <ModalFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending} disabled={tooMuch || sameBoth}>
              Set aside
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  )
}
