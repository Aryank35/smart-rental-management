import { useEffect, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { RotateCcw, TriangleAlert } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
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
import { markBillUnpaid } from '@/features/admin/api'
import { toast } from '@/hooks/use-toast'
import { formatCurrency } from '@/lib/utils'

const MIN_REASON = 4

/**
 * Reverse a payment recorded by mistake. The note is required and stored on the
 * bill's audit trail, so the ledger always explains why money moved back out.
 */
export function MarkUnpaidModal({
  bill,
  onClose,
  onDone,
}: {
  bill: { id: string; label: string; amount: number } | null
  onClose: () => void
  onDone: () => void
}) {
  const [reason, setReason] = useState('')

  useEffect(() => {
    if (bill) setReason('')
  }, [bill])

  const mutation = useMutation({
    mutationFn: () => markBillUnpaid(bill!.id, reason.trim()),
    onSuccess: () => {
      onDone()
      toast.success('Payment reversed. The bill is due again.')
      onClose()
    },
    onError: (err: Error) => toast.error(err.message),
  })

  return (
    <Modal open={!!bill} onOpenChange={(o) => !o && onClose()}>
      <ModalContent>
        <ModalHeader>
          <div className="flex items-center gap-2">
            <span className="flex size-9 items-center justify-center rounded-full bg-warning/10 text-warning">
              <RotateCcw className="size-5" />
            </span>
            <ModalTitle>Mark this bill unpaid?</ModalTitle>
          </div>
          <ModalDescription>
            {bill ? `${bill.label} · ${formatCurrency(bill.amount)}` : ''}
          </ModalDescription>
        </ModalHeader>

        <FormField
          label="Why is this payment being reversed?"
          htmlFor="unpaid-reason"
          required
          hint="Kept on the bill’s audit trail with your name and the time."
        >
          <Textarea
            id="unpaid-reason"
            placeholder="e.g. Recorded against the wrong tenant · cheque bounced · duplicate entry"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </FormField>

        <Alert variant="warning">
          <TriangleAlert className="size-4" />
          <AlertDescription>
            The bill returns to due (or overdue) and drops out of the payments ledger. The tenant
            will see it as outstanding again.
          </AlertDescription>
        </Alert>

        <ModalFooter>
          <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            loading={mutation.isPending}
            disabled={reason.trim().length < MIN_REASON}
            onClick={() => mutation.mutate()}
          >
            Mark unpaid
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  )
}
