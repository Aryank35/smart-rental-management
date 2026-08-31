import { useEffect } from 'react'
import { useEntitlements } from './use-entitlements'
import { getInitials } from '@/lib/utils'

/**
 * Wearing the customer's brand instead of ours.
 *
 * The super-admin console has always been able to *store* a display name, a
 * logo and a colour against a workspace — but nothing ever read them, so
 * "white-label branding" was sold and never delivered. This is the half that
 * delivers it: the tokens are pushed onto the document root, so every button,
 * link and active nav item in the owner's and their tenants' portals follows
 * without a single component having to know about branding at all.
 *
 * It applies only when the plan grants WHITE_LABEL — the server withholds the
 * branding object entirely otherwise, so there is nothing here to misuse.
 */
export function BrandingProvider({ children }: { children: React.ReactNode }) {
  const { entitlements } = useEntitlements()
  const branding = entitlements?.branding ?? null

  useEffect(() => {
    const root = document.documentElement
    // Track what was set so it can be removed cleanly on sign-out or when the
    // module is switched off — leaving a stale colour behind would be worse
    // than never having applied one.
    const applied: string[] = []

    const set = (token: string, value: string) => {
      if (!value) return
      root.style.setProperty(token, value)
      applied.push(token)
    }

    if (branding) {
      set('--primary', branding.primaryColor)
      set('--ring', branding.primaryColor)
      set('--sidebar-accent-foreground', branding.primaryColor)
      set('--accent-foreground', branding.accentColor)
    }

    return () => {
      for (const token of applied) root.style.removeProperty(token)
    }
  }, [branding])

  return <>{children}</>
}

/**
 * The mark shown in the sidebar and on the auth screens.
 *
 * Falls back to TenantFlow's own logo whenever a workspace has not been
 * branded, so an unbranded portal still looks deliberate rather than blank.
 */
export function useBranding() {
  const { entitlements } = useEntitlements()
  const branding = entitlements?.branding ?? null

  return {
    branded: !!branding,
    name: branding?.displayName ?? '',
    logoUrl: branding?.logoUrl ?? '',
    supportNote: branding?.supportNote ?? '',
    initials: branding?.displayName ? getInitials(branding.displayName) : '',
  }
}
