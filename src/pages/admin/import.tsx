import { useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ArrowRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  XCircle,
} from 'lucide-react'
import { PageContainer } from '@/components/layout/page-container'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableWrapper,
} from '@/components/ui/table'
import { FeatureGate } from '@/features/entitlements/feature-gate'
import { api } from '@/lib/api-client'
import { parseCSV, rowsToObjects, templateCSV } from '@/lib/csv'
import { toast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'

type Kind = 'properties' | 'units' | 'tenants'

interface Column {
  key: string
  label: string
  required?: boolean
}

interface Verdict {
  row: number
  action: 'create' | 'skip' | 'error'
  message: string
  values: Record<string, string | number>
}

/**
 * The order matters and is stated, because importing units before their
 * properties exist is the one mistake that makes an import look broken.
 */
const KINDS: { key: Kind; label: string; hint: string; columns: Column[] }[] = [
  {
    key: 'properties',
    label: 'Properties',
    hint: 'Start here — units and tenants both attach to a property by name.',
    columns: [
      { key: 'name', label: 'Property name', required: true },
      { key: 'type', label: 'Type (apartment / independent-house / pg / commercial)' },
      { key: 'addressLine', label: 'Address', required: true },
      { key: 'city', label: 'City', required: true },
      { key: 'state', label: 'State' },
      { key: 'pincode', label: 'Pincode' },
    ],
  },
  {
    key: 'units',
    label: 'Units',
    hint: 'The flats or rooms inside each property.',
    columns: [
      { key: 'propertyName', label: 'Property name', required: true },
      { key: 'label', label: 'Unit label', required: true },
      { key: 'floor', label: 'Floor' },
      { key: 'bedrooms', label: 'Bedrooms' },
      { key: 'bathrooms', label: 'Bathrooms' },
      { key: 'rentAmount', label: 'Monthly rent', required: true },
      { key: 'depositAmount', label: 'Deposit' },
    ],
  },
  {
    key: 'tenants',
    label: 'Tenants',
    hint: 'Creates their login too — you hand over the temporary password.',
    columns: [
      { key: 'name', label: 'Tenant name', required: true },
      { key: 'phone', label: 'Phone', required: true },
      { key: 'email', label: 'Email' },
      { key: 'propertyName', label: 'Property name', required: true },
      { key: 'unitLabel', label: 'Unit label', required: true },
      { key: 'monthlyRent', label: 'Monthly rent' },
      { key: 'securityDeposit', label: 'Deposit' },
      { key: 'password', label: 'Temporary password', required: true },
    ],
  },
]

/**
 * Moving an existing portfolio in from a spreadsheet.
 *
 * Nothing is written until every row has been judged and the owner has seen
 * the verdicts. An importer that writes as it reads leaves a half-built
 * workspace behind when row 38 turns out to be wrong.
 */
export function AdminImportPage() {
  return (
    <PageContainer
      title="Import"
      description="Bring an existing portfolio in from a spreadsheet — properties, units and tenants."
    >
      <FeatureGate
        feature="BULK_IMPORT"
        title="Bulk import is not in your plan"
        description="Move a whole portfolio in from a spreadsheet in one pass instead of typing it in. Ask us to switch it on."
      >
        <ImportBody />
      </FeatureGate>
    </PageContainer>
  )
}

function ImportBody() {
  const [kind, setKind] = useState<Kind>('properties')
  const [text, setText] = useState('')
  const [verdicts, setVerdicts] = useState<Verdict[] | null>(null)
  const [done, setDone] = useState<{ created: number; skipped: number; failed: number } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const qc = useQueryClient()

  const active = KINDS.find((k) => k.key === kind)!

  /** Parse in the browser so the preview is instant and no file is uploaded. */
  const parsed = (() => {
    if (!text.trim()) return null
    const table = parseCSV(text)
    return rowsToObjects(table, active.columns)
  })()

  const preview = useMutation({
    mutationFn: async () =>
      api.post<{ verdicts: Verdict[] }>('/admin/import/preview', {
        kind,
        rows: parsed?.rows ?? [],
      }),
    onSuccess: (r) => setVerdicts(r.verdicts),
    onError: (e: Error) => toast.error(e.message, 'Could not read that'),
  })

  const commit = useMutation({
    mutationFn: async () =>
      api.post<{ created: number; skipped: number; failed: number }>('/admin/import/commit', {
        kind,
        rows: parsed?.rows ?? [],
      }),
    onSuccess: (r) => {
      setDone(r)
      setVerdicts(null)
      setText('')
      qc.invalidateQueries()
      toast.success(`${r.created} ${kind} imported.`)
    },
    onError: (e: Error) => toast.error(e.message, 'Import failed'),
  })

  const readFile = (file: File) => {
    const reader = new FileReader()
    reader.onload = () => {
      setText(String(reader.result ?? ''))
      setVerdicts(null)
      setDone(null)
    }
    reader.readAsText(file)
  }

  const downloadTemplate = () => {
    const blob = new Blob([templateCSV(active.columns)], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `tenantflow-${kind}-template.csv`
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const counts = verdicts
    ? {
        create: verdicts.filter((v) => v.action === 'create').length,
        skip: verdicts.filter((v) => v.action === 'skip').length,
        error: verdicts.filter((v) => v.action === 'error').length,
      }
    : null

  return (
    <div className="space-y-5">
      {/* Step 1 — what is being imported. */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {KINDS.map((k, i) => (
          <button
            key={k.key}
            type="button"
            onClick={() => {
              setKind(k.key)
              setVerdicts(null)
              setDone(null)
            }}
            className={cn(
              'rounded-lg border p-4 text-left transition-colors',
              kind === k.key ? 'border-primary/50 bg-primary/5' : 'border-border hover:bg-accent/50'
            )}
          >
            <span className="flex items-center gap-2 text-sm font-semibold">
              <span
                className={cn(
                  'flex size-5 items-center justify-center rounded-full text-[11px] font-bold',
                  kind === k.key ? 'bg-primary text-primary-foreground' : 'bg-muted'
                )}
              >
                {i + 1}
              </span>
              {k.label}
            </span>
            <span className="mt-1 block text-xs text-muted-foreground">{k.hint}</span>
          </button>
        ))}
      </div>

      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold">Your {active.label.toLowerCase()} sheet</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Drop in a CSV, or paste the columns straight from Excel or Google Sheets.
              </p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={downloadTemplate}>
                <Download /> Template
              </Button>
              <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
                <Upload /> Choose file
              </Button>
              <input
                ref={fileRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) readFile(file)
                  e.target.value = ''
                }}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {active.columns.map((c) => {
              const found = parsed?.matched.includes(c.key)
              return (
                <Badge
                  key={c.key}
                  variant={found ? 'success' : c.required ? 'outline' : 'secondary'}
                  className="text-[10px]"
                >
                  {c.key}
                  {c.required && !found && ' *'}
                </Badge>
              )
            })}
          </div>

          <Textarea
            rows={8}
            className="font-mono text-xs"
            placeholder={`${active.columns.map((c) => c.key).join(',')}\n…paste your rows here`}
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              setVerdicts(null)
              setDone(null)
            }}
          />

          {parsed && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-muted/30 p-3 text-sm">
              <span>
                {parsed.rows.length} row{parsed.rows.length === 1 ? '' : 's'} read ·{' '}
                {parsed.matched.length} of {active.columns.length} columns matched
                {parsed.missing.length > 0 && (
                  <span className="text-muted-foreground">
                    {' '}
                    — missing: {parsed.missing.join(', ')}
                  </span>
                )}
              </span>
              <Button
                size="sm"
                loading={preview.isPending}
                disabled={parsed.rows.length === 0}
                onClick={() => preview.mutate()}
              >
                Check the rows <ArrowRight />
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {done && (
        <Card className="border-success/40 bg-success/5">
          <CardContent className="flex flex-wrap items-center gap-3 p-5">
            <CheckCircle2 className="size-5 shrink-0 text-success" />
            <p className="text-sm">
              <span className="font-semibold">{done.created} imported.</span>{' '}
              {done.skipped > 0 && `${done.skipped} already existed and were left alone. `}
              {done.failed > 0 && `${done.failed} could not be read.`}
            </p>
          </CardContent>
        </Card>
      )}

      {verdicts && counts && (
        <Card>
          <CardContent className="space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-4 text-sm">
                <Tally label="will be created" value={counts.create} tone="success" />
                <Tally label="already exist" value={counts.skip} tone="muted" />
                <Tally label="cannot be read" value={counts.error} tone="destructive" />
              </div>
              <Button
                loading={commit.isPending}
                disabled={counts.create === 0}
                onClick={() => commit.mutate()}
              >
                Import {counts.create} {active.label.toLowerCase()}
              </Button>
            </div>

            {counts.error > 0 && (
              <p className="rounded-md border border-warning/40 bg-warning/10 p-3 text-xs">
                Rows that cannot be read are skipped — the rest still import. Fix them in your
                sheet and run it again; anything already imported will be left alone.
              </p>
            )}

            <TableWrapper className="max-h-[420px] overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12">Row</TableHead>
                    <TableHead className="w-28">Verdict</TableHead>
                    {active.columns.slice(0, 4).map((c) => (
                      <TableHead key={c.key}>{c.key}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {verdicts.map((v) => (
                    <TableRow
                      key={v.row}
                      className={cn(
                        v.action === 'error' && 'bg-destructive/5',
                        v.action === 'skip' && 'opacity-60'
                      )}
                    >
                      <TableCell className="tabular-nums text-muted-foreground">{v.row}</TableCell>
                      <TableCell>
                        {v.action === 'create' ? (
                          <Badge variant="success" className="text-[10px]">
                            <CheckCircle2 /> New
                          </Badge>
                        ) : v.action === 'skip' ? (
                          <Badge variant="secondary" className="text-[10px]">
                            Exists
                          </Badge>
                        ) : (
                          <Badge variant="destructive" className="text-[10px]">
                            <XCircle /> Problem
                          </Badge>
                        )}
                      </TableCell>
                      {active.columns.slice(0, 4).map((c) => (
                        <TableCell key={c.key} className="max-w-[200px] truncate text-sm">
                          {String(v.values[c.key] ?? '')}
                        </TableCell>
                      ))}
                      {v.message && (
                        <TableCell className="text-xs text-muted-foreground">
                          {v.message}
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableWrapper>
          </CardContent>
        </Card>
      )}

      {!text && !done && (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center gap-2 px-6 py-10 text-center">
            <FileSpreadsheet className="size-8 text-muted-foreground" />
            <p className="text-sm font-medium">Import in three passes</p>
            <p className="max-w-md text-sm text-muted-foreground">
              Properties first, then the units inside them, then the tenants in those units. Each
              pass tells you what it found before anything is written.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function Tally({
  label,
  value,
  tone,
}: {
  label: string
  value: number
  tone: 'success' | 'muted' | 'destructive'
}) {
  return (
    <span className="flex items-baseline gap-1.5">
      <span
        className={cn(
          'text-lg font-bold tabular-nums',
          tone === 'success' && 'text-success',
          tone === 'destructive' && value > 0 && 'text-destructive',
          tone === 'muted' && 'text-muted-foreground'
        )}
      >
        {value}
      </span>
      <span className="text-xs text-muted-foreground">{label}</span>
    </span>
  )
}
