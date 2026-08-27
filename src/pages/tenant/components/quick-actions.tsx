import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Card } from '@/components/ui/card'
import { styleOf, type TenantCategory } from '@/features/tenant/categories'
import { liftOnHover, popIn, riseIn, staggerGroup } from '@/lib/motion'
import { toast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'

interface QuickAction {
  label: string
  category: TenantCategory
  onClick: () => void
}

/**
 * The four things a tenant most often comes here to do.
 *
 * Each wears the colour of the thing it leads to, so the shortcut and its
 * destination are recognisably the same category — paying rent is the same
 * blue as the Current Rent card above it.
 */
export function QuickActions() {
  const navigate = useNavigate()

  const actions: QuickAction[] = [
    { label: 'Pay Rent', category: 'rent', onClick: () => navigate('/app/rent') },
    {
      label: 'Raise Complaint',
      category: 'complaint',
      onClick: () => navigate('/app/complaints'),
    },
    {
      label: 'Download Agreement',
      category: 'document',
      onClick: () => toast.info('Preparing your agreement download…'),
    },
    { label: 'View Bills', category: 'electricity', onClick: () => navigate('/app/bills') },
  ]

  return (
    <motion.div
      variants={staggerGroup(0.05)}
      initial="hidden"
      animate="show"
      className="grid grid-cols-2 gap-3 sm:grid-cols-4"
    >
      {actions.map((action) => {
        const style = styleOf(action.category)
        const Icon = style.icon
        return (
          <motion.div key={action.label} variants={riseIn} {...liftOnHover}>
            <Card
              role="button"
              tabIndex={0}
              onClick={action.onClick}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  action.onClick()
                }
              }}
              className={cn(
                'group relative flex h-full cursor-pointer flex-col items-center gap-2 overflow-hidden p-4 text-center transition-colors hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                style.hoverBorder
              )}
            >
              {/* The category's colour rises to meet the pointer. */}
              <span
                aria-hidden
                className={cn(
                  'pointer-events-none absolute inset-0 bg-gradient-to-t to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100',
                  style.wash
                )}
              />
              <motion.span
                variants={popIn}
                className={cn(
                  'relative flex size-11 items-center justify-center rounded-full transition-transform duration-200 group-hover:scale-110',
                  style.chip
                )}
              >
                <Icon className="size-5" />
              </motion.span>
              <span className="relative text-xs font-medium leading-tight sm:text-sm">
                {action.label}
              </span>
            </Card>
          </motion.div>
        )
      })}
    </motion.div>
  )
}
