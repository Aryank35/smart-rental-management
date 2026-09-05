import type { LucideIcon } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/lib/utils'

/** Compact KPI card used across the admin pages. */
/**
 * The most repeated element in the product — every dashboard opens with a row
 * of these — so it carries the detail that sets the tone: a tinted icon chip
 * with a hairline ring, a number at display weight, and a soft brand wash in
 * the top-right corner that only resolves when you look for it.
 */
export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  iconClassName = 'bg-primary/10 text-primary',
  emphasize,
}: {
  label: string
  value: string | number
  hint?: string
  icon: LucideIcon
  iconClassName?: string
  emphasize?: boolean
}) {
  return (
    <Card
      className={cn(
        'hover-lift relative overflow-hidden',
        emphasize && 'border-destructive/40 shadow-[0_0_0_1px_hsl(var(--destructive)/0.12)]'
      )}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute -right-8 -top-10 size-24 rounded-full bg-brand-soft blur-2xl"
      />
      <CardContent className="relative p-4">
        <span
          className={cn(
            'flex size-9 items-center justify-center rounded-lg ring-1 ring-inset ring-foreground/[0.06]',
            iconClassName
          )}
        >
          <Icon className="size-[1.15rem]" />
        </span>
        <p className="mt-3 text-xs font-medium text-muted-foreground">{label}</p>
        <p
          className={cn(
            'tabular mt-1 text-xl font-bold leading-tight tracking-tight sm:text-2xl',
            emphasize && 'text-destructive'
          )}
        >
          {value}
        </p>
        {hint && <p className="mt-1 text-[11px] leading-snug text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  )
}

/** Consistent error card with a retry action. */
export function ErrorState({ onRetry, message }: { onRetry: () => void; message?: string }) {
  return (
    <Alert variant="destructive">
      <AlertTitle>Something went wrong</AlertTitle>
      <AlertDescription className="flex items-center justify-between gap-4">
        {message ?? 'We couldn’t load this data.'}
        <Button size="sm" variant="outline" onClick={onRetry}>
          Retry
        </Button>
      </AlertDescription>
    </Alert>
  )
}
