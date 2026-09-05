import { cn } from '@/lib/utils'
import { useBranding } from '@/features/entitlements/branding'

interface LogoProps {
  className?: string
  /** Hide the wordmark, showing only the mark (useful for collapsed sidebars). */
  iconOnly?: boolean
  /**
   * Ignore any workspace branding and always show TenantFlow's own mark.
   * Used on the public site and the super-admin console, which are ours.
   */
  ownBrand?: boolean
}

export function Logo({ className, iconOnly, ownBrand }: LogoProps) {
  const branding = useBranding()
  const branded = branding.branded && !ownBrand

  return (
    <div className={cn('flex items-center gap-2', className)}>
      {branded && branding.logoUrl ? (
        <img
          src={branding.logoUrl}
          alt=""
          className="size-8 shrink-0 rounded-lg object-cover"
          // A broken logo URL should fall back to the initials block rather
          // than leave a torn-image icon in the customer's sidebar.
          onError={(e) => {
            e.currentTarget.style.display = 'none'
          }}
        />
      ) : (
        <div className="bg-brand flex size-8 shrink-0 items-center justify-center rounded-lg text-primary-foreground shadow-glow ring-1 ring-inset ring-white/20">
          {branded ? (
            <span className="text-sm font-bold">{branding.initials}</span>
          ) : (
            <svg viewBox="0 0 32 32" className="size-5" aria-hidden="true">
              <path d="M9 22V13l7-5 7 5v9h-5v-6h-4v6H9z" fill="currentColor" />
            </svg>
          )}
        </div>
      )}

      {!iconOnly && (
        <span className="truncate text-lg font-bold tracking-tight text-foreground">
          {branded ? (
            branding.name
          ) : (
            <>
              Tenant<span className="text-brand">Flow</span>
            </>
          )}
        </span>
      )}
    </div>
  )
}
