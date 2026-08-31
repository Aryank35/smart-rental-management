import type { BadgeProps } from '@/components/ui/badge'
import type { CollectionCategory, CollectionStatus, UnitStatus } from './types'

export function unitStatusBadge(status: UnitStatus): {
  variant: BadgeProps['variant']
  label: string
} {
  switch (status) {
    case 'occupied':
      return { variant: 'success', label: 'Occupied' }
    case 'vacant':
      return { variant: 'warning', label: 'Vacant' }
    case 'maintenance':
      return { variant: 'secondary', label: 'Maintenance' }
  }
}

export const propertyTypeLabels: Record<string, string> = {
  apartment: 'Apartment',
  'independent-house': 'Independent house',
  pg: 'PG / Hostel',
  commercial: 'Commercial',
}

export const billTypeLabels: Record<string, string> = {
  rent: 'Rent',
  electricity: 'Electricity',
  water: 'Water',
  common: 'Common charges',
  penalty: 'Penalty',
}

export const documentCategoryLabels: Record<string, string> = {
  agreement: 'Agreement',
  receipt: 'Receipt',
  'id-proof': 'ID proof',
  notice: 'Notice',
  other: 'Other',
}

export const professionLabels: Record<string, string> = {
  manager: 'Manager',
  caretaker: 'Caretaker',
  plumber: 'Plumber',
  electrician: 'Electrician',
  cleaner: 'Cleaner',
  security: 'Security',
  gardener: 'Gardener',
  accountant: 'Accountant',
  other: 'Other',
}

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const

export const collectionCategoryLabels: Record<CollectionCategory, string> = {
  festival: 'Festival',
  puja: 'Puja',
  party: 'Party',
  purchase: 'Purchase',
  maintenance: 'Maintenance',
  welfare: 'Welfare',
  other: 'Other',
}

export function collectionStatusBadge(status: CollectionStatus): {
  variant: BadgeProps['variant']
  label: string
} {
  switch (status) {
    case 'open':
      return { variant: 'success', label: 'Open' }
    case 'closed':
      return { variant: 'secondary', label: 'Closed' }
    case 'cancelled':
      return { variant: 'destructive', label: 'Cancelled' }
  }
}

export const furnishingLabels: Record<string, string> = {
  unfurnished: 'Unfurnished',
  'semi-furnished': 'Semi-furnished',
  'fully-furnished': 'Fully furnished',
}

/** Common amenity options offered when defining a unit's facilities. */
export const AMENITY_OPTIONS = [
  'AC',
  'WiFi',
  'Parking',
  'Geyser',
  'Power Backup',
  'Lift',
  'Balcony',
  'Modular Kitchen',
  'Wardrobe',
  'Refrigerator',
  'Washing Machine',
  'CCTV',
  'Hall',
] as const

/** Group rows into [key, rows] pairs, preserving first-seen order. */
export function groupBy<T>(rows: T[], key: (row: T) => string): [string, T[]][] {
  const map = new Map<string, T[]>()
  for (const row of rows) {
    const k = key(row)
    const arr = map.get(k)
    if (arr) arr.push(row)
    else map.set(k, [row])
  }
  return [...map.entries()]
}

/** Human file size, e.g. 1.2 MB. */
export function formatBytes(bytes: number) {
  if (!bytes) return '—'
  const units = ['B', 'KB', 'MB', 'GB']
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  return `${(bytes / Math.pow(1024, i)).toFixed(i ? 1 : 0)} ${units[i]}`
}

/**
 * How a tenant reads in a picker.
 *
 * The owner's own reference name comes first when there is one — it is the
 * name they actually think in — with the legal name kept beside it so the
 * right person is still unambiguous on a bill or an agreement.
 */
export function tenantLabel(tenant: { name: string; referenceName?: string }) {
  return tenant.referenceName ? `${tenant.referenceName} (${tenant.name})` : tenant.name
}
