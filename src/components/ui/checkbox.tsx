import * as React from 'react'
import * as CheckboxPrimitive from '@radix-ui/react-checkbox'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

const Checkbox = React.forwardRef<
  React.ElementRef<typeof CheckboxPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root>
>(({ className, ...props }, ref) => (
  <CheckboxPrimitive.Root
    ref={ref}
    className={cn(
      'peer relative size-[1.125rem] shrink-0 rounded-[0.3rem] border border-input bg-card shadow-xs ring-offset-background transition-[background-color,border-color,box-shadow] duration-150 hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground data-[state=checked]:shadow-glow',
      // An 18px box is a hard target with a thumb, so on touch devices only an
      // invisible pad takes the hit area to 44px. Pointer devices get nothing
      // extra — there the pad would only steal clicks from what sits beside it.
      "[@media(pointer:coarse)]:after:absolute [@media(pointer:coarse)]:after:-inset-[0.8125rem] [@media(pointer:coarse)]:after:content-['']",
      className
    )}
    {...props}
  >
    <CheckboxPrimitive.Indicator className="flex items-center justify-center text-current">
      <Check className="size-3.5" strokeWidth={3} />
    </CheckboxPrimitive.Indicator>
  </CheckboxPrimitive.Root>
))
Checkbox.displayName = CheckboxPrimitive.Root.displayName

export { Checkbox }
