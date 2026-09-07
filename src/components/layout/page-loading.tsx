import { Skeleton } from '@/components/ui/skeleton'

/**
 * Stands in for a page still on its way over the network.
 *
 * Shaped like the pages it replaces — a title, a row of stat cards, a panel —
 * rather than a spinner in the middle of an empty screen, so the layout does
 * not jump when the real content lands.
 */
export function PageLoading() {
  return (
    <div className="space-y-6 p-4 sm:p-6 lg:p-8" role="status" aria-label="Loading">
      <div className="space-y-2">
        <Skeleton className="h-7 w-52" />
        <Skeleton className="h-4 w-72" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-72 rounded-xl" />
    </div>
  )
}
