import { cn, formatCurrency, formatDate } from '@/lib/utils'
import type { BillLine, BillPropertyContext, UtilityBillRecord } from '../types'

const methodLabel: Record<BillLine['method'], string> = {
  metered: 'Meter based',
  fixed: 'Fixed charge',
  none: 'Not applicable',
}

const num = (value: number | null | undefined) =>
  value === null || value === undefined ? '—' : value.toLocaleString('en-IN')

/** Label above a value — used across the header blocks. */
function Field({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={cn('mt-0.5 text-sm font-medium', mono && 'font-mono text-xs')}>{value}</p>
    </div>
  )
}

/** A charge row in the summary table. */
function ChargeRow({ title, line }: { title: string; line: BillLine }) {
  const notApplicable = line.method === 'none'
  return (
    <tr className="border-b border-border align-top">
      <td className="py-2 pr-3">
        <span className="font-medium">{title}</span>
        <span className="mt-0.5 block text-[11px] text-muted-foreground">
          {methodLabel[line.method]}
        </span>
      </td>
      <td className="py-2 pr-3 text-[11px] text-muted-foreground">
        {notApplicable ? '—' : line.details}
      </td>
      <td className="py-2 text-right tabular-nums">
        {notApplicable ? '—' : formatCurrency(line.amount)}
      </td>
    </tr>
  )
}

/** The reading trail behind a metered charge. */
function ReadingsTable({ lines }: { lines: { title: string; line: BillLine }[] }) {
  const metered = lines.filter(({ line }) => line.method === 'metered')
  if (metered.length === 0) return null

  return (
    <section className="print-break-inside-avoid">
      <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Meter readings
      </h3>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-y border-border bg-muted/50 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
            <th className="py-1.5 pl-2 pr-3 font-medium">Meter</th>
            <th className="py-1.5 pr-3 text-right font-medium">Previous</th>
            <th className="py-1.5 pr-3 text-right font-medium">Current</th>
            <th className="py-1.5 pr-3 text-right font-medium">Units</th>
            <th className="py-1.5 pr-2 text-right font-medium">Rate</th>
          </tr>
        </thead>
        <tbody>
          {metered.map(({ title, line }) => (
            <tr key={title} className="border-b border-border">
              <td className="py-1.5 pl-2 pr-3">{title}</td>
              <td className="py-1.5 pr-3 text-right tabular-nums">{num(line.previousReading)}</td>
              <td className="py-1.5 pr-3 text-right tabular-nums">{num(line.currentReading)}</td>
              <td className="py-1.5 pr-3 text-right font-medium tabular-nums">
                {num(line.consumption)}
              </td>
              <td className="py-1.5 pr-2 text-right tabular-nums">
                {line.rate != null
                  ? `${formatCurrency(line.rate)}`
                  : line.share != null
                    ? `${line.share}% share`
                    : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

/**
 * The bill exactly as the tenant sees it and as it prints: an invoice with the
 * charges, the readings behind them, and the building-level figures that set
 * the rate. Every number that produced the total is on the page.
 *
 * Portalled into `#print-root` for printing — see bill-modal.
 */
export function UtilityBillDocument({ bill }: { bill: UtilityBillRecord }) {
  const paid = bill.payment?.paid ?? bill.paid ?? false

  return (
    <article className="space-y-5 bg-background text-sm text-foreground">
      {/* Masthead ------------------------------------------------------ */}
      <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-foreground/80 pb-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold leading-tight">{bill.propertyName}</h2>
          {bill.propertyAddress && (
            <p className="mt-0.5 max-w-xs text-xs text-muted-foreground">{bill.propertyAddress}</p>
          )}
        </div>
        <div className="text-right">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
            Utility bill
          </p>
          <p className="mt-0.5 font-mono text-sm font-medium">{bill.billNo}</p>
          <span
            className={cn(
              'mt-1 inline-block rounded border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
              paid
                ? 'border-success/50 bg-success/10 text-success'
                : 'border-destructive/50 bg-destructive/10 text-destructive'
            )}
          >
            {paid ? 'Paid' : 'Payment due'}
          </span>
        </div>
      </header>

      {/* Who and when -------------------------------------------------- */}
      <section className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
        <div className="col-span-2">
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Billed to</p>
          <p className="mt-0.5 text-sm font-semibold">{bill.tenantName}</p>
          <p className="text-xs text-muted-foreground">Unit {bill.roomNumber}</p>
        </div>
        <Field label="Billing period" value={bill.periodLabel} />
        <Field label="Due date" value={formatDate(bill.dueDate)} />
        <Field
          label="Bill date"
          value={bill.generatedAt ? formatDate(bill.generatedAt) : '—'}
        />
        <Field label="Issued by" value={bill.generatedByName || 'Property owner'} />
      </section>

      {/* Charges ------------------------------------------------------- */}
      <section className="print-break-inside-avoid">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-y border-border bg-muted/50 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
              <th className="w-[30%] py-1.5 pr-3 font-medium">Charge</th>
              <th className="py-1.5 pr-3 font-medium">How it was calculated</th>
              <th className="py-1.5 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody>
            <ChargeRow title="Electricity" line={bill.electricity} />
            <ChargeRow title="Water" line={bill.water} />
            <ChargeRow title="Common charges" line={bill.common} />
          </tbody>
          <tfoot>
            <tr className="border-b-2 border-foreground/80">
              <td colSpan={2} className="py-2.5 text-sm font-semibold uppercase tracking-wide">
                Total payable
              </td>
              <td className="py-2.5 text-right text-lg font-bold tabular-nums">
                {formatCurrency(bill.total)}
              </td>
            </tr>
          </tfoot>
        </table>
      </section>

      <ReadingsTable
        lines={[
          { title: `Electricity — Unit ${bill.roomNumber}`, line: bill.electricity },
          { title: `Water — Unit ${bill.roomNumber}`, line: bill.water },
        ]}
      />

      {bill.propertyContext && <PropertyTotals context={bill.propertyContext} />}

      {/* Payment trail -------------------------------------------------- */}
      {bill.payment?.rows?.length ? (
        <section className="print-break-inside-avoid">
          <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Payment status
          </h3>
          <table className="w-full text-sm">
            <tbody>
              {bill.payment.rows.map((row) => (
                <tr key={row.id} className="border-b border-border">
                  <td className="py-1.5 pr-3 capitalize">{row.type}</td>
                  <td className="py-1.5 pr-3 font-mono text-[11px] text-muted-foreground">
                    {row.receiptNo}
                  </td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">
                    {formatCurrency(row.amount)}
                  </td>
                  <td className="py-1.5 text-right text-xs">
                    {row.paidOn ? `Paid ${formatDate(row.paidOn)}` : 'Unpaid'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}

      <footer className="border-t border-border pt-2 text-[11px] leading-relaxed text-muted-foreground">
        <p>
          Generated by {bill.generatedByName || 'the property owner'}
          {bill.generatedAt ? ` on ${formatDate(bill.generatedAt)}` : ''}. Computer-generated bill —
          no signature required.
        </p>
        <p>Questions about a reading or a charge? Raise them with your property manager.</p>
      </footer>
    </article>
  )
}

/**
 * Where the rate came from: what the building's main meters recorded, what the
 * provider charged for it, and how much of it the sub-meters accounted for.
 * Shown to the tenant as well as the owner — a bill should never be a number
 * you have to take on trust.
 */
function PropertyTotals({ context }: { context: BillPropertyContext }) {
  const { electricity, water, common } = context
  const hasElectricity = electricity.mainUnits !== null || electricity.mainAmount !== null
  const hasWater = water.totalAmount !== null
  const hasCommon = common.totalAmount !== null
  if (!hasElectricity && !hasWater && !hasCommon) return null

  return (
    <section className="print-break-inside-avoid rounded-md border border-border bg-muted/30 p-3">
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        This building, this period
      </h3>

      {hasElectricity && (
        <div className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
          <Field label="Main meter units" value={`${num(electricity.mainUnits)} units`} />
          <Field
            label="Provider's bill"
            value={electricity.mainAmount !== null ? formatCurrency(electricity.mainAmount) : '—'}
          />
          <Field
            label="Rate applied"
            value={electricity.rate !== null ? `${formatCurrency(electricity.rate)} / unit` : '—'}
          />
          <Field
            label="Shared between"
            value={`${context.tenantCount} tenant${context.tenantCount === 1 ? '' : 's'}`}
          />
        </div>
      )}

      {hasElectricity && electricity.allocatedUnits !== null && (
        <p className="mt-2 text-[11px] text-muted-foreground">
          <span className="font-medium text-foreground">{num(electricity.allocatedUnits)}</span>{' '}
          units were metered to tenants
          {electricity.remainingUnits !== null && (
            <>
              ; <span className="font-medium text-foreground">{num(electricity.remainingUnits)}</span>{' '}
              went to common areas and line loss
            </>
          )}
          .
        </p>
      )}

      {electricity.connections.length > 1 && (
        <table className="mt-2 w-full text-xs">
          <thead>
            <tr className="border-y border-border text-left text-[10px] uppercase tracking-wide text-muted-foreground">
              <th className="py-1 pr-3 font-medium">Supply connection</th>
              <th className="py-1 pr-3 text-right font-medium">Units</th>
              <th className="py-1 pr-3 text-right font-medium">Amount</th>
              <th className="py-1 text-right font-medium">Rate</th>
            </tr>
          </thead>
          <tbody>
            {electricity.connections.map((c) => (
              <tr key={c.label} className="border-b border-border last:border-0">
                <td className="py-1 pr-3">{c.label}</td>
                <td className="py-1 pr-3 text-right tabular-nums">{num(c.units)}</td>
                <td className="py-1 pr-3 text-right tabular-nums">
                  {c.amount !== null ? formatCurrency(c.amount) : '—'}
                </td>
                <td className="py-1 text-right tabular-nums">
                  {c.rate !== null ? `${formatCurrency(c.rate)}/unit` : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {(hasWater || hasCommon) && (
        <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-2 border-t border-border pt-2 sm:grid-cols-4">
          {hasWater && (
            <Field
              label="Water bill (building)"
              value={water.totalAmount !== null ? formatCurrency(water.totalAmount) : '—'}
            />
          )}
          {hasWater && water.consumption !== null && (
            <Field label="Water units" value={`${num(water.consumption)} units`} />
          )}
          {hasCommon && (
            <Field
              label="Common charges (building)"
              value={common.totalAmount !== null ? formatCurrency(common.totalAmount) : '—'}
            />
          )}
          {hasCommon && common.consumption !== null && (
            <Field label="Common units" value={`${num(common.consumption)} units`} />
          )}
        </div>
      )}
    </section>
  )
}
