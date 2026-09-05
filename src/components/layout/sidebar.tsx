import { NavLink } from 'react-router-dom'
import type { NavSection } from '@/config/navigation'
import { Logo } from './logo'
import { cn } from '@/lib/utils'

interface SidebarProps {
  sections: NavSection[]
  /** Rendered at the bottom of the sidebar (e.g. user card, upgrade CTA). */
  footer?: React.ReactNode
}

/** Persistent left sidebar for tablet/desktop (hidden on mobile). */
export function Sidebar({ sections, footer }: SidebarProps) {
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar lg:flex">
      <div className="flex h-16 shrink-0 items-center px-5">
        <Logo />
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 pb-4 scrollbar-thin">
        {sections.map((section, i) => (
          <div key={i}>
            {section.title && (
              <p className="px-3 pb-2 text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-muted-foreground/70">
                {section.title}
              </p>
            )}
            <ul className="space-y-1">
              {section.items.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.to.split('/').length <= 2}
                    className={({ isActive }) =>
                      cn(
                        'group relative flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-all duration-200 ease-premium',
                        isActive
                          ? 'bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-xs'
                          : 'text-muted-foreground hover:bg-sidebar-accent/50 hover:text-sidebar-foreground'
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {/* The active rail: a short brand stroke on the left
                            edge, so the current page is legible at a glance
                            even where the tinted background is subtle. */}
                        <span
                          aria-hidden
                          className={cn(
                            'absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-brand transition-opacity duration-200',
                            isActive ? 'opacity-100' : 'opacity-0'
                          )}
                        />
                        <item.icon
                          className={cn(
                            'size-[1.15rem] shrink-0 transition-colors',
                            isActive ? 'text-primary' : 'text-muted-foreground/80 group-hover:text-foreground'
                          )}
                        />
                        <span className="truncate">{item.label}</span>
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      {footer && <div className="shrink-0 border-t border-sidebar-border p-3">{footer}</div>}
    </aside>
  )
}
