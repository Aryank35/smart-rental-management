import * as React from 'react'
import { cn } from '@/lib/utils'

interface PageContainerProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Page heading. */
  title?: string
  description?: string
  /** Right-aligned actions (buttons, filters). */
  actions?: React.ReactNode
  /** Constrain content width for readability. */
  size?: 'default' | 'narrow' | 'full'
}

const sizeClasses = {
  default: 'max-w-7xl',
  narrow: 'max-w-3xl',
  full: 'max-w-none',
}

/** Standard page wrapper: consistent padding, max-width, and a header row. */
export function PageContainer({
  title,
  description,
  actions,
  size = 'default',
  className,
  children,
  ...props
}: PageContainerProps) {
  return (
    <div
      className={cn(
        'mx-auto w-full px-4 py-5 sm:px-6 lg:px-8 lg:py-8',
        // Every page fades up on mount — a small thing that stops route
        // changes from feeling like a hard cut.
        'motion-safe:animate-slide-up',
        sizeClasses[size],
        className
      )}
      {...props}
    >
      {(title || actions) && (
        <div className="mb-5 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            {title && (
              <h1 className="truncate text-[1.375rem] font-bold tracking-tight text-foreground sm:text-2xl">
                {title}
              </h1>
            )}
            {description && (
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>
            )}
          </div>
          {/* Actions wrap and scroll rather than squeezing the title on a
              phone; on desktop they sit on the same line as always. */}
          {actions && (
            <div className="-mx-1 flex shrink-0 items-center gap-2 overflow-x-auto px-1 pb-0.5 no-scrollbar sm:mx-0 sm:overflow-visible sm:px-0">
              {actions}
            </div>
          )}
        </div>
      )}
      {children}
    </div>
  )
}
