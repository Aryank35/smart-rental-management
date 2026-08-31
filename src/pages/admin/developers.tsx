import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { KeyRound, Plus, Terminal } from 'lucide-react'
import { PageContainer } from '@/components/layout/page-container'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { FormField } from '@/components/ui/form-field'
import { Input } from '@/components/ui/input'
import { ReasonDialog } from '@/components/ui/reason-dialog'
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
import { FeatureGate } from '@/features/entitlements/feature-gate'
import { CopyRow } from '@/pages/platform/components/platform-ui'
import { api } from '@/lib/api-client'
import { toast } from '@/hooks/use-toast'
import { formatDate, relativeTime } from '@/lib/utils'

interface ApiKeyRow {
  id: string
  name: string
  prefix: string
  createdAt: string
  lastUsedAt: string | null
  revokedAt: string | null
  revokeReason: string
  active: boolean
}

const ENDPOINTS = [
  ['GET /api/v1/summary', 'Portfolio totals and this month’s collection'],
  ['GET /api/v1/properties', 'Every property, with unit counts'],
  ['GET /api/v1/units', 'Every unit and its occupancy'],
  ['GET /api/v1/tenants', 'Active tenancies and their rent'],
  ['GET /api/v1/bills', 'Bills — filter with ?status=, ?from=, ?to='],
]

/**
 * Keys for a customer's own systems.
 *
 * The API is read-only on purpose: an accounting sync that can only read
 * cannot corrupt a landlord's ledger at three in the morning while nobody is
 * watching. If write access is ever needed it should be a separate, narrower
 * grant rather than a wider version of this one.
 */
export function AdminDevelopersPage() {
  return (
    <PageContainer
      title="API access"
      description="Keys for your own systems — accounting, a website, a spreadsheet that refreshes itself."
    >
      <FeatureGate
        feature="API_ACCESS"
        title="API access is not in your plan"
        description="Read your properties, units, tenants and bills straight into your own systems. Ask us to switch it on."
      >
        <DevelopersBody />
      </FeatureGate>
    </PageContainer>
  )
}

function DevelopersBody() {
  const qc = useQueryClient()
  const [name, setName] = useState('')
  const [secret, setSecret] = useState<string | null>(null)
  const [revoking, setRevoking] = useState<ApiKeyRow | null>(null)

  const keys = useQuery({
    queryKey: ['api-keys'],
    queryFn: async () => (await api.get<{ keys: ApiKeyRow[] }>('/admin/api-keys')).keys,
  })

  const create = useMutation({
    mutationFn: async () =>
      api.post<{ secret: string }>('/admin/api-keys', { name: name.trim() }),
    onSuccess: (r) => {
      setSecret(r.secret)
      setName('')
      qc.invalidateQueries({ queryKey: ['api-keys'] })
    },
    onError: (e: Error) => toast.error(e.message, 'Could not create the key'),
  })

  const revoke = useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) =>
      api.delete('/admin/api-keys/' + id, { body: { reason } }),
    onSuccess: () => {
      setRevoking(null)
      qc.invalidateQueries({ queryKey: ['api-keys'] })
      toast.success('Key revoked. Anything using it will stop working immediately.')
    },
    onError: (e: Error) => toast.error(e.message, 'Could not revoke the key'),
  })

  return (
    <div className="space-y-5">
      {secret && (
        <Card className="border-success/40">
          <CardContent className="space-y-3 p-5">
            <div>
              <h2 className="text-sm font-semibold text-success">Your new key</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Copy it now — it is stored only as a fingerprint and cannot be shown again. If you
                lose it, revoke it and make another.
              </p>
            </div>
            <CopyRow label="API key" value={secret} mono />
            <Button size="sm" variant="outline" onClick={() => setSecret(null)}>
              I have copied it
            </Button>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="space-y-3 p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <KeyRound className="size-4" /> Create a key
          </h2>
          <div className="flex flex-col gap-2 sm:flex-row">
            <FormField className="flex-1" hint="Name it after what will use it — “Tally sync”, “our website”">
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="What will use this key?"
              />
            </FormField>
            <Button
              className="shrink-0"
              disabled={name.trim().length < 2}
              loading={create.isPending}
              onClick={() => create.mutate()}
            >
              <Plus /> Create key
            </Button>
          </div>
        </CardContent>
      </Card>

      {keys.isLoading ? (
        <Skeleton className="h-40 rounded-lg" />
      ) : (keys.data ?? []).length === 0 ? (
        <EmptyState
          icon={KeyRound}
          title="No keys yet"
          description="Create one to let your own systems read this workspace."
        />
      ) : (
        <TableWrapper>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Key</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Last used</TableHead>
                <TableHead className="w-24" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {(keys.data ?? []).map((k) => (
                <TableRow key={k.id} className={k.active ? '' : 'opacity-55'}>
                  <TableCell>
                    <p className="font-medium">{k.name}</p>
                    <p className="font-mono text-xs text-muted-foreground">{k.prefix}</p>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {formatDate(k.createdAt)}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {k.lastUsedAt ? relativeTime(k.lastUsedAt) : 'Never'}
                  </TableCell>
                  <TableCell className="text-right">
                    {k.active ? (
                      <Button size="sm" variant="ghost" onClick={() => setRevoking(k)}>
                        Revoke
                      </Button>
                    ) : (
                      <Badge variant="secondary">Revoked</Badge>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableWrapper>
      )}

      <Card>
        <CardContent className="space-y-3 p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Terminal className="size-4" /> How to use it
          </h2>
          <pre className="overflow-x-auto rounded-md bg-muted/60 p-3 text-xs">
            <code>{`curl ${window.location.origin}/api/v1/summary \\
  -H "X-API-Key: tf_live_…"`}</code>
          </pre>
          <ul className="divide-y divide-border overflow-hidden rounded-md border border-border">
            {ENDPOINTS.map(([path, what]) => (
              <li key={path} className="flex flex-wrap gap-x-3 gap-y-1 p-3 text-sm">
                <code className="font-mono text-xs text-primary">{path}</code>
                <span className="text-muted-foreground">{what}</span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">
            Read-only. A key can see this workspace and nothing else, and stops working the moment
            it is revoked.
          </p>
        </CardContent>
      </Card>

      <ReasonDialog
        open={!!revoking}
        onOpenChange={(v) => !v && setRevoking(null)}
        onConfirm={(reason) => revoking && revoke.mutate({ id: revoking.id, reason })}
        loading={revoke.isPending}
        title="Revoke this key?"
        itemLabel={revoking?.name}
        description="Anything using it stops working immediately."
        consequences={['There is no way to un-revoke a key — you would create a new one.']}
        actionLabel="Revoke key"
      />
    </div>
  )
}
