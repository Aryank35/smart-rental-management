import { Bell, Building2, ImageOff, LayoutDashboard, Wallet } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { FormField } from '@/components/ui/form-field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useUpdateOrg } from '@/features/platform/queries'
import type { OrgDetail } from '@/features/platform/types'
import { getInitials } from '@/lib/utils'
import { ColorField } from '../color-field'
import { SaveBar, useDirtyForm } from './form-state'

/**
 * How this customer's portal looks to their tenants.
 *
 * The preview is the point. Branding is the one part of the console whose
 * result is purely visual, so typing an HSL triple into a text box and hoping
 * was the wrong shape entirely — pick the colour, watch the portal change.
 */
export function BrandingTab({ data }: { data: OrgDetail }) {
  const form = useDirtyForm({ ...data.org.branding })
  const f = form.value
  const update = useUpdateOrg(() => form.commit())

  const hasWhiteLabel = data.entitlements.features.includes('WHITE_LABEL')
  const displayName = f.displayName || data.org.name

  return (
    <div className="space-y-6">
      {!hasWhiteLabel && (
        <div className="rounded-lg border border-warning/40 bg-warning/10 p-4 text-sm">
          <p className="font-medium">White-label branding is not in this customer’s plan</p>
          <p className="mt-1 text-muted-foreground">
            You can still set it up here — it takes effect the moment you switch{' '}
            <span className="font-medium">White-label branding</span> on from the Access tab.
          </p>
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_1fr]">
        <div className="space-y-5">
          <FormField
            label="Display name"
            hint="Replaces TenantFlow across their tenants’ portal"
          >
            <Input
              value={f.displayName}
              onChange={(e) => form.patch({ displayName: e.target.value })}
              placeholder={data.org.name}
            />
          </FormField>

          <FormField label="Logo URL" hint="Square works best. Leave empty to use their initials.">
            <Input
              value={f.logoUrl}
              onChange={(e) => form.patch({ logoUrl: e.target.value })}
              placeholder="https://…/logo.png"
            />
          </FormField>

          <ColorField
            label="Primary colour"
            hint="Buttons, links and the active navigation item"
            value={f.primaryColor}
            onChange={(v) => form.patch({ primaryColor: v })}
          />

          <ColorField
            label="Accent colour"
            hint="Highlights and secondary emphasis"
            value={f.accentColor}
            onChange={(v) => form.patch({ accentColor: v })}
          />

          <div className="space-y-1.5">
            <Label htmlFor="brand-note">Support note</Label>
            <Textarea
              id="brand-note"
              rows={2}
              value={f.supportNote}
              onChange={(e) => form.patch({ supportNote: e.target.value })}
              placeholder="Shown to their tenants — who to contact, and how."
            />
          </div>
        </div>

        <BrandPreview
          displayName={displayName}
          logoUrl={f.logoUrl}
          primary={f.primaryColor}
          supportNote={f.supportNote}
        />
      </div>

      <SaveBar
        dirty={form.dirty}
        saving={update.isPending}
        onSave={() => update.mutate({ id: data.org.id, input: { branding: f } })}
        onReset={form.reset}
        label="Save branding"
      />
    </div>
  )
}

/** A miniature of the tenant portal, so the choice can be judged in context. */
function BrandPreview({
  displayName,
  logoUrl,
  primary,
  supportNote,
}: {
  displayName: string
  logoUrl: string
  primary: string
  supportNote: string
}) {
  const brand = primary ? `hsl(${primary})` : 'hsl(var(--primary))'

  return (
    <div className="lg:sticky lg:top-4">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        What their tenants see
      </p>

      <Card className="overflow-hidden">
        <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
          {logoUrl ? (
            <img
              src={logoUrl}
              alt=""
              className="size-8 shrink-0 rounded-lg object-cover"
              onError={(e) => {
                e.currentTarget.style.display = 'none'
              }}
            />
          ) : (
            <span
              className="flex size-8 shrink-0 items-center justify-center rounded-lg text-sm font-bold text-white"
              style={{ background: brand }}
            >
              {getInitials(displayName) || <Building2 className="size-4" />}
            </span>
          )}
          <span className="truncate text-base font-bold tracking-tight">{displayName}</span>
        </div>

        <CardContent className="space-y-3 p-4">
          <div className="space-y-1">
            <NavPreview icon={LayoutDashboard} label="Dashboard" active brand={brand} />
            <NavPreview icon={Wallet} label="Rent" brand={brand} />
            <NavPreview icon={Bell} label="Notices" brand={brand} />
          </div>

          <div className="rounded-lg border border-border p-3">
            <p className="text-xs text-muted-foreground">Due this month</p>
            <p className="mt-0.5 text-xl font-bold tracking-tight tabular-nums">₹12,000</p>
            <button
              type="button"
              disabled
              className="mt-2 w-full rounded-md px-3 py-1.5 text-sm font-medium text-white"
              style={{ background: brand }}
            >
              Pay now
            </button>
          </div>

          {supportNote ? (
            <p className="rounded-md bg-muted/60 p-2.5 text-xs text-muted-foreground">
              {supportNote}
            </p>
          ) : (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground/60">
              <ImageOff className="size-3.5" /> No support note set
            </p>
          )}
        </CardContent>
      </Card>

      <p className="mt-2 text-xs text-muted-foreground">
        An impression, not a pixel-exact render — their portal adapts to light and dark.
      </p>
    </div>
  )
}

function NavPreview({
  icon: Icon,
  label,
  active,
  brand,
}: {
  icon: typeof Wallet
  label: string
  active?: boolean
  brand: string
}) {
  return (
    <div
      className="flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm"
      style={
        active
          ? { background: `color-mix(in srgb, ${brand} 12%, transparent)`, color: brand }
          : undefined
      }
    >
      <Icon className="size-4" />
      <span className={active ? 'font-medium' : 'text-muted-foreground'}>{label}</span>
    </div>
  )
}
