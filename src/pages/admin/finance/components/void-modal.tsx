import { useEffect } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { FormField } from '@/components/ui/form-field'
import {
  Modal,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from '@/components/ui/modal'
import { Textarea } from '@/components/ui/textarea'
import { voidTransaction } from '@/features/finance/api'
import { useRefreshFinance } from '@/features/finance/queries'
import { voidSchema, type VoidInput } from '@/features/finance/schemas'
import type { Transaction } from '@/features/finance/types'
import { toast } from '@/hooks/use-toast'
import { formatCurrency, formatDate } from '@/lib/utils'

/**
 * Reverse a record rather than erase it.
 *
 * The row stays on file with the reason attached and drops out of every total.
 * A ledger that can quietly lose entries is not worth keeping.
 */
export function VoidTransactionModal({
  transaction,
  onOpenChange,
}: {
  transaction: Transaction | null
  onOpenChange: (open: boolean) => void
}) {
  const refresh = useRefreshFinance()
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<VoidInput>({ resolver: zodResolver(voidSchema), defaultValues: { reason: '' } })

  useEffect(() => {
    if (transaction) reset({ reason: '' })
  }, [transaction, reset])

  const mutation = useMutation({
    mutationFn: (input: VoidInput) => voidTransaction(transaction!.id, input.reason),
    onSuccess: () => {
      refresh()
      toast.success('Record reversed. It stays on file with your reason.')
      onOpenChange(false)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  return (
    <Modal open={!!transaction} onOpenChange={onOpenChange}>
      <ModalContent>
        <ModalHeader>
          <ModalTitle>Reverse this record?</ModalTitle>
          <ModalDescription>
            It stops counting towards every total, but stays visible with the reason you give — so
            the correction is in the open.
          </ModalDescription>
        </ModalHeader>

        {transaction && (
          <div className="rounded-lg border border-border p-3 text-sm">
            <p className="font-medium">{transaction.description || transaction.categoryName || 'Movement'}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {formatCurrency(transaction.amount)} · {formatDate(transaction.date)}
            </p>
          </div>
        )}

        <form className="space-y-4" onSubmit={handleSubmit((v) => mutation.mutate(v))} noValidate>
          <FormField label="Why is it being reversed" htmlFor="reason" required error={errors.reason?.message}>
            <Textarea
              id="reason"
              rows={2}
              placeholder="Entered twice by mistake"
              {...register('reason')}
            />
          </FormField>

          <ModalFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive" loading={mutation.isPending}>
              Reverse it
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  )
}
