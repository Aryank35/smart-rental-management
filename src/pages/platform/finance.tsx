import { useMemo, useState } from 'react'
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  ComposedChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  Flame,
  Pencil,
  PiggyBank,
  Plus,
  Repeat,
  Scale,
  Timer,
  Trash2,
  TrendingUp,
} from 'lucide-react'
import { PageContainer } from '@/components/layout/page-container'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { EmptyState } from '@/components/ui/empty-state'
import { ExportMenu } from '@/components/ui/export-menu'
import { FormField } from '@/components/ui/form-field'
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
import { ReasonDialog } from '@/components/ui/reason-dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableWrapper,
} from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { ErrorState } from '@/pages/admin/components/admin-ui'
import {
  useCreateExpense,
  useDeleteExpense,
  useExpenses,
  useFinanceOverview,
  useUpdateExpense,
} from '@/features/platform/queries'
import type { ExpenseCadence, PlatformExpense } from '@/features/platform/types'
import { exportFilename, isoDate, type ExportColumn } from '@/lib/export'
import { cn, formatCurrency, formatDate } from '@/lib/utils'
import { ChartTooltip, chartCursor, legendProps } from '@/lib/chart'
import { Metric, MoneyInput, Panel, compactMoney } from './components/platform-ui'

const CATEGORY_FILL = [
  'hsl(var(--primary))',
  'hsl(var(--info))',
  'hsl(var(--success))',
  'hsl(var(--warning))',
  'hsl(var(--destructive))',
  'hsl(var(--muted-foreground))',
]

/**
 * The software business's own books.
 *
 * Deliberately not the same thing as an owner's Finance workspace: that one
 * tracks a landlord's rental income, this one tracks what it costs to sell them
 * the software and whether that is working. Revenue here is money actually
 * collected, never money merely invoiced.
 */
export function PlatformFinancePage() {
  const [months, setMonths] = useState(12)
  const { data, isLoading, isError, refetch } = useFinanceOverview(months)
  const { data: expenseData } = useExpenses()

  const [editing, setEditing] = useState<PlatformExpense | null>(null)
  const [creating, setCreating] = useState(false)
  const [deleting, setDeleting] = useState<PlatformExpense | null>(null)

  const remove = useDeleteExpense(() => setDeleting(null))
  const expenses = expenseData?.expenses ?? []
  const categories = expenseData?.categories ?? []

  const combined = useMemo(
    () =>
      (data?.series ?? []).concat(
        (data?.projection ?? []).map((p) => ({
          month: p.month,
          revenue: 0,
          billed: 0,
          costs: p.costs,
          profit: p.profit,
          projected: p.revenue,
        })) as never[]
      ),
    [data]
  )

  return (
    <PageContainer
      title="Finance planning"
      description="What the platform earns, what it costs to run, and where that is heading."
      actions={
        <div className="flex flex-wrap gap-2">
          <Select value={String(months)} onValueChange={(v) => setMonths(Number(v))}>
            <SelectTrigger className="h-9 w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="6">6 months</SelectItem>
              <SelectItem value="12">12 months</SelectItem>
              <SelectItem value="24">24 months</SelectItem>
            </SelectContent>
          </Select>
          <ExportMenu
            rows={data?.series ?? []}
            columns={SERIES_COLUMNS}
            meta={{
              filename: exportFilename('tenantflow-pnl'),
              title: 'Platform profit & loss',
              subtitle: `${months} months to ${formatDate(new Date())}`,
            }}
            label="Export P&L"
          />
          <Button size="sm" onClick={() => setCreating(true)}>
            <Plus /> Add cost
          </Button>
        </div>
      }
    >
      {isError ? (
        <ErrorState onRetry={refetch} />
      ) : isLoading || !data ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-[112px] rounded-lg" />
            ))}
          </div>
          <Skeleton className="h-80 rounded-lg" />
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Metric
              label="Monthly recurring revenue"
              value={formatCurrency(data.stats.mrr)}
              hint={`${formatCurrency(data.stats.arr)} annualised`}
              icon={Repeat}
              tone="success"
            />
            <Metric
              label="Monthly burn"
              value={formatCurrency(data.stats.burn)}
              hint={`Across ${data.byCategory.length} categories`}
              icon={Flame}
              tone={data.stats.burn > data.stats.mrr ? 'destructive' : 'warning'}
            />
            <Metric
              label={data.stats.netMonthly >= 0 ? 'Monthly profit' : 'Monthly loss'}
              value={formatCurrency(Math.abs(data.stats.netMonthly))}
              hint={`${data.stats.grossMargin}% margin on MRR`}
              icon={Scale}
              tone={data.stats.netMonthly >= 0 ? 'success' : 'destructive'}
            />
            <Metric
              label="Runway"
              value={
                data.stats.runwayMonths === null
                  ? 'Profitable'
                  : `${data.stats.runwayMonths} mo`
              }
              hint={
                data.stats.runwayMonths === null
                  ? 'Revenue covers the costs'
                  : 'At the current burn'
              }
              icon={Timer}
              tone={
                data.stats.runwayMonths === null
                  ? 'success'
                  : data.stats.runwayMonths < 6
                    ? 'destructive'
                    : 'default'
              }
            />
          </div>

          {/* The one sentence that summarises the position, in plain words. */}
          <Card
            className={cn(
              data.stats.netMonthly >= 0 ? 'border-success/30 bg-success/5' : 'border-warning/40 bg-warning/5'
            )}
          >
            <CardContent className="flex flex-wrap items-center gap-x-2 gap-y-1 p-4 text-sm">
              {data.stats.netMonthly >= 0 ? (
                <>
                  <TrendingUp className="size-4 shrink-0 text-success" />
                  <span>
                    You are covering costs with{' '}
                    <span className="font-semibold">{formatCurrency(data.stats.netMonthly)}</span> a
                    month left over, from{' '}
                    <span className="font-semibold">{data.stats.customers}</span> paying customers.
                  </span>
                </>
              ) : (
                <>
                  <Flame className="size-4 shrink-0 text-warning" />
                  <span>
                    Costs exceed revenue by{' '}
                    <span className="font-semibold">
                      {formatCurrency(Math.abs(data.stats.netMonthly))}
                    </span>{' '}
                    a month.
                    {data.stats.breakEvenCustomers > data.stats.customers && (
                      <>
                        {' '}
                        At today&rsquo;s average price you need about{' '}
                        <span className="font-semibold">{data.stats.breakEvenCustomers}</span>{' '}
                        customers to break even —{' '}
                        <span className="font-semibold">
                          {data.stats.breakEvenCustomers - data.stats.customers} more
                        </span>
                        .
                      </>
                    )}
                  </span>
                </>
              )}
              {data.stats.committedTrialMrr > 0 && (
                <Badge variant="info">
                  +{formatCurrency(data.stats.committedTrialMrr)} in trials
                </Badge>
              )}
            </CardContent>
          </Card>

          <Panel
            title="Revenue against costs"
            description="Collected revenue and running costs, month by month, with a six-month projection."
          >
            <div className="h-[320px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={combined} margin={{ top: 8, right: 8, left: -8 }}>
                  <defs>
                    <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="hsl(var(--success))" stopOpacity={0.3} />
                      <stop offset="100%" stopColor="hsl(var(--success))" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" vertical={false} />
                  <XAxis
                    dataKey="month"
                    tickLine={false}
                    axisLine={false}
                    minTickGap={24}
                    className="text-xs"
                    stroke="hsl(var(--muted-foreground))"
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    width={56}
                    className="text-xs"
                    stroke="hsl(var(--muted-foreground))"
                    tickFormatter={(v) => compactMoney(Number(v))}
                  />
                  <Tooltip content={<ChartTooltip formatValue={(v) => formatCurrency(v)} />} />
                  <Legend {...legendProps} />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    name="Collected"
                    stroke="hsl(var(--success))"
                    strokeWidth={2}
                    fill="url(#rev)"
                  />
                  <Area
                    type="monotone"
                    dataKey="projected"
                    name="Projected"
                    stroke="hsl(var(--success))"
                    strokeDasharray="4 4"
                    strokeWidth={2}
                    fill="none"
                  />
                  <Line
                    type="monotone"
                    dataKey="costs"
                    name="Costs"
                    stroke="hsl(var(--destructive))"
                    strokeWidth={2}
                    dot={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              The dashed line is a straight-line projection from the average growth of the last six
              months ({data.stats.projectedGrowth >= 0 ? '+' : ''}
              {data.stats.projectedGrowth}% a month), held against today&rsquo;s costs. It is an
              estimate, not a forecast.
            </p>
          </Panel>

          <div className="grid items-start gap-5 lg:grid-cols-5">
            <Panel
              title="Monthly profit"
              description="Collected revenue minus everything it cost that month."
              className="lg:col-span-3"
            >
              <div className="h-[240px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.series} margin={{ top: 8, right: 8, left: -8 }}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-border" vertical={false} />
                    <XAxis
                      dataKey="month"
                      tickLine={false}
                      axisLine={false}
                      className="text-xs"
                      stroke="hsl(var(--muted-foreground))"
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      width={56}
                      className="text-xs"
                      stroke="hsl(var(--muted-foreground))"
                      tickFormatter={(v) => compactMoney(Number(v))}
                    />
                    <Tooltip
                      cursor={chartCursor}
                      content={
                        <ChartTooltip
                          formatValue={(v) => formatCurrency(v)}
                          formatName={() => 'profit'}
                        />
                      }
                    />
                    <Bar dataKey="profit" radius={[4, 4, 0, 0]} maxBarSize={40}>
                      {data.series.map((row, i) => (
                        <Cell
                          key={i}
                          fill={row.profit >= 0 ? 'hsl(var(--success))' : 'hsl(var(--destructive))'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>

            <Panel
              title="Where the money goes"
              description="Recurring costs by category, per month."
              className="lg:col-span-2"
            >
              {data.byCategory.length === 0 ? (
                <EmptyState
                  icon={PiggyBank}
                  title="No costs recorded"
                  description="Add what it costs to run the platform to see the real margin."
                  className="py-8"
                />
              ) : (
                <>
                  <div className="h-[180px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={data.byCategory.filter((c) => c.monthly > 0)}
                          dataKey="monthly"
                          nameKey="category"
                          innerRadius={48}
                          outerRadius={72}
                          paddingAngle={2}
                          strokeWidth={0}
                        >
                          {data.byCategory
                            .filter((c) => c.monthly > 0)
                            .map((_, i) => (
                              <Cell key={i} fill={CATEGORY_FILL[i % CATEGORY_FILL.length]} />
                            ))}
                        </Pie>
                        <Tooltip
                          content={
                            <ChartTooltip hideLabel formatValue={(v) => formatCurrency(v)} />
                          }
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <ul className="mt-3 space-y-2">
                    {data.byCategory.map((c, i) => (
                      <li key={c.category} className="flex items-center gap-2 text-sm">
                        <span
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ background: CATEGORY_FILL[i % CATEGORY_FILL.length] }}
                        />
                        <span className="min-w-0 flex-1 truncate">{c.category}</span>
                        <span className="font-medium tabular-nums">
                          {compactMoney(c.monthly)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </Panel>
          </div>

          <Panel
            title="Running costs"
            description="Everything it takes to keep the platform going. Recurring costs feed the burn rate; one-off costs land in the month they happened."
            action={
              <ExportMenu
                rows={expenses}
                columns={EXPENSE_COLUMNS}
                meta={{ filename: exportFilename('tenantflow-costs'), title: 'Platform costs' }}
              />
            }
            contentClassName="pt-0"
          >
            {expenses.length === 0 ? (
              <EmptyState
                icon={PiggyBank}
                title="No costs yet"
                description="Servers, tools, contractors, ads — anything you pay for to run this."
                action={
                  <Button onClick={() => setCreating(true)}>
                    <Plus /> Add the first cost
                  </Button>
                }
              />
            ) : (
              <TableWrapper>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Cost</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Cadence</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead className="text-right">Per month</TableHead>
                      <TableHead className="w-24" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {expenses.map((expense) => (
                      <TableRow key={expense.id} className={cn(!expense.active && 'opacity-55')}>
                        <TableCell>
                          <p className="font-medium">{expense.label}</p>
                          <p className="text-xs text-muted-foreground">
                            {expense.vendor || '—'}
                            {!expense.active && ' · paused'}
                          </p>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary">{expense.category}</Badge>
                        </TableCell>
                        <TableCell className="text-sm capitalize text-muted-foreground">
                          {expense.cadence}
                          {expense.cadence === 'once' && expense.incurredAt && (
                            <span className="block text-xs">{formatDate(expense.incurredAt)}</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatCurrency(expense.amount)}
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums">
                          {expense.cadence === 'once' ? '—' : formatCurrency(expense.monthlyCost)}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button
                              size="icon"
                              variant="ghost"
                              className="size-8"
                              onClick={() => setEditing(expense)}
                            >
                              <Pencil className="size-4" />
                              <span className="sr-only">Edit</span>
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="size-8 text-muted-foreground hover:text-destructive"
                              onClick={() => setDeleting(expense)}
                            >
                              <Trash2 className="size-4" />
                              <span className="sr-only">Delete</span>
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableWrapper>
            )}
          </Panel>
        </div>
      )}

      {creating && (
        <ExpenseModal
          key="new-expense"
          open
          onOpenChange={setCreating}
          expense={null}
          categories={categories}
        />
      )}
      {editing && (
        <ExpenseModal
          key={editing.id}
          open
          onOpenChange={(open) => !open && setEditing(null)}
          expense={editing}
          categories={categories}
        />
      )}

      <ReasonDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        onConfirm={(reason) => deleting && remove.mutate({ id: deleting.id, reason })}
        loading={remove.isPending}
        title="Delete this cost?"
        itemLabel={deleting?.label}
        description="It is removed from the burn rate and from every past month it appeared in."
        consequences={['Historic profit figures will change to match.']}
        actionLabel="Delete cost"
      />
    </PageContainer>
  )
}

/* -------------------------------- expense -------------------------------- */

function ExpenseModal({
  open,
  onOpenChange,
  expense,
  categories,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  expense: PlatformExpense | null
  categories: string[]
}) {
  const [form, setForm] = useState(() => ({
    label: expense?.label ?? '',
    category: expense?.category ?? categories[0] ?? 'Other',
    vendor: expense?.vendor ?? '',
    amount: expense?.amount ?? 0,
    cadence: (expense?.cadence ?? 'monthly') as ExpenseCadence,
    incurredAt: expense?.incurredAt?.slice(0, 10) ?? new Date().toISOString().slice(0, 10),
    startsOn: expense?.startsOn?.slice(0, 10) ?? new Date().toISOString().slice(0, 10),
    endsOn: expense?.endsOn?.slice(0, 10) ?? '',
    active: expense?.active ?? true,
    notes: expense?.notes ?? '',
  }))
  const [error, setError] = useState('')

  const close = () => onOpenChange(false)
  const create = useCreateExpense(close)
  const update = useUpdateExpense(close)
  const saving = create.isPending || update.isPending

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [key]: value }))

  const perMonth =
    form.cadence === 'monthly' ? form.amount : form.cadence === 'yearly' ? form.amount / 12 : 0

  const submit = () => {
    if (form.label.trim().length < 2) return setError('Give the cost a name')
    if (form.amount <= 0) return setError('Enter an amount above zero')
    setError('')

    const payload = {
      label: form.label.trim(),
      category: form.category,
      vendor: form.vendor.trim(),
      amount: form.amount,
      cadence: form.cadence,
      incurredAt: form.incurredAt || null,
      startsOn: form.startsOn || null,
      endsOn: form.endsOn || null,
      active: form.active,
      notes: form.notes.trim(),
    }
    if (expense) update.mutate({ id: expense.id, input: payload })
    else create.mutate(payload)
  }

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent className="max-h-[92dvh] max-w-lg overflow-y-auto">
        <ModalHeader>
          <ModalTitle>{expense ? `Edit ${expense.label}` : 'Add a running cost'}</ModalTitle>
          <ModalDescription>
            What you pay to keep the platform going. Recurring costs feed the burn rate and the
            runway.
          </ModalDescription>
        </ModalHeader>

        <div className="space-y-3">
          <FormField label="What is it" required error={error || undefined}>
            <Input
              value={form.label}
              onChange={(e) => set('label', e.target.value)}
              placeholder="MongoDB Atlas cluster"
            />
          </FormField>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Category">
              <Select value={form.category} onValueChange={(v) => set('category', v)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="Vendor">
              <Input
                value={form.vendor}
                onChange={(e) => set('vendor', e.target.value)}
                placeholder="MongoDB Inc."
              />
            </FormField>
            <FormField label="Amount" required>
              <MoneyInput value={form.amount} onChange={(v) => set('amount', v)} />
            </FormField>
            <FormField
              label="How often"
              hint={
                form.cadence === 'yearly'
                  ? `Counted as ${formatCurrency(Math.round(perMonth))} a month`
                  : undefined
              }
            >
              <Select
                value={form.cadence}
                onValueChange={(v) => set('cadence', v as ExpenseCadence)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="monthly">Every month</SelectItem>
                  <SelectItem value="yearly">Every year</SelectItem>
                  <SelectItem value="once">One-off</SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            {form.cadence === 'once' ? (
              <FormField label="Date paid">
                <Input
                  type="date"
                  value={form.incurredAt}
                  onChange={(e) => set('incurredAt', e.target.value)}
                />
              </FormField>
            ) : (
              <>
                <FormField label="Starts on">
                  <Input
                    type="date"
                    value={form.startsOn}
                    onChange={(e) => set('startsOn', e.target.value)}
                  />
                </FormField>
                <FormField label="Ends on" hint="Leave empty if it runs indefinitely">
                  <Input
                    type="date"
                    value={form.endsOn}
                    onChange={(e) => set('endsOn', e.target.value)}
                  />
                </FormField>
              </>
            )}
          </div>

          {form.cadence !== 'once' && (
            <label className="flex cursor-pointer items-center gap-2">
              <Checkbox
                checked={form.active}
                onCheckedChange={(v) => set('active', v === true)}
              />
              <span className="text-sm">
                Still being paid
                <span className="block text-xs text-muted-foreground">
                  Uncheck to stop it counting towards the burn rate without losing the history.
                </span>
              </span>
            </label>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="expense-notes">Notes</Label>
            <Textarea
              id="expense-notes"
              rows={2}
              value={form.notes}
              onChange={(e) => set('notes', e.target.value)}
            />
          </div>
        </div>

        <ModalFooter>
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button onClick={submit} loading={saving}>
            {expense ? 'Save cost' : 'Add cost'}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  )
}

/* -------------------------------- exports -------------------------------- */

const SERIES_COLUMNS: ExportColumn<{
  month: string
  revenue: number
  billed: number
  costs: number
  profit: number
}>[] = [
  { header: 'Month', value: (r) => r.month },
  { header: 'Billed', value: (r) => r.billed, numeric: true },
  { header: 'Collected', value: (r) => r.revenue, numeric: true },
  { header: 'Costs', value: (r) => r.costs, numeric: true },
  { header: 'Profit', value: (r) => r.profit, numeric: true },
]

const EXPENSE_COLUMNS: ExportColumn<PlatformExpense>[] = [
  { header: 'Cost', value: (e) => e.label, width: 28 },
  { header: 'Category', value: (e) => e.category, width: 20 },
  { header: 'Vendor', value: (e) => e.vendor },
  { header: 'Amount', value: (e) => e.amount, numeric: true },
  { header: 'Cadence', value: (e) => e.cadence },
  { header: 'Per month', value: (e) => e.monthlyCost, numeric: true },
  { header: 'Starts', value: (e) => isoDate(e.startsOn) },
  { header: 'Ends', value: (e) => isoDate(e.endsOn) },
  { header: 'Active', value: (e) => (e.active ? 'Yes' : 'No') },
  { header: 'Notes', value: (e) => e.notes, width: 32 },
]
