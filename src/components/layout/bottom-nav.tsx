import { useEffect } from 'react'
import { NavLink } from 'react-router-dom'
import type { NavSection } from '@/config/navigation'
import { cn } from '@/lib/utils'

interface BottomNavProps {
  sections: NavSection[]
}

/**
 * Mobile bottom tab bar (hidden on desktop). Shows items flagged `mobile`.
 *
 * Each tab is a 44px-plus target with the label always visible — a bar of
 * unlabelled glyphs saves a few pixels and costs every first-time user a guess.
 * The active tab is marked twice over (tinted pill + brand colour) so it stays
 * obvious against the blurred content scrolling underneath.
 */
export function BottomNav({ sections }: BottomNavProps) {
  const items = sections.flatMap((s) => s.items).filter((i) => i.mobile).slice(0, 5)
  const present = items.length > 0

  // Flags the bar's presence on the document so anything else docked at the
  // bottom of the screen — the install prompt, a future toast — can sit above
  // it instead of over the tabs. Read as --bottom-dock; see index.css.
  useEffect(() => {
    if (!present) return
    document.documentElement.dataset.bottomNav = 'true'
    return () => {
      delete document.documentElement.dataset.bottomNav
    }
  }, [present])

  if (!present) return null

  return (
    <nav className="safe-bottom glass fixed inset-x-0 bottom-0 z-40 border-t border-border/70 lg:hidden">
      <ul className="mx-auto flex max-w-md items-stretch justify-around px-1">
        {items.map((item) => (
          <li key={item.to} className="min-w-0 flex-1">
            <NavLink
              to={item.to}
              end={item.to.split('/').length <= 2}
              className={({ isActive }) =>
                cn(
                  'flex min-h-[3.25rem] w-full min-w-0 flex-col items-center justify-center gap-1 px-0.5 pb-1.5 pt-2 text-[0.6875rem] font-medium transition-colors sm:px-1',
                  isActive ? 'text-primary' : 'text-muted-foreground active:text-foreground'
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={cn(
                      'flex h-7 w-11 items-center justify-center rounded-full transition-all duration-200 ease-premium sm:w-14',
                      isActive ? 'bg-accent text-primary' : 'bg-transparent'
                    )}
                  >
                    <item.icon
                      className={cn('size-5 transition-transform', isActive && 'scale-110')}
                    />
                  </span>
                  <span className="max-w-full truncate leading-none">{item.label}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
