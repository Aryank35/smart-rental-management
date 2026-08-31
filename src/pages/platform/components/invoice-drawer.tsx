import { useState } from 'react'
import { Ban, History, Pencil, Plus, RotateCcw, Trash2, Undo2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer'
import { FormField } from '@/components/ui/form-field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { ReasonDialog } from '@/components/ui/reason-dialog'
import {
  useDeleteInvoice,
  useMarkInvoicePaid,
  useReverseInvoicePayment,
  useUpdateInvoice,
  useVoidInvoice,
} from '@/features/platform/queries'
import type { Invoice, InvoiceAuditEntry } from '@/features/platform/types'
import { cn, formatCurrency, formatDate, relativeTime } from '@/lib/utils'
import { MoneyInput, StatusPill } from './platform-ui'

const METHODS = ['Bank transfer', 'UPI', 'Card', 'Cheque', 'Cash']

/**
 * One invoice, and everything that can still be done to it.
 *
 * The important case is a paid invoice. Recording a payment used to be the last
 * thing that could happen to a bill, which meant a wrong method or a mistyped
 * reference was permanent. Here a payment can be corrected in place, or
 * reversed with a reason — and reversing is what unlocks editing the invoice
 * itself, so the record and the money can never quietly disagree.
 */
export function InvoiceDrawer({
  invoice,
  onOpenChange,
}: {
  invoice: Invoice | null
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Drawer open={!!invoice} onOpenChange={onOpenChange}>
      <DrawerContent side="right" className="w-full max-w-2xl overflow-y-auto sm:max-w-2xl">
        {invoice && <InvoiceBody key={invoice.id} invoice={invoice} />}
      </DrawerContent>
    </Drawer>
  )
}

function InvoiceBody({ invoice }: { invoice: Invoice }) {
  const paid = invoice.status === 'paid'
  const voided = invoice.status === 'void'

  return (
    <>
      <DrawerHeader className="border-b border-border pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <DrawerTitle className="font-mono">{invoice.number}</DrawerTitle>
          <StatusPill status={invoice.status} />
        </div>
        <DrawerDescription>
          {invoice.orgName} · {invoice.period} · issued{' '}
          {invoice.issuedAt ? formatDate(invoice.issuedAt) : '—'}
        </DrawerDescription>
      </DrawerHeader>

      <div className="space-y-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg border border-border bg-muted/30 p-4">
          <span className="text-sm text-muted-foreground">Total</span>
          <span className="text-2xl font-bold tracking-tight tabular-nums">
            {formatCurrency(invoice.total)}
          </span>
        </div>

        {paid ? (
          <PaymentSection invoice={invoice} />
        ) : voided ? (
          <p className="rounded-lg border border-border bg-muted/30 p-4 text-sm text-muted-foreground">
            This invoice was voided. It stays on the record but is not counted anywhere.
          </p>
        ) : (
          <UnpaidSection invoice={invoice} />
        )}

        <LinesSection invoice={invoice} />

        {invoice.audit.length > 0 && <HistorySection audit={invoice.audit} />}

        {!paid && <DeleteInvoiceSection invoice={invoice} />}
      </div>
    </>
  )
}

/* ------------------------------ paid invoice ----------------------------- */

function PaymentSection({ invoice }: { invoice: Invoice }) {
  const [correcting, setCorrecting] = useState(false)
  const [reversing, setReversing] = useState(false)
  const [method, setMethod] = useState(invoice.method || 'Bank transfer')
  const [reference, setReference] = useState(invoice.reference)
  const [paidAt, setPaidAt] = useState(invoice.paidAt ? invoice.paidAt.slice(0, 10) : '')
  const [reason, setReason] = useState('')

  const correct = useMarkInvoicePaid()
  const reverse = useReverseInvoicePayment(() => {
    setReversing(false)
    setReason('')
  })

  return (
    <section className="space-y-3 rounded-lg border border-success/30 bg-success/5 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-success">Payment recorded</h3>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {invoice.method || 'Payment'}
            {invoice.paidAt && ` on ${formatDate(invoice.paidAt)}`}
            {invoice.reference && ` · ref ${invoice.reference}`}
          </p>
        </div>
        {!correcting && !reversing && (
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setCorrecting(true)}>
              <Pencil /> Correct
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setReversing(true)}>
              <Undo2 /> Reverse
            </Button>
          </div>
        )}
      </div>

      {correcting && (
        <div className="space-y-3 border-t border-success/20 pt-3">
          <p className="text-xs text-muted-foreground">
            Fix how the payment was recorded. The money still counts as received — only these
            details change.
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            <FormField label="Method">
              <Select value={method} onValueChange={setMethod}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {METHODS.map((m) => (
                    <SelectItem key={m} value={m}>
                      {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="Reference">
              <Input value={reference} onChange={(e) => setReference(e.target.value)} />
            </FormField>
            <FormField label="Received on">
              <Input type="date" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} />
            </FormField>
          </div>
          <div className="flex gap-2">
            <Button
              size="sm"
              loading={correct.isPending}
              onClick={() =>
                correct.mutate(
                  { id: invoice.id, input: { method, reference, paidAt: paidAt || null } },
                  { onSuccess: () => setCorrecting(false) }
                )
              }
            >
              Save correction
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setCorrecting(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {reversing && (
        <div className="space-y-3 border-t border-success/20 pt-3">
          <p className="text-xs text-muted-foreground">
            Reversing puts this invoice back to outstanding and lets it be edited again. The reason
            is kept on the invoice permanently.
          </p>
          <div className="space-y-1.5">
            <Label htmlFor="reverse-reason">Why is this being reversed?</Label>
            <Input
              id="reverse-reason"
              autoFocus
              placeholder="Recorded against the wrong invoice"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="destructive"
              disabled={reason.trim().length < 4}
              loading={reverse.isPending}
              onClick={() => reverse.mutate({ id: invoice.id, reason: reason.trim() })}
            >
              <RotateCcw /> Reverse payment
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setReversing(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </section>
  )
}

/* ----------------------------- unpaid invoice ---------------------------- */

function UnpaidSection({ invoice }: { invoice: Invoice }) {
  const [method, setMethod] = useState('Bank transfer')
  const [reference, setReference] = useState('')
  const [paidAt, setPaidAt] = useState('')
  const mark = useMarkInvoicePaid()
  const voidIt = useVoidInvoice()

  return (
    <section className="space-y-3 rounded-lg border border-border p-4">
      <div>
        <h3 className="text-sm font-semibold">Record a payment</h3>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {invoice.dueAt ? `Due ${formatDate(invoice.dueAt)}.` : 'No due date set.'} Anything
          recorded here can be corrected or reversed later.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <FormField label="Method">
          <Select value={method} onValueChange={setMethod}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {METHODS.map((m) => (
                <SelectItem key={m} value={m}>
                  {m}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="Reference" hint="UTR, cheque number">
          <Input value={reference} onChange={(e) => setReference(e.target.value)} />
        </FormField>
        <FormField label="Received on" hint="Defaults to today">
          <Input type="date" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} />
        </FormField>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          loading={mark.isPending}
          onClick={() =>
            mark.mutate({ id: invoice.id, input: { method, reference, paidAt: paidAt || null } })
          }
        >
          Mark paid
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="text-muted-foreground hover:text-destructive"
          loading={voidIt.isPending}
          onClick={() => voidIt.mutate(invoice.id)}
        >
          <Ban /> Void invoice
        </Button>
      </div>
    </section>
  )
}

/**
 * Removing an invoice outright.
 *
 * Only offered while it is unpaid — voiding keeps a settled invoice visible
 * but out of the figures, which is what accounting needs. Deleting one would
 * make the numbers quietly stop reconciling.
 */
function DeleteInvoiceSection({ invoice }: { invoice: Invoice }) {
  const [open, setOpen] = useState(false)
  const remove = useDeleteInvoice(() => setOpen(false))

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 p-4">
        <div>
          <h3 className="text-sm font-semibold">Delete this invoice</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Removes it entirely. Void it instead to keep the record while taking it out of the
            figures.
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
          <Trash2 /> Delete
        </Button>
      </section>

      <ReasonDialog
        open={open}
        onOpenChange={setOpen}
        onConfirm={(reason) => remove.mutate({ id: invoice.id, reason })}
        loading={remove.isPending}
        title="Delete this invoice?"
        itemLabel={invoice.number}
        description="It disappears from the customer's record and from your revenue figures."
        consequences={['Raised in error is the usual reason — otherwise void it.']}
        actionLabel="Delete invoice"
      />
    </>
  )
}

/* --------------------------------- lines --------------------------------- */

function LinesSection({ invoice }: { invoice: Invoice }) {
  const editable = invoice.status !== 'paid' && invoice.status !== 'void'
  const [editing, setEditing] = useState(false)

  const [period, setPeriod] = useState(invoice.period)
  const [dueAt, setDueAt] = useState(invoice.dueAt ? invoice.dueAt.slice(0, 10) : '')
  const [discount, setDiscount] = useState(invoice.discount)
  const [taxPercent, setTaxPercent] = useState(invoice.taxPercent)
  const [notes, setNotes] = useState(invoice.notes)
  const [lines, setLines] = useState(
    invoice.lines.map((l) => ({
      label: l.label,
      quantity: l.quantity,
      unitAmount: l.unitAmount,
    }))
  )

  const update = useUpdateInvoice(() => setEditing(false))

  const subtotal = lines.reduce((sum, l) => sum + l.quantity * l.unitAmount, 0)
  const taxable = Math.max(0, subtotal - discount)
  const total = Math.round(taxable + (taxable * taxPercent) / 100)

  const setLine = (index: number, patch: Partial<(typeof lines)[number]>) =>
    setLines((ls) => ls.map((l, i) => (i === index ? { ...l, ...patch } : l)))

  if (!editing) {
    return (
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold">What was billed</h3>
          {editable ? (
            <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
              <Pencil /> Edit invoice
            </Button>
          ) : invoice.status === 'paid' ? (
            <span className="text-xs text-muted-foreground">
              Reverse the payment to edit
            </span>
          ) : null}
        </div>

        <div className="overflow-hidden rounded-lg border border-border">
          {invoice.lines.map((line, i) => (
            <div
              key={i}
              className="flex items-center justify-between gap-3 border-b border-border p-3 text-sm last:border-0"
            >
              <span className="min-w-0 flex-1">
                {line.label}
                {line.quantity !== 1 && (
                  <span className="text-muted-foreground">
                    {' '}
                    — {line.quantity} × {formatCurrency(line.unitAmount)}
                  </span>
                )}
              </span>
              <span className="tabular-nums">{formatCurrency(line.amount)}</span>
            </div>
          ))}
          <Totals
            subtotal={invoice.subtotal}
            discount={invoice.discount}
            taxPercent={invoice.taxPercent}
            tax={invoice.tax}
            total={invoice.total}
          />
        </div>

        {invoice.notes && (
          <p className="rounded-md bg-muted/50 p-3 text-xs text-muted-foreground">
            {invoice.notes}
          </p>
        )}
      </section>
    )
  }

  return (
    <section className="space-y-3 rounded-lg border border-primary/40 p-4">
      <h3 className="text-sm font-semibold">Editing this invoice</h3>

      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Period">
          <Input value={period} onChange={(e) => setPeriod(e.target.value)} />
        </FormField>
        <FormField label="Due date">
          <Input type="date" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
        </FormField>
      </div>

      <div className="space-y-2">
        <Label>Lines</Label>
        {lines.map((line, i) => (
          <div key={i} className="grid grid-cols-[1fr_4.5rem_7rem_2rem] gap-2">
            <Input
              placeholder="Description"
              value={line.label}
              onChange={(e) => setLine(i, { label: e.target.value })}
            />
            <Input
              type="number"
              min={0}
              aria-label="Quantity"
              value={line.quantity}
              onChange={(e) => setLine(i, { quantity: Number(e.target.value) || 0 })}
            />
            <MoneyInput
              value={line.unitAmount}
              onChange={(v) => setLine(i, { unitAmount: v })}
            />
            <Button
              size="icon"
              variant="ghost"
              className="text-muted-foreground hover:text-destructive"
              disabled={lines.length === 1}
              onClick={() => setLines(lines.filter((_, idx) => idx !== i))}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        ))}
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setLines([...lines, { label: '', quantity: 1, unitAmount: 0 }])}
        >
          <Plus /> Add line
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Discount">
          <MoneyInput value={discount} onChange={setDiscount} />
        </FormField>
        <FormField label="Tax %">
          <Input
            type="number"
            min={0}
            max={100}
            value={taxPercent}
            onChange={(e) => setTaxPercent(Number(e.target.value) || 0)}
          />
        </FormField>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="invoice-notes">Notes</Label>
        <Textarea
          id="invoice-notes"
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>

      <div className="flex items-baseline justify-between rounded-md bg-muted/50 px-3 py-2">
        <span className="text-sm text-muted-foreground">New total</span>
        <span className="text-lg font-bold tabular-nums">{formatCurrency(total)}</span>
      </div>

      <div className="flex gap-2">
        <Button
          size="sm"
          loading={update.isPending}
          disabled={lines.every((l) => !l.label.trim())}
          onClick={() =>
            update.mutate({
              id: invoice.id,
              input: {
                period,
                lines: lines.filter((l) => l.label.trim()),
                discount,
                taxPercent,
                dueAt: dueAt || null,
                notes,
              },
            })
          }
        >
          Save invoice
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
          Cancel
        </Button>
      </div>
    </section>
  )
}

function Totals({
  subtotal,
  discount,
  taxPercent,
  tax,
  total,
}: {
  subtotal: number
  discount: number
  taxPercent: number
  tax: number
  total: number
}) {
  return (
    <div className="space-y-1 bg-muted/30 p-3 text-sm">
      <Row label="Subtotal" value={formatCurrency(subtotal)} />
      {discount > 0 && <Row label="Discount" value={`−${formatCurrency(discount)}`} />}
      {tax > 0 && <Row label={`Tax (${taxPercent}%)`} value={formatCurrency(tax)} />}
      <div className="flex justify-between border-t border-border pt-1 font-semibold">
        <span>Total</span>
        <span className="tabular-nums">{formatCurrency(total)}</span>
      </div>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-muted-foreground">
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  )
}

/* -------------------------------- history -------------------------------- */

const ACTION_LABEL: Record<InvoiceAuditEntry['action'], string> = {
  issued: 'Issued',
  edited: 'Edited',
  paid: 'Payment recorded',
  'payment-corrected': 'Payment corrected',
  reversed: 'Payment reversed',
  voided: 'Voided',
}

function HistorySection({ audit }: { audit: InvoiceAuditEntry[] }) {
  return (
    <section className="space-y-3">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <History className="size-4" /> History
      </h3>
      <ul className="space-y-2">
        {[...audit].reverse().map((entry, i) => (
          <li
            key={i}
            className={cn(
              'rounded-md border border-border p-3 text-sm',
              entry.action === 'reversed' && 'border-destructive/30 bg-destructive/5'
            )}
          >
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={entry.action === 'reversed' ? 'destructive' : 'secondary'}>
                {ACTION_LABEL[entry.action] ?? entry.action}
              </Badge>
              <span className="text-xs text-muted-foreground">
                {entry.byName || 'System'}
                {entry.at && ` · ${relativeTime(entry.at)}`}
              </span>
            </div>
            {entry.details && <p className="mt-1.5 text-xs">{entry.details}</p>}
            {entry.reason && (
              <p className="mt-1 text-xs text-muted-foreground">Reason: {entry.reason}</p>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
