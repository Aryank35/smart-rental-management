import { useMemo, useState } from 'react'
import { Download, FileSignature, Plus, Send, Trash2, XCircle } from 'lucide-react'
import { PageContainer } from '@/components/layout/page-container'
import { Badge, type BadgeProps } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer'
import { EmptyState } from '@/components/ui/empty-state'
import { ExportMenu } from '@/components/ui/export-menu'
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
import {
  useAgreements,
  useDeleteAgreement,
  useSendAgreement,
  useTerminateAgreement,
} from '@/features/agreements/queries'
import { AgreementDocument, downloadAgreementPDF } from '@/features/agreements/document'
import type { Agreement, AgreementStatus } from '@/features/agreements/types'
import { exportFilename, isoDate, type ExportColumn } from '@/lib/export'
import { formatCurrency, formatDate, relativeTime } from '@/lib/utils'
import { ErrorState } from './components/admin-ui'
import { AgreementFormModal } from './components/agreement-form-modal'

const STATUS_TONE: Record<AgreementStatus, BadgeProps['variant']> = {
  draft: 'outline',
  sent: 'info',
  signed: 'success',
  active: 'success',
  expired: 'secondary',
  terminated: 'destructive',
  declined: 'warning',
}

const STATUS_LABEL: Record<AgreementStatus, string> = {
  draft: 'Draft',
  sent: 'Awaiting tenant',
  signed: 'Signed',
  active: 'Active',
  expired: 'Expired',
  terminated: 'Ended',
  declined: 'Declined',
}

/**
 * Rental agreements, drafted here and signed by the tenant in their own portal.
 *
 * The flow is deliberately three steps and no more: draft it, sign and send it,
 * and the tenant accepts. Anything longer than that and a landlord goes back to
 * printing a PDF and chasing a signature in person.
 */
export function AdminAgreementsPage() {
  return (
    <PageContainer
      title="Agreements"
      description="Draft a rental agreement, sign it, and have your tenant accept it online."
    >
      <FeatureGate
        feature="AGREEMENTS"
        title="Online agreements are not in your plan"
        description="Draft, sign and have tenants accept rental agreements without printing anything. Ask us to switch it on."
      >
        <AgreementsBody />
      </FeatureGate>
    </PageContainer>
  )
}

function AgreementsBody() {
  const { data: agreements, isLoading, isError, refetch } = useAgreements()
  const [creating, setCreating] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [terminating, setTerminating] = useState<Agreement | null>(null)
  const [deleting, setDeleting] = useState<Agreement | null>(null)

  const terminate = useTerminateAgreement(() => setTerminating(null))
  const remove = useDeleteAgreement(() => {
    setDeleting(null)
    setOpenId(null)
  })

  const open = (agreements ?? []).find((a) => a.id === openId) ?? null

  const counts = useMemo(() => {
    const all = agreements ?? []
    return {
      awaiting: all.filter((a) => a.status === 'sent').length,
      active: all.filter((a) => a.status === 'active' || a.status === 'signed').length,
      expiring: all.filter((a) => {
        if (a.status !== 'active') return false
        if (!a.terms.endDate) return false
        const days = (new Date(a.terms.endDate).getTime() - Date.now()) / 86_400_000
        return days > 0 && days <= 60
      }).length,
    }
  }, [agreements])

  if (isError) return <ErrorState onRetry={refetch} />

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-6">
          <Figure label="Awaiting the tenant" value={counts.awaiting} />
          <Figure label="Active" value={counts.active} />
          <Figure label="Ending within 60 days" value={counts.expiring} tone={counts.expiring > 0} />
        </div>
        <div className="flex gap-2">
          <ExportMenu
            rows={agreements ?? []}
            columns={AGREEMENT_COLUMNS}
            meta={{ filename: exportFilename('agreements'), title: 'Rental agreements' }}
          />
          <Button size="sm" onClick={() => setCreating(true)}>
            <Plus /> New agreement
          </Button>
        </div>
      </div>

      {isLoading ? (
        <Skeleton className="h-80 rounded-lg" />
      ) : (agreements ?? []).length === 0 ? (
        <EmptyState
          icon={FileSignature}
          title="No agreements yet"
          description="Draft one from an existing tenancy — the rent, deposit and dates are filled in for you."
          action={
            <Button onClick={() => setCreating(true)}>
              <Plus /> New agreement
            </Button>
          }
        />
      ) : (
        <TableWrapper>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Agreement</TableHead>
                <TableHead>Tenant</TableHead>
                <TableHead>Term</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Rent</TableHead>
                <TableHead className="w-20" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {(agreements ?? []).map((a) => (
                <TableRow key={a.id} className="cursor-pointer" onClick={() => setOpenId(a.id)}>
                  <TableCell>
                    <span className="font-mono text-xs">{a.reference}</span>
                    <span className="block text-xs text-muted-foreground">
                      {a.propertyName}
                      {a.unitLabel ? ` · ${a.unitLabel}` : ''}
                    </span>
                  </TableCell>
                  <TableCell className="font-medium">{a.tenantName}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {a.terms.startDate ? formatDate(a.terms.startDate) : '—'}
                    {' → '}
                    {a.terms.endDate ? formatDate(a.terms.endDate) : '—'}
                  </TableCell>
                  <TableCell>
                    <Badge variant={STATUS_TONE[a.status]} dot>
                      {STATUS_LABEL[a.status]}
                    </Badge>
                    {a.status === 'declined' && a.declineReason && (
                      <span className="mt-0.5 block max-w-[220px] truncate text-xs text-muted-foreground">
                        {a.declineReason}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {formatCurrency(a.terms.monthlyRent)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={(e) => {
                        e.stopPropagation()
                        setOpenId(a.id)
                      }}
                    >
                      Open
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableWrapper>
      )}

      {creating && <AgreementFormModal key="new" open onOpenChange={setCreating} agreement={null} />}

      <AgreementDrawer
        agreement={open}
        onOpenChange={(v) => !v && setOpenId(null)}
        onTerminate={() => open && setTerminating(open)}
        onDelete={() => open && setDeleting(open)}
      />

      <ReasonDialog
        open={!!terminating}
        onOpenChange={(v) => !v && setTerminating(null)}
        onConfirm={(reason) => terminating && terminate.mutate({ id: terminating.id, reason })}
        loading={terminate.isPending}
        title="End this agreement?"
        itemLabel={terminating ? `${terminating.reference} — ${terminating.tenantName}` : undefined}
        description="It stops being the live agreement for this tenancy."
        consequences={[
          'The tenant keeps their signed copy and can still read it.',
          'Their tenancy, rent and bills are not changed by this.',
        ]}
        actionLabel="End agreement"
        reasonLabel="Why is it ending?"
      />

      <ReasonDialog
        open={!!deleting}
        onOpenChange={(v) => !v && setDeleting(null)}
        onConfirm={(reason) => deleting && remove.mutate({ id: deleting.id, reason })}
        loading={remove.isPending}
        title="Delete this agreement?"
        itemLabel={deleting?.reference}
        description="Only an unsigned agreement can be deleted."
        actionLabel="Delete agreement"
      />
    </div>
  )
}

/* --------------------------------- drawer -------------------------------- */

function AgreementDrawer({
  agreement,
  onOpenChange,
  onTerminate,
  onDelete,
}: {
  agreement: Agreement | null
  onOpenChange: (open: boolean) => void
  onTerminate: () => void
  onDelete: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [signature, setSignature] = useState('')
  const [signError, setSignError] = useState('')
  const send = useSendAgreement()

  const canEdit = agreement && (agreement.status === 'draft' || agreement.status === 'declined')
  const canSend = canEdit
  const canDelete = canEdit

  return (
    <>
      <Drawer open={!!agreement} onOpenChange={onOpenChange}>
        <DrawerContent side="right" className="w-full max-w-3xl overflow-y-auto sm:max-w-3xl">
          {agreement && (
            <>
              <DrawerHeader className="border-b border-border pb-4">
                <div className="flex flex-wrap items-center gap-2">
                  <DrawerTitle className="font-mono">{agreement.reference}</DrawerTitle>
                  <Badge variant={STATUS_TONE[agreement.status]} dot>
                    {STATUS_LABEL[agreement.status]}
                  </Badge>
                </div>
                <DrawerDescription>
                  {agreement.tenantName} · {agreement.propertyName}
                  {agreement.unitLabel ? ` ${agreement.unitLabel}` : ''}
                </DrawerDescription>
              </DrawerHeader>

              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => downloadAgreementPDF(agreement)}>
                  <Download /> Download PDF
                </Button>
                {canEdit && (
                  <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
                    Edit terms
                  </Button>
                )}
                {agreement.status === 'active' && (
                  <Button size="sm" variant="ghost" onClick={onTerminate}>
                    <XCircle /> End agreement
                  </Button>
                )}
                {canDelete && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-muted-foreground hover:text-destructive"
                    onClick={onDelete}
                  >
                    <Trash2 /> Delete
                  </Button>
                )}
              </div>

              {canSend && (
                <section className="space-y-3 rounded-lg border border-primary/40 bg-primary/5 p-4">
                  <div>
                    <h3 className="text-sm font-semibold">Sign and send</h3>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Type your full name to sign as the landlord. The tenant then sees it in their
                      portal and can accept it.
                    </p>
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <FormField className="flex-1" error={signError || undefined}>
                      <Input
                        value={signature}
                        onChange={(e) => setSignature(e.target.value)}
                        placeholder={agreement.landlordName || 'Your full name'}
                      />
                    </FormField>
                    <Button
                      className="shrink-0"
                      loading={send.isPending}
                      onClick={() => {
                        if (signature.trim().length < 3) {
                          setSignError('Type your full name to sign')
                          return
                        }
                        setSignError('')
                        send.mutate({ id: agreement.id, signature: signature.trim() })
                      }}
                    >
                      <Send /> Sign and send
                    </Button>
                  </div>
                </section>
              )}

              {agreement.status === 'declined' && agreement.declineReason && (
                <div className="rounded-lg border border-warning/40 bg-warning/10 p-4 text-sm">
                  <p className="font-medium">The tenant sent this back</p>
                  <p className="mt-1 text-muted-foreground">{agreement.declineReason}</p>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Edit the terms and send it again.
                  </p>
                </div>
              )}

              <div className="rounded-lg border border-border p-5">
                <AgreementDocument agreement={agreement} />
              </div>

              {agreement.audit.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-sm font-semibold">History</h3>
                  <ul className="space-y-2">
                    {[...agreement.audit].reverse().map((entry, i) => (
                      <li key={i} className="rounded-md border border-border p-3 text-sm">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="secondary" className="capitalize">
                            {entry.action}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            {entry.byName}
                            {entry.at && ` · ${relativeTime(entry.at)}`}
                          </span>
                        </div>
                        {entry.details && <p className="mt-1.5 text-xs">{entry.details}</p>}
                        {entry.reason && (
                          <p className="mt-1 text-xs text-muted-foreground">
                            Reason: {entry.reason}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          )}
        </DrawerContent>
      </Drawer>

      {editing && agreement && (
        <AgreementFormModal
          key={agreement.id}
          open
          onOpenChange={(v) => !v && setEditing(false)}
          agreement={agreement}
        />
      )}
    </>
  )
}

function Figure({ label, value, tone }: { label: string; value: number; tone?: boolean }) {
  return (
    <div>
      <p
        className={
          tone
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

const AGREEMENT_COLUMNS: ExportColumn<Agreement>[] = [
  { header: 'Reference', value: (a) => a.reference },
  { header: 'Tenant', value: (a) => a.tenantName, width: 24 },
  { header: 'Email', value: (a) => a.tenantEmail, width: 26 },
  { header: 'Phone', value: (a) => a.tenantPhone },
  { header: 'Property', value: (a) => a.propertyName, width: 24 },
  { header: 'Unit', value: (a) => a.unitLabel },
  { header: 'Status', value: (a) => a.status },
  { header: 'Rent', value: (a) => a.terms.monthlyRent, numeric: true },
  { header: 'Deposit', value: (a) => a.terms.securityDeposit, numeric: true },
  { header: 'Starts', value: (a) => isoDate(a.terms.startDate) },
  { header: 'Ends', value: (a) => isoDate(a.terms.endDate) },
  { header: 'Notice days', value: (a) => a.terms.noticePeriodDays, numeric: true },
  { header: 'Sent', value: (a) => isoDate(a.sentAt) },
  { header: 'Signed', value: (a) => isoDate(a.signedAt) },
]
