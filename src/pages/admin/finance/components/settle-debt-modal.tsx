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
import { settleDebt } from '@/features/finance/api'
import { usePots, useRefreshFinance } from '@/features/finance/queries'
import { settleSchema, type SettleInput } from '@/features/finance/schemas'
import type { Debt, PaymentMethod } from '@/features/finance/types'
import { PAYMENT_METHODS, todayInput } from '@/features/finance/utils'
import { toast } from '@/hooks/use-toast'
import { formatCurrency } from '@/lib/utils'

/**
 * Record a payment against a debt.
 *
 * This is the moment money actually moves: a receivable brings cash into the
 * Main Pot, a payable takes it out of a pot. Raising the debt did neither.
 */
export function SettleDebtModal({
  debt,
  onOpenChange,
}: {
  debt: Debt | null
  onOpenChange: (open: boolean) => void
}) {
  const pots = usePots()
  const refresh = useRefreshFinance()
  const receivable = debt?.direction === 'receivable'

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<SettleInput>({
    resolver: zodResolver(settleSchema),
    defaultValues: { amount: undefined, date: todayInput(), paymentMethod: 'Cash', potId: '', note: '' },
  })

  useEffect(() => {
    if (!debt) return
    reset({
      amount: debt.outstanding,
      date: todayInput(),
      paymentMethod: 'Cash',
      potId: '',
      note: '',
    })
  }, [debt, reset])

  const amount = Number(watch('amount')) || 0
  const outstanding = debt?.outstanding ?? 0
  const tooMuch = amount > outstanding
  const activePots = (pots.data ?? []).filter((p) => p.status !== 'archived')
  const mainPot = activePots.find((p) => p.type === 'main')
  const payFrom = activePots.find((p) => p.id === watch('potId')) ?? mainPot

  const mutation = useMutation({
    mutationFn: (input: SettleInput) =>
      settleDebt(debt!.id, {
        amount: input.amount,
        date: input.date || undefined,
        paymentMethod: input.paymentMethod,
        potId: receivable ? null : input.potId || null,
        note: input.note,
      }),
    onSuccess: () => {
      refresh()
      toast.success(receivable ? 'Payment received.' : 'Payment recorded.')
      onOpenChange(false)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  return (
    <Modal open={!!debt} onOpenChange={onOpenChange}>
      <ModalContent className="max-h-[92vh] overflow-y-auto">
        <ModalHeader>
          <ModalTitle>{receivable ? 'Record money received' : 'Record a payment'}</ModalTitle>
          <ModalDescription>
            {debt &&
              `${formatCurrency(outstanding)} still outstanding ${
                receivable ? 'from' : 'to'
              } ${debt.partyName}.`}
          </ModalDescription>
        </ModalHeader>

        <form className="space-y-4" onSubmit={handleSubmit((v) => mutation.mutate(v))} noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Amount (₹)"
              htmlFor="amount"
              required
              error={
                tooMuch ? `Only ${formatCurrency(outstanding)} is outstanding.` : errors.amount?.message
              }
            >
              <Input
                id="amount"
                type="number"
                min={1}
                step="0.01"
                error={!!errors.amount || tooMuch}
                {...register('amount')}
              />
            </FormField>
            <FormField label="Date" htmlFor="date">
              <Input id="date" type="date" {...register('date')} />
            </FormField>
          </div>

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

          {!receivable && (
            <FormField
              label="Paid out of"
              hint={payFrom ? `${payFrom.name} holds ${formatCurrency(payFrom.available)}.` : undefined}
            >
              <Select
                value={watch('potId') || (mainPot?.id ?? '')}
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
          )}

          <FormField label="Note" htmlFor="note">
            <Input id="note" placeholder="Paid in full" {...register('note')} />
          </FormField>

          <p className="rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
            {receivable
              ? 'This adds the money to the Main Pot and reduces what you are owed.'
              : 'This takes the money out of the pot you chose and reduces what you owe.'}
          </p>

          <ModalFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending} disabled={tooMuch}>
              Record it
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  )
}
