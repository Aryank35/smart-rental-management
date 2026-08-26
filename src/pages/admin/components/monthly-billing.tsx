import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  CalendarRange,
  CheckCircle2,
  FileText,
  Loader2,
  Lock,
  RotateCcw,
  TriangleAlert,
} from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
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
import {
  finalizeBillingRun,
  openBillingRun,
  previewBillingRun,
  reopenBillingRun,
  saveBillingRun,
  type SaveRunPayload,
} from '@/features/utility/api'
import { UtilityBillModal } from '@/features/utility/components/bill-modal'
import { useBillingRun, useBillingRuns, utilityKeys } from '@/features/utility/queries'
import type {
  AllocationSummary,
  BillLine,
  BillingRunView,
  MainMeterRow,
  ResolvedMain,
  UtilityBillRecord,
} from '@/features/utility/types'
import { toast } from '@/hooks/use-toast'
import { cn, formatCurrency, formatDate, formatRate } from '@/lib/utils'

const currentPeriod = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

/** One main meter's editable figures, keyed by meter id. */
interface MainDraft {
  currentReading: string
  units: string
  amount: string
}

/** Local edits before they are sent to the server for recalculation. */
interface DraftState {
  /** Per-connection figures — a property may have several main meters. */
  mains: Record<string, MainDraft>
  /** Used only when a utility has no main meter recorded. */
  mainUnits: string
  mainAmount: string
  waterTotalAmount: string
  commonTotalAmount: string
  /** Current readings keyed by meter id — a tenant may hold several. */
  readings: Record<string, string>
  overrides: Record<string, string>
}

const numberOrNull = (value: string) => {
  const trimmed = value.trim()
  if (trimmed === '') return null
  const n = Number(trimmed)
  return Number.isFinite(n) ? n : null
}

const str = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n))

function draftFromView(view: BillingRunView): DraftState {
  const readings: Record<string, string> = {}
  const overrides: Record<string, string> = {}
  for (const t of view.tenants) {
    for (const meter of t.meters) {
      readings[meter.meterId] = str(meter.currentReading)
      overrides[meter.meterId] = meter.overrideReason ?? ''
    }
  }

  const mains: Record<string, MainDraft> = {}
  for (const row of [...view.mains.electricity, ...view.mains.water, ...view.mains.common]) {
    mains[row.meterId] = {
      currentReading: str(row.currentReading),
      units: str(row.units),
      amount: str(row.amount),
    }
  }

  return {
    mains,
    mainUnits: str(view.run.electricity.mainUnits),
    mainAmount: str(view.run.electricity.mainAmount),
    waterTotalAmount: str(view.run.water.totalAmount),
    commonTotalAmount: str(view.run.common.totalAmount),
    readings,
    overrides,
  }
}

export function MonthlyBilling({ propertyId }: { propertyId: string }) {
  const queryClient = useQueryClient()
  const runs = useBillingRuns(propertyId)
  const [period, setPeriod] = useState(currentPeriod)
  const [runId, setRunId] = useState<string | null>(null)
  const run = useBillingRun(runId)

  // Jump to the period's run whenever the property or period changes.
  useEffect(() => {
    const match = runs.data?.find((r) => r.period === period)
    setRunId(match?.id ?? null)
  }, [runs.data, period, propertyId])

  const open = useMutation({
    mutationFn: () => openBillingRun({ propertyId, period }),
    onSuccess: (view) => {
      queryClient.setQueryData(utilityKeys.run(view.run.id), view)
      queryClient.invalidateQueries({ queryKey: utilityKeys.runs(propertyId) })
      setRunId(view.run.id)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarRange className="size-4" /> Billing period
          </CardTitle>
          <CardDescription>
            Pick the month you are billing for. Nothing is charged until you review the preview and
            confirm.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-3">
          <FormField label="Period" htmlFor="period" className="w-[200px]">
            <Input
              id="period"
              type="month"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
            />
          </FormField>
          {!runId && (
            <Button loading={open.isPending} onClick={() => open.mutate()}>
              Start billing for this month
            </Button>
          )}
          {runId && run.data && (
            <Badge variant={run.data.run.status === 'finalized' ? 'success' : 'secondary'}>
              {run.data.run.status === 'finalized' ? 'Finalized' : 'Draft'}
            </Badge>
          )}
        </CardContent>
      </Card>

      {runId && run.isLoading && <Skeleton className="h-[400px] rounded-lg" />}
      {runId && run.data && <RunEditor propertyId={propertyId} view={run.data} />}

      <RunHistory propertyId={propertyId} onSelect={(p) => setPeriod(p)} />
    </div>
  )
}

function RunEditor({ propertyId, view }: { propertyId: string; view: BillingRunView }) {
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState<DraftState>(() => draftFromView(view))
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [reopenOpen, setReopenOpen] = useState(false)
  const [reopenReason, setReopenReason] = useState('')
  const [billId, setBillId] = useState<string | null>(null)

  useEffect(() => setDraft(draftFromView(view)), [view])

  const { run, mains, tenants } = view
  const config = run.config
  const finalized = run.status === 'finalized'

  const applyView = (next: BillingRunView) => {
    queryClient.setQueryData(utilityKeys.run(next.run.id), next)
    queryClient.invalidateQueries({ queryKey: utilityKeys.runs(propertyId) })
    queryClient.invalidateQueries({ queryKey: utilityKeys.meters(propertyId) })
  }

  /** The typed figures, in the shape both preview and save expect. */
  const payload = useMemo<SaveRunPayload>(() => {
    const mainEntries = (rows: typeof mains.electricity) =>
      rows.map((row) => ({
        meterId: row.meterId,
        currentReading: numberOrNull(draft.mains[row.meterId]?.currentReading ?? ''),
        units: numberOrNull(draft.mains[row.meterId]?.units ?? ''),
        amount: numberOrNull(draft.mains[row.meterId]?.amount ?? ''),
      }))

    return {
      electricity: {
        mains: mainEntries(mains.electricity),
        mainUnits: numberOrNull(draft.mainUnits),
        mainAmount: numberOrNull(draft.mainAmount),
      },
      water: {
        mains: mainEntries(mains.water),
        totalAmount: numberOrNull(draft.waterTotalAmount),
      },
      common: {
        mains: mainEntries(mains.common),
        totalAmount: numberOrNull(draft.commonTotalAmount),
      },
      tenants: tenants.map((t) => ({
        tenancyId: t.tenancyId,
        meters: t.meters.map((meter) => ({
          meterId: meter.meterId,
          currentReading: numberOrNull(draft.readings[meter.meterId] ?? ''),
          overrideReason: draft.overrides[meter.meterId] ?? '',
        })),
      })),
    }
  }, [draft, mains, tenants])

  /**
   * Live figures. They start as whatever the server last calculated and are
   * refreshed — by the server engine, never in this component — a moment after
   * the owner stops typing.
   */
  const [preview, setPreview] = useState(view.preview)
  useEffect(() => setPreview(view.preview), [view.preview])

  const recalculate = useMutation({
    mutationFn: (input: SaveRunPayload) => previewBillingRun(run.id, input),
    onSuccess: (result) => setPreview(result.preview),
  })

  // Debounced so a burst of keystrokes costs one calculation, not twenty.
  const payloadKey = JSON.stringify(payload)
  const lastCalculated = useRef(payloadKey)
  const recalculateRef = useRef(recalculate)
  recalculateRef.current = recalculate

  useEffect(() => {
    if (finalized || payloadKey === lastCalculated.current) return
    const timer = setTimeout(() => {
      lastCalculated.current = payloadKey
      recalculateRef.current.mutate(JSON.parse(payloadKey) as SaveRunPayload)
    }, 400)
    return () => clearTimeout(timer)
  }, [payloadKey, finalized])

  const save = useMutation({
    mutationFn: () => saveBillingRun(run.id, payload),
    onSuccess: (next) => {
      applyView(next)
      toast.success('Draft saved.')
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const finalize = useMutation({
    // Save first so the figures on screen are exactly the ones billed.
    mutationFn: async () => {
      await saveBillingRun(run.id, payload)
      return finalizeBillingRun(run.id)
    },
    onSuccess: (next) => {
      applyView(next)
      queryClient.invalidateQueries({ queryKey: ['admin'] })
      setConfirmOpen(false)
      toast.success(`${next.bills.length} bills generated for ${next.run.periodLabel}.`)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const reopen = useMutation({
    mutationFn: () => reopenBillingRun(run.id, reopenReason.trim()),
    onSuccess: (next) => {
      applyView(next)
      queryClient.invalidateQueries({ queryKey: ['admin'] })
      setReopenOpen(false)
      setReopenReason('')
      toast.success('Bill reopened. The generated charges have been withdrawn.')
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const blocking = preview.issues.filter((i) => i.level === 'blocking')
  const warnings = preview.issues.filter((i) => i.level === 'warning')
  const issueFor = (tenancyId: string) =>
    preview.issues.find((i) => i.tenancyId === tenancyId && i.level === 'blocking')

  const setMain = (meterId: string, patch: Partial<MainDraft>) =>
    setDraft((d) => ({
      ...d,
      mains: {
        ...d.mains,
        [meterId]: {
          ...{ currentReading: '', units: '', amount: '' },
          ...d.mains[meterId],
          ...patch,
        },
      },
    }))

  /** What the provider charged across every electricity connection. */
  const electricityBillTotal = useMemo(
    () =>
      preview.mains.reduce<number | null>(
        (sum, m) => (m.amount === null ? sum : (sum ?? 0) + m.amount),
        null
      ),
    [preview.mains]
  )

  /** Every connection the server resolved, across all three utilities. */
  const rateFor = useMemo(() => {
    const byMeter = new Map(
      [...preview.mains, ...preview.waterMains, ...preview.commonMains].map((m) => [m.meterId, m])
    )
    return (meterId: string) => byMeter.get(meterId) ?? null
  }, [preview.mains, preview.waterMains, preview.commonMains])

  return (
    <>
      {finalized && (
        <Alert variant="success">
          <AlertTitle>Finalized on {run.finalizedAt ? formatDate(run.finalizedAt) : '—'}</AlertTitle>
          <AlertDescription>
            These bills are historical records. Reopen the period if a correction is genuinely
            needed — it is recorded in the audit trail.
          </AlertDescription>
        </Alert>
      )}

      {/* Electricity ------------------------------------------------ */}
      {config.electricity.mode !== 'none' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Main electricity {mains.electricity.length > 1 ? 'bills' : 'bill'}
            </CardTitle>
            <CardDescription>
              {config.electricity.mode === 'fixed'
                ? `Every tenant is charged a fixed ${formatCurrency(config.electricity.fixedAmount)}.`
                : config.electricity.rateSource === 'manual'
                  ? `Charged at your fixed rate of ${formatRate(config.electricity.manualRate)} per unit.`
                  : mains.electricity.length > 1
                    ? 'Each connection is priced on its own bill. Tenants on a connection pay its rate; the rest pay the blended rate.'
                    : 'The provider’s bill divided by the main meter units gives the rate per unit.'}
            </CardDescription>
          </CardHeader>
          {config.electricity.mode === 'metered' && (
            <CardContent className="space-y-4">
              {mains.electricity.length > 0 ? (
                <MainMeterTable
                  rows={mains.electricity}
                  draft={draft}
                  setMain={setMain}
                  rateFor={rateFor}
                  disabled={finalized}
                  showAmount={config.electricity.rateSource === 'derived'}
                  showRate
                  showAllocation
                />
              ) : (
                // No main meter recorded — the owner types the property total.
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField label="Main meter units" htmlFor="main-units" required>
                    <Input
                      id="main-units"
                      type="number"
                      disabled={finalized}
                      value={draft.mainUnits}
                      onChange={(e) => setDraft({ ...draft, mainUnits: e.target.value })}
                    />
                  </FormField>
                  {config.electricity.rateSource === 'derived' && (
                    <FormField label="Electricity bill amount (₹)" htmlFor="main-amount" required>
                      <Input
                        id="main-amount"
                        type="number"
                        disabled={finalized}
                        value={draft.mainAmount}
                        onChange={(e) => setDraft({ ...draft, mainAmount: e.target.value })}
                      />
                    </FormField>
                  )}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Total
                  label="Main meter units consumed"
                  value={preview.mainUnits}
                  currency={false}
                  unit="units"
                />
                <Total label="Total electricity bill" value={electricityBillTotal} currency />
                <Total
                  label={mains.electricity.length > 1 ? 'Blended rate' : 'Rate'}
                  value={preview.rate}
                  currency
                  precise
                  suffix="/ unit"
                />
                <Total
                  label="Metered to tenants"
                  value={preview.electricityAllocation.allocatedUnits}
                  currency={false}
                  unit="units"
                  hint={
                    preview.electricityAllocation.remainingUnits !== null
                      ? `${preview.electricityAllocation.remainingUnits} left for common areas`
                      : undefined
                  }
                />
              </div>
            </CardContent>
          )}
        </Card>
      )}

      {/* Tenant readings -------------------------------------------- */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Tenant readings</CardTitle>
          <CardDescription>
            Previous readings carry forward from the last finalized bill. Enter this month’s current
            reading only.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <TableWrapper>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tenant</TableHead>
                  <TableHead>Meter</TableHead>
                  <TableHead className="hidden md:table-cell">Connection</TableHead>
                  <TableHead>Previous</TableHead>
                  <TableHead>Current</TableHead>
                  <TableHead className="text-right">Used</TableHead>
                  <TableHead className="text-right">Rate</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tenants.map((t) => {
                  const result = preview.tenants.find((p) => p.tenancyId === t.tenancyId)
                  const issue = issueFor(t.tenancyId)
                  // A tenant is responsible for every meter fitted to their unit,
                  // so each one gets its own row and its own reading.
                  const meterLines = [
                    ...(result?.electricity.meters ?? []),
                    ...(result?.water.meters ?? []),
                  ]
                  const lineFor = (meterId: string) => meterLines.find((m) => m.meterId === meterId)

                  if (t.meters.length === 0) {
                    return (
                      <TableRow key={t.tenancyId}>
                        <TableCell>
                          <p className="font-medium">{t.name}</p>
                          <p className="text-xs text-muted-foreground">Unit {t.roomNumber}</p>
                        </TableCell>
                        <TableCell colSpan={6} className="text-sm text-destructive">
                          {issue?.message ?? 'No sub-meter assigned — add one in Setup.'}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">—</TableCell>
                      </TableRow>
                    )
                  }

                  return t.meters.map((meter, index) => {
                    const line = lineFor(meter.meterId)
                    const first = index === 0
                    return (
                      <TableRow key={meter.meterId}>
                        <TableCell className={cn(!first && 'border-t-0 pt-0')}>
                          {first ? (
                            <>
                              <p className="font-medium">{t.name}</p>
                              <p className="text-xs text-muted-foreground">
                                Unit {t.roomNumber}
                                {t.meters.length > 1 && ` · ${t.meters.length} meters`}
                              </p>
                              {issue && (
                                <p className="mt-1 text-xs text-destructive">{issue.message}</p>
                              )}
                            </>
                          ) : null}
                        </TableCell>
                        <TableCell>
                          <span className="text-sm">{meter.label}</span>
                          {meter.kind === 'water' && (
                            <span className="ml-1 text-[11px] text-muted-foreground">(water)</span>
                          )}
                        </TableCell>
                        <TableCell className="hidden text-xs md:table-cell">
                          {meter.parentMeterLabel ?? (
                            <span className="text-destructive">Not assigned</span>
                          )}
                        </TableCell>
                        <TableCell className="tabular-nums">{meter.previousReading}</TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            className="h-9 w-24"
                            disabled={finalized}
                            value={draft.readings[meter.meterId] ?? ''}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                readings: { ...draft.readings, [meter.meterId]: e.target.value },
                              })
                            }
                          />
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {line?.consumption ?? '—'}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {line?.rate != null ? formatRate(line.rate) : '—'}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {line ? formatCurrency(line.amount) : '—'}
                          {first && t.meters.length > 1 && result && (
                            <span className="block text-[11px] text-muted-foreground">
                              total {formatCurrency(result.total)}
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    )
                  })
                })}
              </TableBody>
            </Table>
          </TableWrapper>

          {config.electricity.mode === 'metered' && (
            <AllocationBar
              label="Electricity"
              allocation={preview.electricityAllocation}
              busy={recalculate.isPending}
            />
          )}
          {preview.waterAllocation && (
            <AllocationBar
              label="Water"
              allocation={preview.waterAllocation}
              busy={recalculate.isPending}
            />
          )}
        </CardContent>
      </Card>

      {/* Water + common --------------------------------------------- */}
      {(config.water.mode === 'metered' || config.common.mode === 'metered') && (
        <div className="grid gap-4">
          {config.water.mode === 'metered' && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Water {mains.water.length > 1 ? '· several connections' : ''}
                </CardTitle>
                <CardDescription>
                  {config.water.allocation === 'equal'
                    ? 'Every connection’s bill is added up, then split equally between tenants.'
                    : 'Every connection’s bill is added up, then split by each tenant’s water sub-meter.'}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {mains.water.length > 0 ? (
                  <MainMeterTable
                    rows={mains.water}
                    draft={draft}
                    setMain={setMain}
                    rateFor={rateFor}
                    disabled={finalized}
                    showAmount
                    showAllocation={config.water.allocation === 'submeter'}
                  />
                ) : (
                  <FormField label="Water bill amount (₹)" htmlFor="water-amount" required>
                    <Input
                      id="water-amount"
                      type="number"
                      className="max-w-xs"
                      disabled={finalized}
                      value={draft.waterTotalAmount}
                      onChange={(e) => setDraft({ ...draft, waterTotalAmount: e.target.value })}
                    />
                  </FormField>
                )}
                <p className="text-sm">
                  To distribute:{' '}
                  <span className="font-semibold tabular-nums">
                    {formatCurrency(preview.totals.water)}
                  </span>
                </p>
              </CardContent>
            </Card>
          )}

          {config.common.mode === 'metered' && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Common charges {mains.common.length > 1 ? '· several connections' : ''}
                </CardTitle>
                <CardDescription>
                  Every connection’s bill is added up, then split equally between tenants.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {mains.common.length > 0 ? (
                  <MainMeterTable
                    rows={mains.common}
                    draft={draft}
                    setMain={setMain}
                    rateFor={rateFor}
                    disabled={finalized}
                    showAmount
                  />
                ) : (
                  <FormField label="Amount to distribute (₹)" htmlFor="common-amount" required>
                    <Input
                      id="common-amount"
                      type="number"
                      className="max-w-xs"
                      disabled={finalized}
                      value={draft.commonTotalAmount}
                      onChange={(e) => setDraft({ ...draft, commonTotalAmount: e.target.value })}
                    />
                  </FormField>
                )}
                <p className="text-sm">
                  To distribute:{' '}
                  <span className="font-semibold tabular-nums">
                    {formatCurrency(preview.totals.common)}
                  </span>
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Preview + actions ------------------------------------------ */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            {finalized ? 'Generated bills' : 'Preview'}
            {!finalized && recalculate.isPending && (
              <span className="inline-flex items-center gap-1 text-xs font-normal text-muted-foreground">
                <Loader2 className="size-3.5 animate-spin" />
                Calculating…
              </span>
            )}
          </CardTitle>
          <CardDescription>
            {finalized
              ? 'Open any bill to view the full calculation or print it.'
              : 'Updates as you fill the fields in — every number is calculated by the server.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Total label="Electricity" value={preview.totals.electricity} />
            <Total label="Water" value={preview.totals.water} />
            <Total label="Common" value={preview.totals.common} />
            <Total label="Grand total" value={preview.totals.grand} emphasise />
          </div>

          {blocking.length > 0 && !finalized && (
            <Alert variant="warning">
              <AlertTitle>
                {blocking.length} thing{blocking.length === 1 ? '' : 's'} to fix before finalizing
              </AlertTitle>
              <AlertDescription>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {blocking.slice(0, 6).map((issue, i) => (
                    <li key={`${issue.code}-${i}`}>{issue.message}</li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          )}
          {warnings.length > 0 && (
            <Alert variant="info">
              <AlertTitle>Accepted overrides</AlertTitle>
              <AlertDescription>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {warnings.map((issue, i) => (
                    <li key={`${issue.code}-${i}`}>{issue.message}</li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          )}

          {!finalized && preview.tenants.length > 0 && (
            // Each tenant's bill, component by component — the same numbers the
            // tenant will see, before anything is charged.
            <TableWrapper>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tenant</TableHead>
                    <TableHead className="text-right">Electricity</TableHead>
                    <TableHead className="text-right">Water</TableHead>
                    <TableHead className="text-right">Common</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {preview.tenants.map((t) => (
                    <TableRow key={t.tenancyId} className={cn(t.incomplete && 'opacity-60')}>
                      <TableCell>
                        <p className="font-medium">{t.name}</p>
                        <p className="text-xs text-muted-foreground">Unit {t.roomNumber}</p>
                      </TableCell>
                      <ComponentCell line={t.electricity} />
                      <ComponentCell line={t.water} />
                      <ComponentCell line={t.common} />
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatCurrency(t.total)}
                      </TableCell>
                    </TableRow>
                  ))}
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableCell className="font-semibold">
                      All {preview.totals.tenantCount} tenants
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatCurrency(preview.totals.electricity)}
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatCurrency(preview.totals.water)}
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatCurrency(preview.totals.common)}
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatCurrency(preview.totals.grand)}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </TableWrapper>
          )}

          {finalized ? (
            <TableWrapper>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tenant</TableHead>
                    <TableHead className="hidden sm:table-cell">Bill no.</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead className="text-right">Bill</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {view.bills.map((b) => (
                    <TableRow key={b.id}>
                      <TableCell>
                        <p className="font-medium">{b.tenantName}</p>
                        <p className="text-xs text-muted-foreground">Unit {b.roomNumber}</p>
                      </TableCell>
                      <TableCell className="hidden font-mono text-xs sm:table-cell">
                        {b.billNo}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {formatCurrency(b.total)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="outline" size="sm" onClick={() => setBillId(b.id)}>
                          <FileText className="size-4" />
                          View
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableWrapper>
          ) : (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <p className="mr-auto text-xs text-muted-foreground">
                Figures update automatically. Save to keep the draft for later; finalizing saves
                it first.
              </p>
              <Button variant="outline" loading={save.isPending} onClick={() => save.mutate()}>
                Save draft
              </Button>
              <Button disabled={!preview.canFinalize} onClick={() => setConfirmOpen(true)}>
                <CheckCircle2 className="size-4" />
                Finalize &amp; generate bills
              </Button>
            </div>
          )}

          {finalized && (
            <div className="flex justify-end">
              <Button variant="outline" onClick={() => setReopenOpen(true)}>
                <RotateCcw className="size-4" />
                Reopen for correction
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {run.audit.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Lock className="size-4" /> Audit trail
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 text-sm">
            {run.audit
              .slice()
              .reverse()
              .slice(0, 8)
              .map((entry, i) => (
                <div key={i} className="flex flex-wrap justify-between gap-2 border-b border-border pb-1.5 last:border-0">
                  <span>
                    <span className="font-medium capitalize">{entry.action}</span>
                    {entry.byName ? ` by ${entry.byName}` : ''}
                    {entry.reason ? ` — ${entry.reason}` : ''}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {entry.at ? formatDate(entry.at) : ''} · {entry.details}
                  </span>
                </div>
              ))}
          </CardContent>
        </Card>
      )}

      {/* Confirm finalize */}
      <Modal open={confirmOpen} onOpenChange={setConfirmOpen}>
        <ModalContent>
          <ModalHeader>
            <ModalTitle>Generate {preview.totals.tenantCount} bills?</ModalTitle>
            <ModalDescription>
              {run.periodLabel} · due {formatDate(run.dueDate)}
            </ModalDescription>
          </ModalHeader>
          <div className="space-y-2 rounded-lg border border-border p-3 text-sm">
            <Row label="Total electricity" value={formatCurrency(preview.totals.electricity)} />
            <Row label="Total water" value={formatCurrency(preview.totals.water)} />
            <Row label="Total common" value={formatCurrency(preview.totals.common)} />
            <div className="border-t border-border pt-2">
              <Row label="Grand total" value={formatCurrency(preview.totals.grand)} strong />
            </div>
          </div>
          <p className="text-sm text-muted-foreground">
            Bills become visible to tenants immediately and are added to their dues. Readings for
            this period are locked and carried forward to next month.
          </p>
          <ModalFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)} disabled={finalize.isPending}>
              Go back
            </Button>
            <Button loading={finalize.isPending} onClick={() => finalize.mutate()}>
              Finalize bills
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* Reopen */}
      <Modal open={reopenOpen} onOpenChange={setReopenOpen}>
        <ModalContent>
          <ModalHeader>
            <ModalTitle>Reopen {run.periodLabel}?</ModalTitle>
            <ModalDescription>
              The generated charges are withdrawn and the readings unlock. Only possible while no
              tenant has paid.
            </ModalDescription>
          </ModalHeader>
          <FormField label="Reason" htmlFor="reopen-reason" required>
            <Textarea
              id="reopen-reason"
              placeholder="e.g. Wrong reading entered for unit 102"
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
            />
          </FormField>
          <Alert variant="warning">
            <TriangleAlert className="size-4" />
            <AlertDescription>This is recorded in the audit trail.</AlertDescription>
          </Alert>
          <ModalFooter>
            <Button variant="outline" onClick={() => setReopenOpen(false)} disabled={reopen.isPending}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              loading={reopen.isPending}
              disabled={reopenReason.trim().length < 4}
              onClick={() => reopen.mutate()}
            >
              Reopen bill
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <AdminBillModal billId={billId} bills={view.bills} onClose={() => setBillId(null)} />
    </>
  )
}

function AdminBillModal({
  billId,
  bills,
  onClose,
}: {
  billId: string | null
  bills: UtilityBillRecord[]
  onClose: () => void
}) {
  const bill = bills.find((b) => b.id === billId)
  return <UtilityBillModal bill={bill} open={!!billId} onClose={onClose} />
}

/**
 * One row per provider connection. Previous readings carry forward; the owner
 * types this month's reading and that connection's bill amount.
 */
function MainMeterTable({
  rows,
  draft,
  setMain,
  rateFor,
  disabled,
  showAmount,
  showRate,
  showAllocation,
}: {
  rows: MainMeterRow[]
  draft: DraftState
  setMain: (meterId: string, patch: Partial<MainDraft>) => void
  rateFor: (meterId: string) => ResolvedMain | null
  disabled: boolean
  showAmount: boolean
  showRate?: boolean
  /** Show what the sub-meters account for and what is left on the connection. */
  showAllocation?: boolean
}) {
  return (
    <TableWrapper>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Connection</TableHead>
            <TableHead>Previous</TableHead>
            <TableHead>Current</TableHead>
            <TableHead className="text-right">Units</TableHead>
            {showAllocation && (
              <>
                <TableHead className="text-right">Sub-meters</TableHead>
                <TableHead className="text-right">Remaining</TableHead>
              </>
            )}
            {showAmount && <TableHead>Bill amount (₹)</TableHead>}
            {showRate && <TableHead className="text-right">Rate</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const resolved = rateFor(row.meterId)
            const entry = draft.mains[row.meterId]
            return (
              <TableRow key={row.meterId}>
                <TableCell className="font-medium">{row.label}</TableCell>
                <TableCell className="tabular-nums">{row.previousReading ?? '—'}</TableCell>
                <TableCell>
                  <Input
                    type="number"
                    className="h-9 w-28"
                    disabled={disabled}
                    value={entry?.currentReading ?? ''}
                    onChange={(e) =>
                      setMain(row.meterId, { currentReading: e.target.value, units: '' })
                    }
                  />
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {resolved?.units ?? '—'}
                </TableCell>
                {showAllocation && (
                  <>
                    <TableCell className="text-right tabular-nums">
                      {resolved?.allocatedUnits ?? '—'}
                    </TableCell>
                    <TableCell
                      className={cn(
                        'text-right font-medium tabular-nums',
                        (resolved?.remainingUnits ?? 0) < 0 && 'text-destructive'
                      )}
                    >
                      {resolved?.remainingUnits ?? '—'}
                    </TableCell>
                  </>
                )}
                {showAmount && (
                  <TableCell>
                    <Input
                      type="number"
                      className="h-9 w-32"
                      disabled={disabled}
                      value={entry?.amount ?? ''}
                      onChange={(e) => setMain(row.meterId, { amount: e.target.value })}
                    />
                  </TableCell>
                )}
                {showRate && (
                  <TableCell className="text-right tabular-nums">
                    {resolved?.rate ? `${formatRate(resolved.rate)}/unit` : '—'}
                  </TableCell>
                )}
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </TableWrapper>
  )
}

/**
 * What the sub-meters account for against the connection totals, updated as
 * readings are entered. The remainder is the property's own use — common areas,
 * pumps, lighting — plus line loss.
 */
function AllocationBar({
  label,
  allocation,
  busy,
}: {
  label: string
  allocation: AllocationSummary
  busy: boolean
}) {
  const { totalUnits, allocatedUnits, remainingUnits, unattributedUnits } = allocation
  const pct =
    totalUnits && totalUnits > 0 ? Math.min(100, Math.round((allocatedUnits / totalUnits) * 100)) : 0
  const over = remainingUnits !== null && remainingUnits < 0

  return (
    <div className="rounded-lg border border-border p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
        <span className="font-medium">
          {label}: sub-meters account for{' '}
          <span className="tabular-nums">{allocatedUnits}</span>
          {totalUnits !== null && (
            <>
              {' '}
              of <span className="tabular-nums">{totalUnits}</span> units
            </>
          )}
        </span>
        <span className={cn('tabular-nums', over ? 'text-destructive' : 'text-muted-foreground')}>
          {remainingUnits === null
            ? 'Enter the connection units to see what is left'
            : over
              ? `${Math.abs(remainingUnits)} units over the main meter — check the readings`
              : `${remainingUnits} units remaining (common areas & loss)`}
          {busy && ' …'}
        </span>
      </div>
      {totalUnits !== null && totalUnits > 0 && (
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            className={cn('h-full rounded-full', over ? 'bg-destructive' : 'bg-primary')}
            style={{ width: `${over ? 100 : pct}%` }}
          />
        </div>
      )}
      {unattributedUnits > 0 && (
        <p className="mt-1.5 text-xs text-muted-foreground">
          <span className="tabular-nums">{unattributedUnits}</span> of those units come from
          sub-meters not tied to a connection, so they count against the property total but not
          against any single connection.
        </p>
      )}
    </div>
  )
}

/** One charge in the preview: the amount, and how it was arrived at. */
function ComponentCell({ line }: { line: BillLine }) {
  if (line.method === 'none') {
    return (
      <TableCell className="text-right text-sm text-muted-foreground">Not applicable</TableCell>
    )
  }
  return (
    <TableCell className="text-right">
      <span className="block tabular-nums">{formatCurrency(line.amount)}</span>
      <span className="block text-[11px] text-muted-foreground">{line.details}</span>
    </TableCell>
  )
}

/** A figure with its label — money by default, or a plain count with a unit. */
function Total({
  label,
  value,
  emphasise,
  currency = true,
  precise,
  unit,
  suffix,
  hint,
}: {
  label: string
  value: number | null
  emphasise?: boolean
  currency?: boolean
  /** Rates keep their paise; amounts round to whole rupees. */
  precise?: boolean
  unit?: string
  suffix?: string
  hint?: string
}) {
  const text =
    value === null || value === undefined
      ? '—'
      : currency
        ? precise
          ? formatRate(value)
          : formatCurrency(value)
        : `${value}${unit ? ` ${unit}` : ''}`

  return (
    <div
      className={cn(
        'rounded-lg border p-3',
        emphasise ? 'border-primary/40 bg-primary/5' : 'border-border'
      )}
    >
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-lg font-semibold tabular-nums">
        {text}
        {suffix && value !== null && (
          <span className="ml-1 text-xs font-normal text-muted-foreground">{suffix}</span>
        )}
      </p>
      {hint && <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  )
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex justify-between">
      <span className={strong ? 'font-semibold' : 'text-muted-foreground'}>{label}</span>
      <span className={strong ? 'font-semibold tabular-nums' : 'tabular-nums'}>{value}</span>
    </div>
  )
}

function RunHistory({
  propertyId,
  onSelect,
}: {
  propertyId: string
  onSelect: (period: string) => void
}) {
  const runs = useBillingRuns(propertyId)
  const rows = runs.data ?? []
  if (rows.length === 0) return null

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Billing history</CardTitle>
        <CardDescription>Every period billed for this property.</CardDescription>
      </CardHeader>
      <CardContent>
        <TableWrapper>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Period</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden sm:table-cell">Bills</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Open</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">{r.periodLabel}</TableCell>
                  <TableCell>
                    <Badge variant={r.status === 'finalized' ? 'success' : 'secondary'}>
                      {r.status === 'finalized' ? 'Finalized' : 'Draft'}
                    </Badge>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">{r.billCount ?? 0}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatCurrency(r.totals.grand)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="sm" onClick={() => onSelect(r.period)}>
                      View
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableWrapper>
      </CardContent>
    </Card>
  )
}
