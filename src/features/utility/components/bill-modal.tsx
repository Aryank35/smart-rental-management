import { createPortal } from 'react-dom'
import { Printer, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Modal, ModalContent } from '@/components/ui/modal'
import { Skeleton } from '@/components/ui/skeleton'
import type { UtilityBillRecord } from '../types'
import { UtilityBillDocument } from './bill-document'

/**
 * A finalized bill, on screen and on paper.
 *
 * The printable copy is portalled to `document.body` rather than printed from
 * inside the dialog: the dialog is `position: fixed`, transformed and
 * scrollable, and printing through an ancestor like that clips everything past
 * the first page. As a direct child of body it simply flows onto as many pages
 * as it needs. On screen that copy sits off-canvas (see `#print-root` in
 * index.css); in print it is the only thing left.
 */
export function UtilityBillModal({
  bill,
  loading,
  open,
  onClose,
}: {
  bill: UtilityBillRecord | undefined
  loading?: boolean
  open: boolean
  onClose: () => void
}) {
  return (
    <>
      <Modal open={open} onOpenChange={(o) => !o && onClose()}>
        <ModalContent className="max-h-[90vh] max-w-3xl overflow-y-auto" hideClose>
          {loading || !bill ? (
            <div className="space-y-3">
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-40 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3 border-b border-border pb-3">
                <div>
                  <h2 className="text-base font-semibold">{bill.periodLabel} bill</h2>
                  <p className="text-xs text-muted-foreground">
                    {bill.tenantName} · Unit {bill.roomNumber}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" onClick={() => window.print()}>
                    <Printer className="size-4" />
                    Print / Save as PDF
                  </Button>
                  <Button variant="ghost" size="icon" aria-label="Close" onClick={onClose}>
                    <X className="size-4" />
                  </Button>
                </div>
              </div>

              <div className="rounded-lg border border-border bg-card p-4 sm:p-6">
                <UtilityBillDocument bill={bill} />
              </div>
            </>
          )}
        </ModalContent>
      </Modal>

      {open && bill
        ? createPortal(
            <div id="print-root" aria-hidden>
              <UtilityBillDocument bill={bill} />
            </div>,
            document.body
          )
        : null}
    </>
  )
}
