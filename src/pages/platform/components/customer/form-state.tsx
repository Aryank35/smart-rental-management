import { useMemo, useState } from 'react'
import { Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/**
 * A form that knows whether it has been touched.
 *
 * Each tab of the customer screen edits a different slice of the same account,
 * so "is there anything to save here" has to be answerable per tab — otherwise
 * the save bar either nags constantly or hides real unsaved work.
 */
export function useDirtyForm<T extends object>(initial: T) {
  const [value, setValue] = useState<T>(initial)
  const [baseline, setBaseline] = useState<T>(initial)

  const dirty = useMemo(
    () => JSON.stringify(value) !== JSON.stringify(baseline),
    [value, baseline]
  )

  return {
    value,
    dirty,
    /** Update one or more fields. */
    patch: (fields: Partial<T>) => setValue((v) => ({ ...v, ...fields })),
    /** Replace the whole form. */
    set: setValue,
    /** Throw away edits and go back to the last saved state. */
    reset: () => setValue(baseline),
    /** Accept the current values as saved — call after a successful write. */
    commit: () => setBaseline(value),
  }
}

/**
 * The bar that appears along the bottom of a tab once something has changed.
 *
 * It only exists while there is something to save, which is what lets each tab
 * be edited freely without a row of permanently-lit Save buttons implying that
 * work is pending when none is.
 */
export function SaveBar({
  dirty,
  saving,
  onSave,
  onReset,
  label = 'Save changes',
  note,
}: {
  dirty: boolean
  saving?: boolean
  onSave: () => void
  onReset: () => void
  label?: string
  note?: string
}) {
  return (
    <div
      className={cn(
        'sticky bottom-0 z-10 -mx-4 mt-6 border-t border-border bg-background/95 px-4 py-3 backdrop-blur transition-all sm:-mx-6 sm:px-6',
        dirty ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-2 opacity-0'
      )}
      aria-hidden={!dirty}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {note ?? 'You have unsaved changes.'}
        </p>
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={onReset} disabled={saving}>
            <Undo2 /> Discard
          </Button>
          <Button size="sm" onClick={onSave} loading={saving}>
            {label}
          </Button>
        </div>
      </div>
    </div>
  )
}
