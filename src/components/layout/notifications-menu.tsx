import { useState } from 'react'
import {
  Bell,
  CheckCheck,
  CreditCard,
  MessageSquareWarning,
  Megaphone,
  UserPlus,
  type LucideIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'

interface NotificationItem {
  id: string
  icon: LucideIcon
  iconClass: string
  title: string
  description: string
  time: string
  read: boolean
}

/** Placeholder notifications — static demo data until a real feed is wired up. */
const SEED_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'n1',
    icon: CreditCard,
    iconClass: 'bg-success/10 text-success',
    title: 'Payment received',
    description: 'Aarav Sharma paid ₹18,500 rent via UPI.',
    time: '2h ago',
    read: false,
  },
  {
    id: 'n2',
    icon: MessageSquareWarning,
    iconClass: 'bg-warning/10 text-warning',
    title: 'New complaint raised',
    description: 'Kitchen sink leakage — Room 204 (high priority).',
    time: '5h ago',
    read: false,
  },
  {
    id: 'n3',
    icon: UserPlus,
    iconClass: 'bg-info/10 text-info',
    title: 'Tenant onboarded',
    description: 'Priya Nair was assigned to Unit 101.',
    time: 'Yesterday',
    read: false,
  },
  {
    id: 'n4',
    icon: Megaphone,
    iconClass: 'bg-primary/10 text-primary',
    title: 'Notice published',
    description: 'Water supply interruption announced to all tenants.',
    time: '2 days ago',
    read: true,
  },
]

export function NotificationsMenu() {
  const [items, setItems] = useState<NotificationItem[]>(SEED_NOTIFICATIONS)
  const unread = items.filter((n) => !n.read).length

  const markAllRead = () => setItems((prev) => prev.map((n) => ({ ...n, read: true })))
  const markRead = (id: string) =>
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)))

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Notifications" className="relative">
          <Bell />
          {unread > 0 && (
            <span className="absolute right-1 top-1 flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold leading-4 text-destructive-foreground ring-2 ring-background">
              {unread}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b border-border px-3 py-2.5">
          <p className="text-sm font-semibold">Notifications</p>
          {unread > 0 && (
            <button
              onClick={markAllRead}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              <CheckCheck className="size-3.5" /> Mark all read
            </button>
          )}
        </div>
        <div className="max-h-[360px] overflow-y-auto">
          {items.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">
              You’re all caught up.
            </p>
          ) : (
            items.map((n) => (
              <button
                key={n.id}
                onClick={() => markRead(n.id)}
                className={cn(
                  'flex w-full gap-3 border-b border-border px-3 py-3 text-left transition-colors last:border-0 hover:bg-accent/50',
                  !n.read && 'bg-primary/[0.03]'
                )}
              >
                <span className={cn('mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full', n.iconClass)}>
                  <n.icon className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium">{n.title}</span>
                    {!n.read && <span className="size-1.5 shrink-0 rounded-full bg-primary" />}
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">{n.description}</span>
                  <span className="mt-1 block text-[11px] text-muted-foreground/80">{n.time}</span>
                </span>
              </button>
            ))
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
