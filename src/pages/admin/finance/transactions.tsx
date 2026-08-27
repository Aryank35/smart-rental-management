import { useState } from 'react'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Filter,
  Pencil,
  Receipt,
  RotateCcw,
  Search,
  Wallet,
  X,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { FormField } from '@/components/ui/form-field'
import { Input } from '@/components/ui/input'
import { Pagination } from '@/components/ui/pagination'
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
import { useTenantOptions } from '@/features/admin/queries'
import type { TransactionFilters } from '@/features/finance/api'
import { useFinanceCategories, usePots, useTransactions } from '@/features/finance/queries'
import type { Scope, Transaction, TransactionType } from '@/features/finance/types'
import {
  monthLabel,
  monthOptions,
  scopeLabels,
  transactionTypeLabels,
} from '@/features/finance/utils'
import { cn, formatCurrency, formatDate } from '@/lib/utils'
import { ErrorState } from '../components/admin-ui'
import { AmountCell } from './components/finance-ui'
import { MovementModal, type MovementKind } from './components/movement-modal'
import { VoidTransactionModal } from './components/void-modal'

const ALL = 'all'

/**
 * The ledger: every movement of house money, searchable and filterable.
 *
 * Paged on the server — the browser never holds the whole history, and the
 * running balance in the last column is worked out in the database rather than
 * by adding up rows on screen.
 */
export function FinanceTransactionsPage() {
  const [filters, setFilters] = useState<TransactionFilters>({
    page: 1,
    pageSize: 25,
    sort: 'date',
    order: 'desc',
  })
  const [searchDraft, setSearchDraft] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  const [movement, setMovement] = useState<MovementKind | null>(null)
  const [editing, setEditing] = useState<Transaction | null>(null)
  const [voiding, setVoiding] = useState<Transaction | null>(null)

  const data = useTransactions(filters)
  const pots = usePots()
  const categories = useFinanceCategories()
  const tenants = useTenantOptions()

  /** Any filter change puts the reader back on page one. */
  const setFilter = <K extends keyof TransactionFilters>(key: K, value: TransactionFilters[K]) =>
    setFilters((prev) => ({ ...prev, [key]: value, page: 1 }))

  const clearFilters = () => {
    setSearchDraft('')
    setFilters({ page: 1, pageSize: 25, sort: 'date', order: 'desc' })
  }

  const activeFilterCount = [
    filters.type,
    filters.potId,
    filters.categoryId,
    filters.tenantId,
    filters.scope,
    filters.month,
    filters.search,
    filters.includeVoided ? 'voided' : undefined,
  ].filter(Boolean).length

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => setMovement('income')}>
          <ArrowDownLeft className="size-4" /> Money in
        </Button>
        <Button variant="outline" onClick={() => setMovement('expense')}>
          <ArrowUpRight className="size-4" /> Record a spend
        </Button>
        <Button variant="outline" onClick={() => setMovement('withdrawal')}>
          <Wallet className="size-4" /> Take money out
        </Button>
      </div>

      {/* Search + filters */}
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <form
              className="min-w-[200px] flex-1"
              onSubmit={(e) => {
                e.preventDefault()
                setFilter('search', searchDraft.trim() || undefined)
              }}
            >
              <Input
                placeholder="Search descriptions…"
                leadingIcon={<Search />}
                value={searchDraft}
                onChange={(e) => setSearchDraft(e.target.value)}
                onBlur={() => setFilter('search', searchDraft.trim() || undefined)}
              />
            </form>

            <Button variant="outline" onClick={() => setShowFilters((v) => !v)}>
              <Filter className="size-4" />
              Filters
              {activeFilterCount > 0 && (
                <Badge variant="secondary" className="ml-1">
                  {activeFilterCount}
                </Badge>
              )}
            </Button>
            {activeFilterCount > 0 && (
              <Button variant="ghost" onClick={clearFilters}>
                <X className="size-4" /> Clear
              </Button>
            )}
          </div>

          {showFilters && (
            <div className="grid gap-3 border-t border-border pt-3 sm:grid-cols-2 lg:grid-cols-4">
              <FormField label="Type">
                <Select
                  value={filters.type ?? ALL}
                  onValueChange={(v) =>
                    setFilter('type', v === ALL ? undefined : (v as TransactionType))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>Everything</SelectItem>
                    {(Object.keys(transactionTypeLabels) as TransactionType[]).map((t) => (
                      <SelectItem key={t} value={t}>
                        {transactionTypeLabels[t]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>

              <FormField label="Pot">
                <Select
                  value={filters.potId ?? ALL}
                  onValueChange={(v) => setFilter('potId', v === ALL ? undefined : v)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>Every pot</SelectItem>
                    {(pots.data ?? []).map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>

              <FormField label="Category">
                <Select
                  value={filters.categoryId ?? ALL}
                  onValueChange={(v) => setFilter('categoryId', v === ALL ? undefined : v)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>Every category</SelectItem>
                    {(categories.data ?? []).map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>

              <FormField label="Month">
                <Select
                  value={filters.month ?? ALL}
                  onValueChange={(v) => setFilter('month', v === ALL ? undefined : v)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>All time</SelectItem>
                    {monthOptions().map((m) => (
                      <SelectItem key={m} value={m}>
                        {monthLabel(m)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>

              <FormField label="Who it was for">
                <Select
                  value={filters.scope ?? ALL}
                  onValueChange={(v) => setFilter('scope', v === ALL ? undefined : (v as Scope))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>Everyone</SelectItem>
                    {(Object.keys(scopeLabels) as Scope[]).map((s) => (
                      <SelectItem key={s} value={s}>
                        {scopeLabels[s]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>

              <FormField label="Tenant">
                <Select
                  value={filters.tenantId ?? ALL}
                  onValueChange={(v) => setFilter('tenantId', v === ALL ? undefined : v)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>Any tenant</SelectItem>
                    {(tenants.data ?? []).map((t) => (
                      <SelectItem key={t.userId} value={t.userId}>
                        {t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>

              <FormField label="Sort by">
                <Select
                  value={`${filters.sort}-${filters.order}`}
                  onValueChange={(v) => {
                    const [sort, order] = v.split('-') as ['date' | 'amount', 'asc' | 'desc']
                    setFilters((prev) => ({ ...prev, sort, order, page: 1 }))
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="date-desc">Newest first</SelectItem>
                    <SelectItem value="date-asc">Oldest first</SelectItem>
                    <SelectItem value="amount-desc">Largest first</SelectItem>
                    <SelectItem value="amount-asc">Smallest first</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>

              <FormField label="Reversed records">
                <Select
                  value={filters.includeVoided ? 'show' : 'hide'}
                  onValueChange={(v) => setFilter('includeVoided', v === 'show')}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="hide">Hidden</SelectItem>
                    <SelectItem value="show">Shown</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
            </div>
          )}
        </CardContent>
      </Card>

      {data.isError ? (
        <ErrorState onRetry={data.refetch} />
      ) : data.isLoading || !data.data ? (
        <Skeleton className="h-[420px] rounded-lg" />
      ) : data.data.rows.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title={activeFilterCount ? 'Nothing matches' : 'No movements yet'}
          description={
            activeFilterCount
              ? 'Try widening the filters.'
              : 'Rent and utility payments arrive here on their own. Anything else you record yourself.'
          }
          action={
            activeFilterCount ? (
              <Button variant="outline" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : (
              <Button onClick={() => setMovement('income')}>Record money in</Button>
            )
          }
        />
      ) : (
        <>
          <TableWrapper className={cn(data.isFetching && 'opacity-60 transition-opacity')}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>What it was</TableHead>
                  <TableHead className="hidden md:table-cell">Category</TableHead>
                  <TableHead className="hidden lg:table-cell">Pot</TableHead>
                  <TableHead className="hidden lg:table-cell">For</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="hidden text-right xl:table-cell">Balance</TableHead>
                  <TableHead className="w-16" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.data.rows.map((row) => (
                  <TableRow key={row.id} className={cn(row.status === 'voided' && 'opacity-60')}>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      {formatDate(row.date)}
                    </TableCell>
                    <TableCell>
                      <p className="font-medium">
                        {row.description || transactionTypeLabels[row.type]}
                      </p>
                      <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        {transactionTypeLabels[row.type]}
                        {row.referenceType === 'bill' && (
                          <Badge variant="secondary">From a bill</Badge>
                        )}
                        {row.referenceType === 'billing-run' && (
                          <Badge variant="secondary">Utility bill</Badge>
                        )}
                        {row.recoverable && <Badge variant="info">Recoverable</Badge>}
                        {row.status === 'voided' && <Badge variant="secondary">Reversed</Badge>}
                      </p>
                    </TableCell>
                    <TableCell className="hidden text-sm md:table-cell">
                      {row.categoryName || '—'}
                    </TableCell>
                    <TableCell className="hidden text-sm lg:table-cell">
                      {row.direction === 'internal'
                        ? `${row.fromPotName} → ${row.toPotName}`
                        : (row.fromPotName ?? row.toPotName ?? '—')}
                    </TableCell>
                    <TableCell className="hidden text-sm lg:table-cell">
                      {row.tenantName ?? scopeLabels[row.scope]}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right">
                      <AmountCell
                        amount={row.amount}
                        direction={row.direction}
                        voided={row.status === 'voided'}
                      />
                    </TableCell>
                    <TableCell className="hidden whitespace-nowrap text-right text-sm tabular-nums text-muted-foreground xl:table-cell">
                      {row.runningBalance !== null ? formatCurrency(row.runningBalance) : '—'}
                    </TableCell>
                    <TableCell>
                      {row.editable && (
                        <div className="flex justify-end gap-0.5">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-8"
                            aria-label="Edit"
                            onClick={() => setEditing(row)}
                          >
                            <Pencil className="size-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-8 text-destructive"
                            aria-label="Reverse"
                            onClick={() => setVoiding(row)}
                          >
                            <RotateCcw className="size-4" />
                          </Button>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableWrapper>

          <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
            <p className="text-xs text-muted-foreground">
              {data.data.total} record{data.data.total === 1 ? '' : 's'}
            </p>
            {data.data.pageCount > 1 && (
              <Pagination
                page={data.data.page}
                pageCount={data.data.pageCount}
                onPageChange={(page) => setFilters((prev) => ({ ...prev, page }))}
              />
            )}
          </div>
        </>
      )}

      <MovementModal
        kind={movement ?? 'income'}
        open={movement !== null}
        onOpenChange={(open) => !open && setMovement(null)}
      />
      <MovementModal
        kind={
          editing?.type === 'income'
            ? 'income'
            : editing?.type === 'owner_withdrawal'
              ? 'withdrawal'
              : 'expense'
        }
        open={!!editing}
        onOpenChange={(open) => !open && setEditing(null)}
        editing={editing}
      />
      <VoidTransactionModal
        transaction={voiding}
        onOpenChange={(open) => !open && setVoiding(null)}
      />
    </div>
  )
}
