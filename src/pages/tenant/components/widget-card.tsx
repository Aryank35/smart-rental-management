import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ChevronRight } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { styleOf, type TenantCategory } from '@/features/tenant/categories'
import { popIn, riseIn, sweepIn } from '@/lib/motion'
import { cn } from '@/lib/utils'

interface WidgetCardProps {
  title: string
  /** Decides the widget's colour, icon and accent. */
  category: TenantCategory
  viewAllTo?: string
  children: React.ReactNode
}

/**
 * A framed widget that wears its category.
 *
 * The same treatment as the summary cards above it — stripe, wash, icon — so
 * the whole dashboard reads as one system: everything about money going out is
 * amber, everything already paid is green, announcements are blue.
 */
export function WidgetCard({ title, category, viewAllTo, children }: WidgetCardProps) {
  const style = styleOf(category)
  const Icon = style.icon

  return (
    <motion.div variants={riseIn} className="h-full">
      <Card className={cn('group relative flex h-full flex-col overflow-hidden', style.hoverBorder)}>
        <motion.span
          aria-hidden
          variants={sweepIn}
          className={cn('absolute inset-x-0 top-0 h-1 origin-left', style.bar)}
        />
        <span
          aria-hidden
          className={cn(
            'pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b to-transparent opacity-70',
            style.wash
          )}
        />

        <CardHeader className="relative flex-row items-center justify-between space-y-0 pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <motion.span
              variants={popIn}
              className={cn('flex size-7 items-center justify-center rounded-md', style.chip)}
            >
              <Icon className="size-4" />
            </motion.span>
            {title}
          </CardTitle>
          {viewAllTo && (
            <Link
              to={viewAllTo}
              className="flex items-center gap-0.5 text-xs font-medium text-primary transition-transform hover:underline group-hover:translate-x-0.5"
            >
              View all <ChevronRight className="size-3.5" />
            </Link>
          )}
        </CardHeader>
        <CardContent className="relative flex-1">{children}</CardContent>
      </Card>
    </motion.div>
  )
}

export function WidgetSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <Card>
      <div className="space-y-4 p-5">
        <Skeleton className="h-5 w-40" />
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="size-9 rounded-full" />
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-3.5 w-1/2" />
              <Skeleton className="h-3 w-1/3" />
            </div>
            <Skeleton className="h-4 w-14" />
          </div>
        ))}
      </div>
    </Card>
  )
}
