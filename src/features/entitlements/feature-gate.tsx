import { Link } from 'react-router-dom'
import { Lock, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useEntitlements } from './use-entitlements'

interface FeatureGateProps {
  feature: string
  /** What the owner is missing, in their words — "Utility metering". */
  title?: string
  description?: string
  children: React.ReactNode
}

/**
 * Renders children only when the plan includes `feature`; otherwise explains
 * what is missing and how to get it.
 *
 * The upgrade path is deliberately a conversation, not a checkout — plans here
 * are sold and negotiated by the platform owner, not self-served.
 */
export function FeatureGate({ feature, title, description, children }: FeatureGateProps) {
  const { has, planName } = useEntitlements()
  if (has(feature)) return <>{children}</>

  return (
    <Card className="border-dashed">
      <CardContent className="flex flex-col items-center gap-3 px-6 py-12 text-center">
        <span className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Sparkles className="size-5" />
        </span>
        <div className="max-w-md space-y-1">
          <h2 className="text-base font-semibold">{title ?? 'Not part of your plan'}</h2>
          <p className="text-sm text-muted-foreground">
            {description ??
              `Your ${planName || 'current'} plan does not include this module. We can switch it on for you.`}
          </p>
        </div>
        <Button asChild size="sm">
          <Link to="/admin/settings">Ask about upgrading</Link>
        </Button>
      </CardContent>
    </Card>
  )
}

/**
 * The whole workspace, frozen. Shown when a subscription has lapsed or an
 * account has been suspended — read-only screens would be more misleading than
 * a clear stop.
 */
export function WorkspaceLock({ reason }: { reason: string }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4">
      <Card className="w-full max-w-md">
        <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
          <span className="flex size-12 items-center justify-center rounded-xl bg-warning/15 text-warning">
            <Lock className="size-6" />
          </span>
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold tracking-tight">Workspace paused</h1>
            <p className="text-sm text-muted-foreground">{reason}</p>
          </div>
          <p className="text-xs text-muted-foreground">
            Your data is safe and nothing has been deleted.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
