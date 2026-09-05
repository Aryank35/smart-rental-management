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
import { Textarea } from '@/components/ui/textarea'

interface ReasonDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Called with the reason once every gate passes. */
  onConfirm: (reason: string) => void
  loading?: boolean
  title: string
  /** What is being acted on — shown in bold in the body. */
  itemLabel?: string
  description?: string
  /** Extra warning, e.g. what will be deleted alongside it. */
  consequences?: string[]
  /**
   * Text the user must retype before the action unlocks. Reserve this for the
   * genuinely irreversible — asking for it on routine edits teaches people to
   * copy-paste past it without reading.
   */
  confirmText?: string
  actionLabel?: string
  variant?: 'destructive' | 'default'
  /** Minimum characters for the reason. */
  minReason?: number
  reasonLabel?: string
  reasonPlaceholder?: string
}

/**
 * A confirmation that asks *why*, not just *are you sure*.
 *
 * "Are you sure" is answered reflexively; having to type a sentence is not, and
 * the sentence is the part worth keeping — it is what the audit trail shows
 * someone six months later when they ask what happened to a record.
 */
export function ReasonDialog({
  open,
  onOpenChange,
  onConfirm,
  loading,
  title,
  itemLabel,
  description,
  consequences,
  confirmText,
  actionLabel = 'Confirm',
  variant = 'destructive',
  minReason = 4,
  reasonLabel = 'Reason',
  reasonPlaceholder = 'Why is this being done? Kept on the record.',
}: ReasonDialogProps) {
  const [reason, setReason] = useState('')
  const [typed, setTyped] = useState('')

  // Clear on close so a reason is never carried into the next thing deleted.
  useEffect(() => {
    if (!open) {
      setReason('')
      setTyped('')
    }
  }, [open])

  const reasonOk = reason.trim().length >= minReason
  const confirmOk = !confirmText || typed.trim() === confirmText
  const ready = reasonOk && confirmOk && !loading

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent className="sm:max-w-md">
        <ModalHeader>
          <ModalTitle className="flex items-center gap-2">
            {variant === 'destructive' && (
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
                <AlertTriangle className="size-4" />
              </span>
            )}
            {title}
          </ModalTitle>
          {(description || itemLabel) && (
            <ModalDescription>
              {itemLabel && <span className="font-medium text-foreground">{itemLabel}</span>}
              {itemLabel && description ? ' — ' : ''}
              {description}
            </ModalDescription>
          )}
        </ModalHeader>

        {consequences && consequences.length > 0 && (
          <ul className="space-y-1 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm">
            {consequences.map((line, i) => (
              <li key={i} className="flex gap-2">
                <span className="text-destructive">•</span>
                {line}
              </li>
            ))}
          </ul>
        )}

        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="reason-dialog-reason" required>
              {reasonLabel}
            </Label>
            <Textarea
              id="reason-dialog-reason"
              autoFocus
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={reasonPlaceholder}
            />
            {reason.length > 0 && !reasonOk && (
              <p className="text-xs text-destructive">
                Give at least {minReason} characters so the record makes sense later.
              </p>
            )}
          </div>

          {confirmText && (
            <div className="space-y-1.5">
              <Label htmlFor="reason-dialog-confirm" required>
                Type <span className="font-mono font-semibold">{confirmText}</span> to confirm
              </Label>
              <Input
                id="reason-dialog-confirm"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                autoComplete="off"
                spellCheck={false}
              />
            </div>
          )}
        </div>

        <ModalFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
            Cancel
          </Button>
          <Button
            variant={variant}
            disabled={!ready}
            loading={loading}
            onClick={() => onConfirm(reason.trim())}
          >
            {actionLabel}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  )
}
