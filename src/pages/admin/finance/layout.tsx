import { NavLink, Outlet } from 'react-router-dom'
import {
  BarChart3,
  CalendarClock,
  HandCoins,
  PiggyBank,
  Receipt,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { PageContainer } from '@/components/layout/page-container'
import { cn } from '@/lib/utils'

interface FinanceTab {
  label: string
  to: string
  icon: LucideIcon
  /** Only the index tab matches exactly; the rest match their own path. */
  end?: boolean
}

const tabs: FinanceTab[] = [
  { label: 'Overview', to: '/admin/finance', icon: Wallet, end: true },
  { label: 'Money pots', to: '/admin/finance/pots', icon: PiggyBank },
  { label: 'Transactions', to: '/admin/finance/transactions', icon: Receipt },
  { label: 'Debts', to: '/admin/finance/debts', icon: HandCoins },
  { label: 'Planned', to: '/admin/finance/planned', icon: CalendarClock },
  { label: 'Reports', to: '/admin/finance/reports', icon: BarChart3 },
]

/**
 * The Finance section: one page with sub-pages, in the same shape as Utilities.
 *
 * The tabs are real routes so each view can be linked to and reloaded, rather
 * than state that vanishes on refresh.
 */
export function FinanceLayout() {
  return (
    <PageContainer
      title="House money"
      description="What the house holds, what it is set aside for, and where every rupee went."
    >
      <div className="mb-5 -mx-1 overflow-x-auto px-1 pb-1 scrollbar-thin">
        <nav className="inline-flex h-10 items-center gap-1 rounded-lg bg-muted p-1 text-muted-foreground">
          {tabs.map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.end}
              className={({ isActive }) =>
                cn(
                  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-all',
                  isActive ? 'bg-card text-foreground shadow-sm' : 'hover:text-foreground'
                )
              }
            >
              <tab.icon className="size-4" />
              {tab.label}
            </NavLink>
          ))}
        </nav>
      </div>

      <Outlet />
    </PageContainer>
  )
}
