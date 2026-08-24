import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import {
  Bell,
  CheckCheck,
  CreditCard,
  FileText,
  Megaphone,
  MessageSquareWarning,
  TriangleAlert,
  UserPlus,
  Wallet,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import {
  markNotificationsRead,
  type NotificationItem,
  type NotificationKind,
} from '@/features/notifications/api'
import { notificationKeys, useNotifications } from '@/features/notifications/queries'
import { useAuthStore } from '@/stores/auth-store'
import { cn, relativeTime } from '@/lib/utils'

const KIND_STYLE: Record<NotificationKind, { icon: LucideIcon; className: string }> = {
  payment: { icon: CreditCard, className: 'bg-success/10 text-success' },
  complaint: { icon: MessageSquareWarning, className: 'bg-warning/10 text-warning' },
  tenant: { icon: UserPlus, className: 'bg-info/10 text-info' },
  notice: { icon: Megaphone, className: 'bg-primary/10 text-primary' },
  'bill-due': { icon: Wallet, className: 'bg-info/10 text-info' },
  'bill-overdue': { icon: TriangleAlert, className: 'bg-destructive/10 text-destructive' },
  'utility-bill': { icon: Zap, className: 'bg-warning/10 text-warning' },
  document: { icon: FileText, className: 'bg-primary/10 text-primary' },
}

/**
 * The signed-in user's real notifications — payments, complaints, notices and
 * bills drawn from their own records. Read state is stored server-side, so it
 * survives a refresh and follows them across devices.
 */
export function NotificationsMenu() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const feed = useNotifications(isAuthenticated)

  const items = feed.data?.items ?? []
  const unread = feed.data?.unreadCount ?? 0

  const markRead = useMutation({
    mutationFn: (ids?: string[]) => markNotificationsRead(ids),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: notificationKeys.feed() }),
  })

  const openItem = (item: NotificationItem) => {
    if (!item.read) markRead.mutate([item.id])
    navigate(item.href)
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={unread > 0 ? `Notifications (${unread} unread)` : 'Notifications'}
          className="relative"
        >
          <Bell />
          {unread > 0 && (
            <span className="absolute right-1 top-1 flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold leading-4 text-destructive-foreground ring-2 ring-background">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b border-border px-3 py-2.5">
          <p className="text-sm font-semibold">Notifications</p>
          {unread > 0 && (
            <button
              onClick={() => markRead.mutate(undefined)}
              disabled={markRead.isPending}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline disabled:opacity-50"
            >
              <CheckCheck className="size-3.5" /> Mark all read
            </button>
          )}
        </div>
        <div className="max-h-[360px] overflow-y-auto">
          {feed.isLoading ? (
            <div className="space-y-2 p-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : feed.isError ? (
            <div className="px-3 py-8 text-center text-sm text-muted-foreground">
              <p>Couldn’t load notifications.</p>
              <button
                onClick={() => feed.refetch()}
                className="mt-1 text-xs font-medium text-primary hover:underline"
              >
                Try again
              </button>
            </div>
          ) : items.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">
              You’re all caught up.
            </p>
          ) : (
            items.map((item) => {
              const style = KIND_STYLE[item.kind] ?? KIND_STYLE.notice
              const Icon = style.icon
              return (
                <button
                  key={item.id}
                  onClick={() => openItem(item)}
                  className={cn(
                    'flex w-full gap-3 border-b border-border px-3 py-3 text-left transition-colors last:border-0 hover:bg-accent/50',
                    !item.read && 'bg-primary/[0.03]'
                  )}
                >
                  <span
                    className={cn(
                      'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full',
                      style.className
                    )}
                  >
                    <Icon className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium">{item.title}</span>
                      {!item.read && <span className="size-1.5 shrink-0 rounded-full bg-primary" />}
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {item.description}
                    </span>
                    <span className="mt-1 block text-[11px] text-muted-foreground/80">
                      {relativeTime(item.at)}
                    </span>
                  </span>
                </button>
              )
            })
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
