import { useState } from 'react'
import {
  Bar,
  CartesianGrid,
  Cell,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  ComposedChart,
} from 'recharts'
import { BarChart3 } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { FormField } from '@/components/ui/form-field'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { useFinanceReports } from '@/features/finance/queries'
import type { CategoryTotal } from '@/features/finance/types'
import {
  CHART_COLORS,
  accentOf,
  monthLabel,
  monthOptions,
  shortMonthLabel,
} from '@/features/finance/utils'
import { cn, formatCurrency } from '@/lib/utils'
import { ErrorState } from '../components/admin-ui'
import { MoneyBar } from './components/finance-ui'

/**
 * The reporting screen: how the months compare, where the money goes, and how
 * it is currently divided.
 *
 * Every figure is computed server-side from the ledger — these charts only draw
 * what they are given.
 */
export function FinanceReportsPage() {
  const [months, setMonths] = useState(6)
  const [month, setMonth] = useState<string | undefined>(undefined)
  const reports = useFinanceReports(months, month)

  if (reports.isError) return <ErrorState onRetry={reports.refetch} />
  if (reports.isLoading || !reports.data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-[320px] rounded-lg" />
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-[300px] rounded-lg" />
          <Skeleton className="h-[300px] rounded-lg" />
        </div>
      </div>
    )
  }

  const { statement, cashFlow, expensesByCategory, incomeByCategory, allocation } = reports.data

  const cashFlowData = cashFlow.map((m) => ({
    month: shortMonthLabel(m.month),
    income: m.income,
    expenses: m.expenses + m.ownerWithdrawals,
    net: m.netCashFlow,
  }))

  const hasAnything =
    statement.income > 0 || statement.expenses > 0 || cashFlow.some((m) => m.income || m.expenses)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-3">
        <FormField label="Month" className="w-44">
          <Select value={month ?? reports.data.month} onValueChange={setMonth}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {monthOptions().map((m) => (
                <SelectItem key={m} value={m}>
                  {monthLabel(m)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="Chart range" className="w-44">
          <Select value={String(months)} onValueChange={(v) => setMonths(Number(v))}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[3, 6, 12, 24].map((n) => (
                <SelectItem key={n} value={String(n)}>
                  Last {n} months
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
      </div>

      {!hasAnything ? (
        <EmptyState
          icon={BarChart3}
          title="Nothing to report yet"
          description="Once rent comes in and money starts going out, the charts here will show how each month compares."
        />
      ) : (
        <>
          {/* Month statement */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{monthLabel(statement.month)}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-6 pt-0 lg:grid-cols-3">
              <div className="space-y-2.5 text-sm">
                <StatementRow label="Opening balance" value={statement.openingBalance} />
                <StatementRow label="Money in" value={statement.income} tone="positive" />
                <StatementRow label="Spent on the house" value={statement.expenses} tone="negative" />
                <StatementRow
                  label="Taken by you"
                  value={statement.ownerWithdrawals}
                  tone="negative"
                />
                <div className="border-t border-border pt-2.5">
                  <StatementRow label="Net cash flow" value={statement.netCashFlow} strong />
                  <StatementRow label="Closing balance" value={statement.closingBalance} strong />
                </div>
                <div className="border-t border-border pt-2.5">
                  <StatementRow
                    label="Operating profit"
                    value={statement.operatingProfit}
                    hint="Income less running costs. Your withdrawals are not a cost."
                  />
                </div>
              </div>

              <div className="space-y-2.5 text-sm">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Money in
                </p>
                {statement.incomeByCategory.length === 0 ? (
                  <p className="text-muted-foreground">Nothing came in this month.</p>
                ) : (
                  statement.incomeByCategory.map((c) => (
                    <StatementRow key={c.categoryId ?? c.name} label={c.name} value={c.amount} />
                  ))
                )}
              </div>

              <div className="space-y-2.5 text-sm">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Money out
                </p>
                {statement.expensesByCategory.length === 0 ? (
                  <p className="text-muted-foreground">Nothing was spent this month.</p>
                ) : (
                  statement.expensesByCategory.map((c) => (
                    <StatementRow key={c.categoryId ?? c.name} label={c.name} value={c.amount} />
                  ))
                )}
              </div>
            </CardContent>
          </Card>

          {/* In vs out over time */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Money in and out</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={cashFlowData} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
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
                      width={64}
                      className="text-xs"
                      stroke="hsl(var(--muted-foreground))"
                      tickFormatter={(v: number) => formatCurrency(v)}
                    />
                    <Tooltip
                      cursor={{ fill: 'hsl(var(--muted))', opacity: 0.4 }}
                      contentStyle={{
                        background: 'hsl(var(--card))',
                        border: '1px solid hsl(var(--border))',
                        borderRadius: 'var(--radius)',
                        fontSize: 12,
                      }}
                      formatter={(value: number, name: string) => [
                        formatCurrency(value),
                        name === 'income' ? 'In' : name === 'expenses' ? 'Out' : 'Net',
                      ]}
                    />
                    <Bar dataKey="income" fill="hsl(var(--success))" radius={[4, 4, 0, 0]} maxBarSize={28} />
                    <Bar
                      dataKey="expenses"
                      fill="hsl(var(--destructive))"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={28}
                    />
                    <Line
                      type="monotone"
                      dataKey="net"
                      stroke="hsl(var(--primary))"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 flex flex-wrap justify-center gap-4 text-xs text-muted-foreground">
                <Legend color="hsl(var(--success))" label="Money in" />
                <Legend color="hsl(var(--destructive))" label="Money out" />
                <Legend color="hsl(var(--primary))" label="Net for the month" />
              </div>
            </CardContent>
          </Card>

          <div className="grid items-start gap-4 lg:grid-cols-2">
            <CategoryChart
              title={`Where the money went — last ${months} months`}
              rows={expensesByCategory}
              emptyText="Nothing spent in this period."
            />
            <CategoryChart
              title={`Where the money came from — last ${months} months`}
              rows={incomeByCategory}
              emptyText="Nothing received in this period."
            />
          </div>

          {/* How the house's money is currently divided */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">How the money is divided right now</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 pt-0">
              {allocation.length === 0 ? (
                <p className="py-4 text-center text-sm text-muted-foreground">
                  The house holds nothing at the moment.
                </p>
              ) : (
                allocation.map((slice) => (
                  <div key={slice.potId}>
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="truncate">{slice.name}</span>
                      <span className="shrink-0 font-medium tabular-nums">
                        {formatCurrency(slice.amount)}{' '}
                        <span className="text-xs text-muted-foreground">{slice.share}%</span>
                      </span>
                    </div>
                    <MoneyBar
                      value={slice.share}
                      max={100}
                      className="mt-1 h-1.5"
                      barClassName={
                        slice.type === 'main' ? 'bg-primary' : accentOf('info').bar
                      }
                    />
                  </div>
                ))
              )}
              <div className="grid grid-cols-2 gap-3 border-t border-border pt-3 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">Free to use</p>
                  <p className="font-semibold tabular-nums">{formatCurrency(statement.unallocated)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Set aside</p>
                  <p className="font-semibold tabular-nums">{formatCurrency(statement.allocated)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Owed to you</p>
                  <p className="font-semibold tabular-nums">{formatCurrency(statement.receivable)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">You owe</p>
                  <p className="font-semibold tabular-nums">{formatCurrency(statement.payable)}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}

function CategoryChart({
  title,
  rows,
  emptyText,
}: {
  title: string
  rows: CategoryTotal[]
  emptyText: string
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">{emptyText}</p>
        ) : (
          <>
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={rows}
                    dataKey="amount"
                    nameKey="name"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={2}
                    stroke="none"
                  >
                    {rows.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      background: 'hsl(var(--card))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: 'var(--radius)',
                      fontSize: 12,
                    }}
                    formatter={(value: number) => formatCurrency(value)}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <ul className="mt-3 space-y-1.5">
              {rows.slice(0, 6).map((row, i) => (
                <li
                  key={row.categoryId ?? row.name}
                  className="flex items-center justify-between gap-3 text-sm"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ background: CHART_COLORS[i % CHART_COLORS.length] }}
                    />
                    <span className="truncate">{row.name}</span>
                  </span>
                  <span className="shrink-0 tabular-nums">
                    {formatCurrency(row.amount)}{' '}
                    <span className="text-xs text-muted-foreground">{row.share}%</span>
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  )
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="size-2.5 rounded-full" style={{ background: color }} />
      {label}
    </span>
  )
}

function StatementRow({
  label,
  value,
  tone,
  strong,
  hint,
}: {
  label: string
  value: number
  tone?: 'positive' | 'negative'
  strong?: boolean
  hint?: string
}) {
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <span className={cn('text-muted-foreground', strong && 'font-medium text-foreground')}>
          {label}
        </span>
        <span
          className={cn(
            'tabular-nums',
            strong ? 'font-bold' : 'font-medium',
            tone === 'positive' && 'text-success',
            tone === 'negative' && 'text-destructive'
          )}
        >
          {formatCurrency(value)}
        </span>
      </div>
      {hint && <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  )
}
