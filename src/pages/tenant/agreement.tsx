import { useState } from 'react'
import { CheckCircle2, Download, FileSignature, PenLine, ShieldCheck, XCircle } from 'lucide-react'
import { PageContainer } from '@/components/layout/page-container'
import { Badge, type BadgeProps } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { EmptyState } from '@/components/ui/empty-state'
import { FormField } from '@/components/ui/form-field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import {
  useDeclineAgreement,
  useMyAgreements,
  useSignAgreement,
} from '@/features/agreements/queries'
import { AgreementDocument, downloadAgreementPDF } from '@/features/agreements/document'
import type { Agreement, AgreementStatus } from '@/features/agreements/types'
import { cn, formatCurrency, formatDate } from '@/lib/utils'

const STATUS_TONE: Record<AgreementStatus, BadgeProps['variant']> = {
  draft: 'outline',
  sent: 'warning',
  signed: 'success',
  active: 'success',
  expired: 'secondary',
  terminated: 'destructive',
  declined: 'warning',
}

const STATUS_LABEL: Record<AgreementStatus, string> = {
  draft: 'Draft',
  sent: 'Waiting for you',
  signed: 'Signed',
  active: 'Active',
  expired: 'Expired',
  terminated: 'Ended',
  declined: 'Sent back',
}

/**
 * The tenant's copy of their agreement.
 *
 * Their part of it is one screen: read it, then either sign or say what needs
 * changing. Nothing is hidden behind a download, because an agreement that has
 * to be opened in another app to be read is an agreement that gets signed
 * unread.
 */
export function TenantAgreementPage() {
  const { data: agreements, isLoading } = useMyAgreements()
  const [openId, setOpenId] = useState<string | null>(null)

  const list = agreements ?? []
  const awaiting = list.find((a) => a.status === 'sent')
  const selected = list.find((a) => a.id === openId) ?? awaiting ?? list[0] ?? null

  return (
    <PageContainer
      title="Rental agreement"
      description="Your agreement with your landlord — read it, sign it, and keep a copy."
    >
      {isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-24 rounded-lg" />
          <Skeleton className="h-96 rounded-lg" />
        </div>
      ) : list.length === 0 ? (
        <EmptyState
          icon={FileSignature}
          title="No agreement yet"
          description="When your landlord sends one, it will appear here for you to read and sign."
        />
      ) : (
        <div className="space-y-5">
          {list.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {list.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setOpenId(a.id)}
                  className={cn(
                    'rounded-lg border px-3 py-2 text-left text-sm transition-colors',
                    selected?.id === a.id
                      ? 'border-primary/50 bg-primary/5'
                      : 'border-border hover:bg-accent/50'
                  )}
                >
                  <span className="block font-medium">
                    {a.terms.startDate ? formatDate(a.terms.startDate) : '—'} →{' '}
                    {a.terms.endDate ? formatDate(a.terms.endDate) : '—'}
                  </span>
                  <Badge variant={STATUS_TONE[a.status]} className="mt-1 text-[10px]">
                    {STATUS_LABEL[a.status]}
                  </Badge>
                </button>
              ))}
            </div>
          )}

          {selected && <AgreementPanel agreement={selected} />}
        </div>
      )}
    </PageContainer>
  )
}

function AgreementPanel({ agreement }: { agreement: Agreement }) {
  const needsSignature = agreement.status === 'sent'

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-muted-foreground">
                {agreement.reference}
              </span>
              <Badge variant={STATUS_TONE[agreement.status]} dot>
                {STATUS_LABEL[agreement.status]}
              </Badge>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {agreement.propertyName}
              {agreement.unitLabel ? ` · ${agreement.unitLabel}` : ''} ·{' '}
              {formatCurrency(agreement.terms.monthlyRent)} a month
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={() => downloadAgreementPDF(agreement)}>
            <Download /> Download a copy
          </Button>
        </CardContent>
      </Card>

      {agreement.status === 'active' && agreement.tenantSignature.signedAt && (
        <div className="flex items-center gap-3 rounded-lg border border-success/30 bg-success/5 p-4">
          <CheckCircle2 className="size-5 shrink-0 text-success" />
          <p className="text-sm">
            You signed this on{' '}
            <span className="font-medium">
              {formatDate(agreement.tenantSignature.signedAt)}
            </span>
            . It runs until{' '}
            {agreement.terms.endDate ? formatDate(agreement.terms.endDate) : 'further notice'}.
          </p>
        </div>
      )}

      {agreement.status === 'declined' && (
        <div className="rounded-lg border border-warning/40 bg-warning/10 p-4 text-sm">
          <p className="font-medium">You sent this back to your landlord</p>
          <p className="mt-1 text-muted-foreground">{agreement.declineReason}</p>
          <p className="mt-2 text-xs text-muted-foreground">
            They will send a revised version if they agree to the change.
          </p>
        </div>
      )}

      {agreement.status === 'terminated' && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm">
          <p className="font-medium">This agreement has ended</p>
          {agreement.terminationReason && (
            <p className="mt-1 text-muted-foreground">{agreement.terminationReason}</p>
          )}
        </div>
      )}

      <Card>
        <CardContent className="p-5 sm:p-7">
          <AgreementDocument agreement={agreement} />
        </CardContent>
      </Card>

      {needsSignature && <SignPanel agreement={agreement} />}
    </div>
  )
}

/**
 * Signing.
 *
 * The tick and the typed name are separate on purpose: one confirms they read
 * it, the other is the signature itself. Collapsing them into a single button
 * would make "I have read this" a thing nobody ever actually said.
 */
function SignPanel({ agreement }: { agreement: Agreement }) {
  const [read, setRead] = useState(false)
  const [signature, setSignature] = useState('')
  const [declining, setDeclining] = useState(false)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')

  const sign = useSignAgreement()
  const decline = useDeclineAgreement()

  const matches =
    signature.trim().toLowerCase().replace(/\s+/g, ' ') ===
    agreement.tenantName.trim().toLowerCase().replace(/\s+/g, ' ')

  return (
    <Card className="border-primary/40 bg-primary/5">
      <CardContent className="space-y-4 p-5">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
            <PenLine className="size-4" />
          </span>
          <div>
            <h2 className="text-base font-semibold">Your landlord has signed. Your turn.</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Read the agreement above, then sign it by typing your full name.
            </p>
          </div>
        </div>

        {!declining ? (
          <>
            <label className="flex cursor-pointer items-start gap-2.5">
              <Checkbox
                className="mt-0.5"
                checked={read}
                onCheckedChange={(v) => setRead(v === true)}
              />
              <span className="text-sm">
                I have read this agreement and I accept its terms.
              </span>
            </label>

            <FormField
              label="Type your full name to sign"
              required
              error={error || undefined}
              hint={
                signature && !matches
                  ? `It needs to match the name on the agreement: ${agreement.tenantName}`
                  : undefined
              }
            >
              <Input
                value={signature}
                onChange={(e) => setSignature(e.target.value)}
                placeholder={agreement.tenantName}
                className="font-[cursive] text-lg"
                autoComplete="off"
              />
            </FormField>

            <div className="flex flex-wrap gap-2">
              <Button
                disabled={!read || !matches}
                loading={sign.isPending}
                onClick={() => {
                  if (!read) return setError('Please confirm you have read it first')
                  setError('')
                  sign.mutate({ id: agreement.id, signature: signature.trim() })
                }}
              >
                <ShieldCheck /> Sign agreement
              </Button>
              <Button variant="ghost" onClick={() => setDeclining(true)}>
                <XCircle /> Something needs changing
              </Button>
            </div>

            <p className="text-xs text-muted-foreground">
              Signing records your name, the date and time, and the network address you signed
              from. You will be able to download a copy at any time.
            </p>
          </>
        ) : (
          <>
            <div className="space-y-1.5">
              <Label htmlFor="decline-reason" required>
                What needs changing?
              </Label>
              <Textarea
                id="decline-reason"
                autoFocus
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="The notice period should be 60 days, as we discussed."
              />
              <p className="text-xs text-muted-foreground">
                This goes straight to your landlord. They can revise it and send it back.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                disabled={reason.trim().length < 4}
                loading={decline.isPending}
                onClick={() => decline.mutate({ id: agreement.id, reason: reason.trim() })}
              >
                Send it back
              </Button>
              <Button variant="ghost" onClick={() => setDeclining(false)}>
                Cancel
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
