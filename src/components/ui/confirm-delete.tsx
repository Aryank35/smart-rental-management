import { useEffect, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Modal,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from '@/components/ui/modal'

interface ConfirmDeleteProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Called when the user types the confirm word and clicks the destructive button. */
  onConfirm: () => void
  loading?: boolean
  title?: string
  /** What is being deleted, shown in the body (e.g. "Greenwood Residency"). */
  itemLabel?: string
  description?: string
  /** The word the user must type to enable deletion. Defaults to "DELETE". */
  confirmWord?: string
  /** Label for the destructive button. */
  actionLabel?: string
}

/**
 * A guarded delete confirmation: the destructive action stays disabled until the
 * user types the exact confirm word (default "DELETE"). Use for any irreversible
 * action so nothing is removed by an accidental click.
 */
export function ConfirmDeleteModal({
  open,
  onOpenChange,
  onConfirm,
  loading,
  title = 'Delete this item?',
  itemLabel,
  description,
  confirmWord = 'DELETE',
  actionLabel = 'Delete',
}: ConfirmDeleteProps) {
  const [text, setText] = useState('')
  const matches = text.trim() === confirmWord

  // Reset the typed text whenever the dialog opens/closes.
  useEffect(() => {
    if (!open) setText('')
  }, [open])

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent>
        <ModalHeader>
          <div className="flex items-center gap-2">
            <span className="flex size-9 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <AlertTriangle className="size-5" />
            </span>
            <ModalTitle>{title}</ModalTitle>
          </div>
          <ModalDescription>
            {description ??
              'This action cannot be undone.'}{' '}
            {itemLabel && (
              <>
                You are about to permanently delete{' '}
                <span className="font-medium text-foreground">{itemLabel}</span>.
              </>
            )}
          </ModalDescription>
        </ModalHeader>

        <div className="space-y-1.5">
          <Label htmlFor="confirm-delete-input">
            Type <span className="font-mono font-semibold text-destructive">{confirmWord}</span> to
            confirm
          </Label>
          <Input
            id="confirm-delete-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={confirmWord}
            autoComplete="off"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && matches && !loading) onConfirm()
            }}
          />
        </div>

        <ModalFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={onConfirm} disabled={!matches} loading={loading}>
            {actionLabel}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  )
}
