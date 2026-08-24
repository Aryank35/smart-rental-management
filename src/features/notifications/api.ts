import { api } from '@/lib/api-client'

export type NotificationKind =
  | 'payment'
  | 'complaint'
  | 'tenant'
  | 'notice'
  | 'bill-due'
  | 'bill-overdue'
  | 'utility-bill'
  | 'document'

export interface NotificationItem {
  id: string
  kind: NotificationKind
  title: string
  description: string
  /** ISO timestamp of the underlying event. */
  at: string
  /** Where clicking the notification takes the user. */
  href: string
  read: boolean
}

export interface NotificationFeed {
  items: NotificationItem[]
  unreadCount: number
}

export const getNotifications = () => api.get<NotificationFeed>('/notifications')

/** Pass ids to mark those read, or nothing to mark everything read. */
export const markNotificationsRead = (ids?: string[]) =>
  api.post<{ ok: true }>('/notifications/read', ids?.length ? { ids } : {})
