import { useQuery } from '@tanstack/react-query'
import { getNotifications } from './api'

export const notificationKeys = {
  all: ['notifications'] as const,
  feed: () => [...notificationKeys.all, 'feed'] as const,
}

/** `enabled` keeps the feed from being requested before the user signs in. */
export const useNotifications = (enabled = true) =>
  useQuery({
    queryKey: notificationKeys.feed(),
    queryFn: getNotifications,
    enabled,
    // The feed is derived from live records, so keep it reasonably fresh.
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  })
