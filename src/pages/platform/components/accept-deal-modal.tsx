import { useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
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
import { useAcceptDeal } from '@/features/platform/queries'
import type { Deal, OwnerCredentials } from '@/features/platform/types'
import { formatCurrency } from '@/lib/utils'
import { CredentialCard } from './platform-ui'

interface AcceptDealModalProps {
  deal: Deal | null
  onOpenChange: (open: boolean) => void
}

function suggestPassword() {
  const words = ['Anchor', 'Harbour', 'Meadow', 'Falcon', 'Cobalt', 'Juniper', 'Summit', 'Orchid']
  return `${words[Math.floor(Math.random() * words.length)]}@${Math.floor(1000 + Math.random() * 9000)}`
}

/**
 * Turning an agreed deal into a live account.
 *
 * For a prospect this is the provisioning step — workspace, owner login and
 * subscription, all on the deal's terms. For an existing customer it simply
 * rewrites their subscription, so no credentials are involved.
 */
export function AcceptDealModal({ deal, onOpenChange }: AcceptDealModalProps) {
  const isProspect = !!deal && !deal.orgId
  const [form, setForm] = useState(() => ({
    ownerName: deal?.prospect.name ?? '',
    ownerEmail: deal?.prospect.email ?? '',
    ownerPhone: deal?.prospect.phone ?? '',
    orgName: deal?.prospect.business ?? '',
    password: suggestPassword(),
  }))
  const [credentials, setCredentials] = useState<OwnerCredentials | null>(null)
  const accept = useAcceptDeal((result) => {
    if (result.credentials) setCredentials(result.credentials)
    else onOpenChange(false)
  })

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [key]: value }))

  const submit = () => {
    if (!deal) return
    accept.mutate({
      id: deal.id,
      input: isProspect
        ? {
            createOwner: true,
            ownerName: form.ownerName,
            ownerEmail: form.ownerEmail,
            ownerPhone: form.ownerPhone,
            orgName: form.orgName || `${form.ownerName}'s workspace`,
            password: form.password,
          }
        : {},
    })
  }

  return (
    <Modal open={!!deal} onOpenChange={onOpenChange}>
      <ModalContent className="max-h-[92dvh] max-w-lg overflow-y-auto">
        {credentials ? (
          <>
            <ModalHeader>
              <ModalTitle>Deal closed</ModalTitle>
              <ModalDescription>
                {form.orgName || form.ownerName} is live on the agreed terms.
              </ModalDescription>
            </ModalHeader>
            <CredentialCard identifier={credentials.identifier} password={credentials.password} />
            <ModalFooter>
              <Button onClick={() => onOpenChange(false)}>Done</Button>
            </ModalFooter>
          </>
        ) : (
          <>
            <ModalHeader>
              <ModalTitle>Accept {deal?.code}</ModalTitle>
              <ModalDescription>
                {deal?.planName} at{' '}
                <span className="font-medium text-foreground">
                  {formatCurrency(deal?.dealPrice ?? 0)}
                </span>
                /{deal?.billingCycle === 'yearly' ? 'year' : 'month'}
                {deal?.trialDays ? `, after a ${deal.trialDays}-day trial` : ''}.
                {isProspect
                  ? ' This creates their workspace and login.'
                  : ' This rewrites their subscription to these terms.'}
              </ModalDescription>
            </ModalHeader>

            {isProspect && (
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField label="Owner name" required>
                    <Input
                      value={form.ownerName}
                      onChange={(e) => set('ownerName', e.target.value)}
                    />
                  </FormField>
                  <FormField label="Workspace name" required>
                    <Input
                      value={form.orgName}
                      onChange={(e) => set('orgName', e.target.value)}
                      placeholder={`${form.ownerName}'s workspace`}
                    />
                  </FormField>
                  <FormField label="Email" required>
                    <Input
                      type="email"
                      value={form.ownerEmail}
                      onChange={(e) => set('ownerEmail', e.target.value)}
                    />
                  </FormField>
                  <FormField label="Phone" required>
                    <Input
                      value={form.ownerPhone}
                      onChange={(e) => set('ownerPhone', e.target.value)}
                    />
                  </FormField>
                </div>
                <FormField label="Password" required hint="Shown once, for you to hand over">
                  <div className="flex gap-2">
                    <Input
                      className="font-mono"
                      value={form.password}
                      onChange={(e) => set('password', e.target.value)}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => set('password', suggestPassword())}
                    >
                      <RefreshCw className="size-4" />
                    </Button>
                  </div>
                </FormField>
              </div>
            )}

            <ModalFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button onClick={submit} loading={accept.isPending}>
                Accept and provision
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  )
}
