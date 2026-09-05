import { cn } from '@/lib/utils'

/**
 * A shimmer rather than a pulse: a highlight travelling left to right reads as
 * "loading", where a fading block reads as a disabled control. The sweep is
 * masked by `overflow-hidden` and stops under `prefers-reduced-motion` (the
 * animation utility is generated with `motion-safe:`).
 */
function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('relative overflow-hidden rounded-md bg-muted', className)}
      {...props}
    >
      <span
        aria-hidden
        className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-foreground/[0.07] to-transparent motion-safe:animate-shimmer"
      />
    </div>
  )
}

export { Skeleton }
