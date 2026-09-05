import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { ChevronsUpDown, LogOut, Menu, Settings, User } from 'lucide-react'
import type { NavSection } from '@/config/navigation'
import { Button } from '@/components/ui/button'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Logo } from './logo'
import { ThemeToggleButton } from './theme-toggle'
import { NotificationsMenu } from './notifications-menu'
import { NavbarSearch } from './navbar-search'
import { cn, getInitials } from '@/lib/utils'

export interface NavbarUser {
  name: string
  email?: string
  avatarUrl?: string
  subtitle?: string
  /** Base path of the portal, used for the Profile/Settings links. */
  basePath?: string
}

interface TopNavbarProps {
  sections: NavSection[]
  user?: NavbarUser
  onSignOut?: () => void
}

/** Sticky top bar: mobile menu trigger, search, theme, notifications, avatar. */
export function TopNavbar({ sections, user, onSignOut }: TopNavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const base = user?.basePath ?? '/app'

  return (
    <header className="glass safe-top sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-border/70 px-3 sm:gap-3 sm:px-4 lg:px-6">
      {/* Mobile menu */}
      <Drawer open={menuOpen} onOpenChange={setMenuOpen}>
        <Button
          variant="ghost"
          size="icon"
          className="lg:hidden"
          aria-label="Open menu"
          onClick={() => setMenuOpen(true)}
        >
          <Menu />
        </Button>
        <DrawerContent side="left" className="w-[85%] max-w-xs p-0">
          <DrawerHeader className="h-16 shrink-0 justify-center border-b border-border px-5">
            <DrawerTitle className="sr-only">Navigation</DrawerTitle>
            <Logo />
          </DrawerHeader>
          <nav className="flex-1 space-y-6 overflow-y-auto overscroll-contain px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 scrollbar-thin">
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
                        onClick={() => setMenuOpen(false)}
                        className={({ isActive }) =>
                          cn(
                            // 44px tall: this is the one nav people drive with
                            // a thumb, so the rows are sized for one.
                            'relative flex min-h-11 items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors',
                            isActive
                              ? 'bg-accent font-semibold text-accent-foreground'
                              : 'text-muted-foreground active:bg-accent/60 hover:bg-accent/60 hover:text-foreground'
                          )
                        }
                      >
                        {({ isActive }) => (
                          <>
                            <span
                              aria-hidden
                              className={cn(
                                'absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-brand transition-opacity',
                                isActive ? 'opacity-100' : 'opacity-0'
                              )}
                            />
                            <item.icon
                              className={cn('size-[1.15rem] shrink-0', isActive && 'text-primary')}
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
        </DrawerContent>
      </Drawer>

      {/* Search */}
      <NavbarSearch sections={sections} />

      <div className="flex flex-1 items-center justify-end gap-1">
        <ThemeToggleButton />
        <NotificationsMenu />
        {user && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="ml-1 flex items-center gap-2 rounded-full p-0.5 pr-1 transition-colors hover:bg-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:pr-2">
                <Avatar className="size-8 ring-2 ring-border">
                  {user.avatarUrl && <AvatarImage src={user.avatarUrl} alt={user.name} />}
                  <AvatarFallback>{getInitials(user.name)}</AvatarFallback>
                </Avatar>
                <span className="hidden max-w-[10rem] text-left lg:block">
                  <span className="block truncate text-sm font-medium leading-tight">
                    {user.name}
                  </span>
                  {user.subtitle && (
                    <span className="block truncate text-xs text-muted-foreground">
                      {user.subtitle}
                    </span>
                  )}
                </span>
                <ChevronsUpDown className="hidden size-4 text-muted-foreground lg:block" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-56">
              <DropdownMenuLabel className="flex flex-col">
                <span>{user.name}</span>
                {user.email && (
                  <span className="text-xs font-normal text-muted-foreground">{user.email}</span>
                )}
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link to={`${base}/settings`}>
                  <User /> Profile
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to={`${base}/settings`}>
                  <Settings /> Settings
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem destructive onSelect={() => onSignOut?.()}>
                <LogOut /> Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </header>
  )
}
