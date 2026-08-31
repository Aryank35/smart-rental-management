import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { KeyRound, PauseCircle, PlayCircle, RefreshCw, Trash2, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { FormField } from '@/components/ui/form-field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ReasonDialog } from '@/components/ui/reason-dialog'
import { toast } from '@/hooks/use-toast'
import {
  useDeleteOrg,
  useOrgDeletionImpact,
  useResetOwnerPassword,
  useRestoreOrg,
  useSuspendOrg,
  useUpdateOrg,
} from '@/features/platform/queries'
import type { OrgDetail } from '@/features/platform/types'
import { formatDate } from '@/lib/utils'
import { CredentialCard } from '../platform-ui'
import { SaveBar, useDirtyForm } from './form-state'

function suggestPassword() {
  const words = ['Anchor', 'Harbour', 'Meadow', 'Falcon', 'Cobalt', 'Juniper', 'Summit', 'Orchid']
  return `${words[Math.floor(Math.random() * words.length)]}@${Math.floor(1000 + Math.random() * 9000)}`
}

/**
 * The account itself: who to call, how it is labelled, and the two irreversible
 * levers — resetting the owner's password and freezing the workspace.
 *
 * Those two sit in their own card at the bottom rather than mixed into the
 * form, because a control that logs a landlord out of their own business should
 * not live one tab-stop away from a text field.
 */
export function AccountTab({ data }: { data: OrgDetail }) {
  const form = useDirtyForm({
    name: data.org.name,
    contactName: data.org.ownerContact.name,
    contactEmail: data.org.ownerContact.email,
    contactPhone: data.org.ownerContact.phone,
    city: data.org.ownerContact.city,
    tags: data.org.tags,
    internalNotes: data.org.internalNotes,
  })
  const f = form.value
  const [tagDraft, setTagDraft] = useState('')
  const update = useUpdateOrg(() => form.commit())

  const addTag = () => {
    const tag = tagDraft.trim()
    if (!tag || f.tags.includes(tag) || f.tags.length >= 10) return
    form.patch({ tags: [...f.tags, tag] })
    setTagDraft('')
  }

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <div>
          <h3 className="text-sm font-semibold">Workspace</h3>
          <p className="text-xs text-muted-foreground">
            Onboarded {formatDate(data.org.onboardedAt)}.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Workspace name" hint="Their tenants see this name">
            <Input value={f.name} onChange={(e) => form.patch({ name: e.target.value })} />
          </FormField>
          <FormField label="City">
            <Input value={f.city} onChange={(e) => form.patch({ city: e.target.value })} />
          </FormField>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="org-tags">Tags</Label>
          <div className="flex gap-2">
            <Input
              id="org-tags"
              value={tagDraft}
              onChange={(e) => setTagDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ',') {
                  e.preventDefault()
                  addTag()
                }
              }}
              placeholder="pilot, referral, enterprise…"
            />
            <Button type="button" variant="outline" onClick={addTag} disabled={!tagDraft.trim()}>
              Add
            </Button>
          </div>
          {f.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {f.tags.map((tag) => (
                <Badge key={tag} variant="secondary" className="gap-1 pr-1">
                  {tag}
                  <button
                    type="button"
                    onClick={() => form.patch({ tags: f.tags.filter((t) => t !== tag) })}
                    className="rounded-full p-0.5 hover:bg-foreground/10"
                  >
                    <X className="size-3" />
                    <span className="sr-only">Remove {tag}</span>
                  </button>
                </Badge>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="space-y-3">
        <div>
          <h3 className="text-sm font-semibold">Who to contact</h3>
          <p className="text-xs text-muted-foreground">
            For account conversations. Separate from the login on file, which they can change
            themselves.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <FormField label="Name">
            <Input
              value={f.contactName}
              onChange={(e) => form.patch({ contactName: e.target.value })}
            />
          </FormField>
          <FormField label="Email">
            <Input
              value={f.contactEmail}
              onChange={(e) => form.patch({ contactEmail: e.target.value })}
            />
          </FormField>
          <FormField label="Phone">
            <Input
              value={f.contactPhone}
              onChange={(e) => form.patch({ contactPhone: e.target.value })}
            />
          </FormField>
        </div>
      </section>

      <section className="space-y-1.5">
        <Label htmlFor="org-notes">Internal notes</Label>
        <Textarea
          id="org-notes"
          rows={3}
          value={f.internalNotes}
          onChange={(e) => form.patch({ internalNotes: e.target.value })}
          placeholder="How you found them, what was agreed, anything worth remembering."
        />
        <p className="text-xs text-muted-foreground">Never shown to the owner.</p>
      </section>

      <OwnerLoginCard data={data} />
      <AccessControlCard data={data} />
      <DeleteWorkspaceCard data={data} />

      <SaveBar
        dirty={form.dirty}
        saving={update.isPending}
        onSave={() =>
          update.mutate({
            id: data.org.id,
            input: {
              name: f.name,
              tags: f.tags,
              internalNotes: f.internalNotes,
              ownerContact: {
                name: f.contactName,
                email: f.contactEmail,
                phone: f.contactPhone,
                city: f.city,
              },
            },
          })
        }
        onReset={form.reset}
        label="Save account"
      />
    </div>
  )
}


/**
 * Deleting the workspace itself.
 *
 * Suspending is nearly always the right answer, so this sits below it, opens
 * a summary of exactly what would be destroyed, and needs the workspace name
 * typed out. The alternative — a lone Delete button — makes losing a
 * customer's entire history one mis-click away.
 */
function DeleteWorkspaceCard({ data }: { data: OrgDetail }) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const { data: impact, isLoading } = useOrgDeletionImpact(open ? data.org.id : null)

  const remove = useDeleteOrg((result) => {
    setOpen(false)
    toast.success(result.summary, `Deleted ${result.name}`)
    navigate('/platform/customers')
  })

  const consequences = impact?.tally.length
    ? impact.tally.map((t) => `${t.count} ${t.label.toLowerCase()}`)
    : isLoading
      ? ['Checking what this workspace holds…']
      : ['This workspace holds no records yet.']

  return (
    <>
      <Card className="border-destructive/40">
        <CardContent className="space-y-3 p-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-destructive">
            <Trash2 className="size-4" /> Delete this workspace
          </h3>
          <p className="text-sm text-muted-foreground">
            Permanently removes {data.org.name} and everything inside it — properties, tenants,
            bills, documents and logins. There is no undo and no backup taken.{' '}
            <span className="font-medium text-foreground">
              Suspending is reversible; this is not.
            </span>
          </p>
          <Button variant="destructive" onClick={() => setOpen(true)}>
            <Trash2 /> Delete workspace…
          </Button>
        </CardContent>
      </Card>

      <ReasonDialog
        open={open}
        onOpenChange={setOpen}
        onConfirm={(reason) =>
          remove.mutate({ id: data.org.id, reason, confirmName: data.org.name })
        }
        loading={remove.isPending}
        title="Delete this workspace permanently?"
        itemLabel={data.org.name}
        description="Everything below will be destroyed."
        consequences={consequences}
        confirmText={data.org.name}
        actionLabel="Delete everything"
        minReason={8}
        reasonLabel="Why is this being deleted?"
        reasonPlaceholder="Duplicate account created in error / customer requested erasure"
      />
    </>
  )
}

function OwnerLoginCard({ data }: { data: OrgDetail }) {
  const [password, setPassword] = useState('')
  const [issued, setIssued] = useState<{ identifier: string; password: string } | null>(null)
  const reset = useResetOwnerPassword((r) => {
    setIssued(r.credentials)
    setPassword('')
  })

  return (
    <Card>
      <CardContent className="space-y-3 p-5">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <KeyRound className="size-4" /> Owner login
        </h3>

        {data.owner ? (
          <>
            <p className="text-sm text-muted-foreground">
              {data.owner.name} · {data.owner.email || data.owner.phone}
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="flex flex-1 gap-2">
                <Input
                  placeholder="New password"
                  className="font-mono"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  title="Suggest a password"
                  onClick={() => setPassword(suggestPassword())}
                >
                  <RefreshCw className="size-4" />
                </Button>
              </div>
              <Button
                variant="outline"
                className="shrink-0"
                disabled={!password}
                loading={reset.isPending}
                onClick={() => reset.mutate({ id: data.org.id, password })}
              >
                Reset password
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Shown once after resetting, for you to pass on. It is stored only as a hash.
            </p>
            {issued && (
              <CredentialCard
                identifier={issued.identifier}
                password={issued.password}
                title="New credentials"
                note="Pass these to the owner. They can change the password from their own settings."
              />
            )}
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            This workspace has no owner login yet.
          </p>
        )}
      </CardContent>
    </Card>
  )
}

function AccessControlCard({ data }: { data: OrgDetail }) {
  const [reason, setReason] = useState('')
  const [confirming, setConfirming] = useState(false)
  const suspend = useSuspendOrg()
  const restore = useRestoreOrg()
  const suspended = data.org.status !== 'active'

  return (
    <Card className={suspended ? 'border-warning/40' : 'border-destructive/30'}>
      <CardContent className="space-y-3 p-5">
        <h3 className="text-sm font-semibold">
          {suspended ? 'Workspace suspended' : 'Freeze this workspace'}
        </h3>

        {suspended ? (
          <>
            <p className="text-sm text-muted-foreground">
              The owner and every one of their tenants are locked out of changes. Nothing has been
              deleted — restoring returns them to exactly where they left off.
            </p>
            <Button loading={restore.isPending} onClick={() => restore.mutate(data.org.id)}>
              <PlayCircle /> Restore access
            </Button>
          </>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              Suspending freezes this workspace for the owner{' '}
              <span className="font-medium text-foreground">and all {data.usage.tenants ?? 0} of
              their tenants</span>. They keep read access to their own records; nothing can be
              changed. It is fully reversible.
            </p>

            {confirming ? (
              <div className="space-y-2">
                <Input
                  autoFocus
                  placeholder="Reason — recorded in the activity log"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
                <div className="flex gap-2">
                  <Button
                    variant="destructive"
                    loading={suspend.isPending}
                    onClick={() =>
                      suspend.mutate(
                        { id: data.org.id, reason },
                        { onSuccess: () => setConfirming(false) }
                      )
                    }
                  >
                    <PauseCircle /> Yes, suspend {data.org.name}
                  </Button>
                  <Button variant="ghost" onClick={() => setConfirming(false)}>
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <Button variant="outline" onClick={() => setConfirming(true)}>
                <PauseCircle /> Suspend workspace
              </Button>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}
