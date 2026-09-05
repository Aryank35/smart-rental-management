import * as React from 'react'
import { cn } from '@/lib/utils'

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  /** Optional leading icon (rendered inside the field). */
  leadingIcon?: React.ReactNode
  /** Optional trailing icon or action (rendered inside the field). */
  trailingIcon?: React.ReactNode
  error?: boolean
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, leadingIcon, trailingIcon, error, ...props }, ref) => {
    // 44px on touch, 40px with a mouse — see the coarse-pointer note in
    // index.css, which pairs with this to stop iOS zooming on focus.
    const base =
      'flex h-11 w-full rounded-md border border-input bg-card text-sm shadow-xs transition-[border-color,box-shadow,background-color] duration-200 ease-premium file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground/80 hover:border-input/80 focus-visible:border-primary/60 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/12 disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-60 sm:h-10'

    if (leadingIcon || trailingIcon) {
      return (
        <div
          className={cn(
            'flex h-11 w-full items-center rounded-md border border-input bg-card shadow-xs transition-[border-color,box-shadow] duration-200 ease-premium hover:border-input/80 focus-within:border-primary/60 focus-within:ring-4 focus-within:ring-primary/12 sm:h-10',
            '[&:focus-within_svg]:text-primary [&_svg]:transition-colors',
            error && 'border-destructive focus-within:border-destructive focus-within:ring-destructive/15',
            className
          )}
        >
          {leadingIcon && (
            <span className="pl-3 text-muted-foreground [&_svg]:size-4">{leadingIcon}</span>
          )}
          <input
            type={type}
            ref={ref}
            className="h-full w-full min-w-0 rounded-md bg-transparent px-3 text-sm placeholder:text-muted-foreground/80 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            {...props}
          />
          {trailingIcon && (
            <span className="pr-3 text-muted-foreground [&_svg]:size-4">{trailingIcon}</span>
          )}
        </div>
      )
    }

    return (
      <input
        type={type}
        ref={ref}
        className={cn(
          base,
          'px-3 py-2',
          error && 'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/15',
          className
        )}
        {...props}
      />
    )
  }
)
Input.displayName = 'Input'

export { Input }
