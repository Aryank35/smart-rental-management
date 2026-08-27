import { useQuery, useQueryClient } from '@tanstack/react-query'
import { adminKeys } from '@/features/admin/queries'
import { notificationKeys } from '@/features/notifications/queries'
import { getTask, getTasks, taskQueryString, type TaskFilters } from './api'

export const taskKeys = {
  all: ['tasks'] as const,
  list: (filters: TaskFilters) => [...taskKeys.all, 'list', taskQueryString(filters)] as const,
  detail: (id: string) => [...taskKeys.all, 'detail', id] as const,
}

export const useTasks = (filters: TaskFilters) =>
  useQuery({
    queryKey: taskKeys.list(filters),
    queryFn: () => getTasks(filters),
    // Keeps the list on screen while a filter change loads.
    placeholderData: (previous) => previous,
  })

export const useTask = (id: string | null) =>
  useQuery({
    queryKey: taskKeys.detail(id ?? ''),
    queryFn: () => getTask(id as string),
    enabled: !!id,
  })

/**
 * Refresh the list and everything that reads from it.
 *
 * Ticking a task off can move the complaint behind it and change the
 * notification bell, so those are refetched too — otherwise the owner resolves
 * a problem here and still sees it listed as open on the Complaints page.
 */
export function useRefreshTasks() {
  const queryClient = useQueryClient()
  return () => {
    queryClient.invalidateQueries({ queryKey: taskKeys.all })
    queryClient.invalidateQueries({ queryKey: adminKeys.complaints() })
    queryClient.invalidateQueries({ queryKey: notificationKeys.all })
  }
}
