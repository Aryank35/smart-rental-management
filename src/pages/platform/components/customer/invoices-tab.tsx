import { useState } from 'react'
import { CheckCircle2, FileText, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableWrapper,
} from '@/components/ui/table'
import { useGenerateInvoice, useMarkInvoicePaid } from '@/features/platform/queries'
import type { Invoice, OrgDetail } from '@/features/platform/types'
import { formatCurrency, formatDate } from '@/lib/utils'
import { StatusPill } from '../platform-ui'

/**
 * What this owner owes you.
 *
 * Raising an invoice now refreshes the list in place — it previously told the
 * operator to close and reopen the customer to see the thing they had just
 * created, which is the sort of instruction software should never give.
 */
export function InvoicesTab({ data }: { data: OrgDetail }) {
  const generate = useGenerateInvoice()
  const [settling, setSettling] = useState<Invoice | null>(null)

  const outstanding = data.invoices
    .filter((i) => i.status === 'due' || i.status === 'overdue')
    .reduce((sum, i) => sum + i.total, 0)
  const collected = data.invoices
    .filter((i) => i.status === 'paid')
    .reduce((sum, i) => sum + i.total, 0)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-6">
          <Figure label="Collected" value={formatCurrency(collected)} />
          <Figure
            label="Outstanding"
            value={formatCurrency(outstanding)}
            tone={outstanding > 0 ? 'warning' : undefined}
          />
          <Figure label="Invoices" value={String(data.invoices.length)} />
        </div>

        <Button
          size="sm"
          variant="outline"
          loading={generate.isPending}
          onClick={() => generate.mutate(data.org.id)}
        >
          <Plus /> Raise this period
        </Button>
      </div>

      {data.subscription && (
        <p className="rounded-md border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
          Raising an invoice bills{' '}
          <span className="font-medium text-foreground">
            {formatCurrency(data.subscription.effectivePrice)}
          </span>{' '}
          for the current {data.subscription.billingCycle === 'yearly' ? 'year' : 'month'}, straight
          from their subscription — so the amount billed always matches the amount agreed.
          {data.subscription.setupFee > 0 &&
            data.invoices.length === 0 &&
            ` Their ${formatCurrency(data.subscription.setupFee)} setup fee is added to this first invoice only.`}
        </p>
      )}

      {data.invoices.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No invoices yet"
          description="Raise the first one when their billing period starts."
          className="py-10"
        />
      ) : (
        <TableWrapper>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Invoice</TableHead>
                <TableHead>Period</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="w-24" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.invoices.map((inv) => (
                <TableRow key={inv.id}>
                  <TableCell>
                    <span className="font-mono text-xs">{inv.number}</span>
                    <span className="block text-xs text-muted-foreground">
                      {inv.issuedAt ? formatDate(inv.issuedAt) : '—'}
                    </span>
                  </TableCell>
                  <TableCell className="text-sm">
                    {inv.period}
                    {inv.dueAt && inv.status !== 'paid' && (
                      <span className="block text-xs text-muted-foreground">
                        Due {formatDate(inv.dueAt)}
                      </span>
                    )}
                  </TableCell>
                  <TableCell>
                    <StatusPill status={inv.status} />
                    {inv.status === 'paid' && inv.method && (
                      <span className="block text-xs text-muted-foreground">{inv.method}</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {formatCurrency(inv.total)}
                  </TableCell>
                  <TableCell className="text-right">
                    {inv.status !== 'paid' && inv.status !== 'void' && (
                      <Button size="sm" variant="ghost" onClick={() => setSettling(inv)}>
                        <CheckCircle2 /> Paid
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableWrapper>
      )}

      <MarkPaidModal invoice={settling} onClose={() => setSettling(null)} />
    </div>
  )
}

function Figure({
  label,
  value,
  tone,
}: {
  label: string
  value: string
  tone?: 'warning'
}) {
  return (
    <div>
      <p
        className={
          tone === 'warning'
            ? 'text-lg font-bold tracking-tight tabular-nums text-warning'
            : 'text-lg font-bold tracking-tight tabular-nums'
        }
      >
        {value}
      </p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  )
}

function MarkPaidModal({ invoice, onClose }: { invoice: Invoice | null; onClose: () => void }) {
  const [method, setMethod] = useState('Bank transfer')
  const [reference, setReference] = useState('')
  const mark = useMarkInvoicePaid()

  return (
    <Modal open={!!invoice} onOpenChange={(open) => !open && onClose()}>
      <ModalContent className="sm:max-w-md">
        <ModalHeader>
          <ModalTitle>Record payment</ModalTitle>
          <ModalDescription>
            {invoice?.number} · {formatCurrency(invoice?.total ?? 0)}
          </ModalDescription>
        </ModalHeader>

        <div className="space-y-3">
          <FormField label="Method">
            <Select value={method} onValueChange={setMethod}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Bank transfer">Bank transfer</SelectItem>
                <SelectItem value="UPI">UPI</SelectItem>
                <SelectItem value="Card">Card</SelectItem>
                <SelectItem value="Cheque">Cheque</SelectItem>
                <SelectItem value="Cash">Cash</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          <FormField label="Reference" hint="UTR, cheque number, anything traceable">
            <Input value={reference} onChange={(e) => setReference(e.target.value)} />
          </FormField>
        </div>

        <ModalFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            loading={mark.isPending}
            onClick={() => {
              if (!invoice) return
              mark.mutate({ id: invoice.id, input: { method, reference } }, { onSuccess: onClose })
            }}
          >
            Mark paid
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  )
}
