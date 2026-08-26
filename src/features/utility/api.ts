import { api } from '@/lib/api-client'
import type {
  BillingRun,
  BillingRunView,
  Meter,
  RunPreview,
  UtilityBillRecord,
  UtilityConfig,
} from './types'

/* ----------------------------- configuration ---------------------------- */

export const getUtilityConfig = (propertyId: string) =>
  api.get<UtilityConfig>(`/admin/properties/${propertyId}/utility-config`)

export interface UtilityConfigPayload {
  method: UtilityConfig['method']
  electricity: UtilityConfig['electricity']
  water: UtilityConfig['water']
  common: UtilityConfig['common']
  dueDayOfMonth: number
}

export const saveUtilityConfig = (propertyId: string, input: UtilityConfigPayload) =>
  api.put<UtilityConfig>(`/admin/properties/${propertyId}/utility-config`, input)

/* -------------------------------- meters -------------------------------- */

export const getMeters = (propertyId?: string) =>
  api.get<Meter[]>(propertyId ? `/admin/meters?propertyId=${propertyId}` : '/admin/meters')

export interface MeterPayload {
  propertyId: string
  kind: Meter['kind']
  scope: Meter['scope']
  label: string
  unitId?: string | null
  /** Sub-meters only: the main connection that feeds this meter. */
  parentMeterId?: string | null
  initialReading: number
  notes?: string
}

export const createMeter = (input: MeterPayload) => api.post<Meter>('/admin/meters', input)

export const updateMeter = (
  id: string,
  input: Partial<
    Pick<MeterPayload, 'label' | 'unitId' | 'parentMeterId' | 'initialReading' | 'notes'>
  > & {
    status?: Meter['status']
  }
) => api.patch<Meter>(`/admin/meters/${id}`, input)

export const deleteMeter = (id: string) => api.delete<void>(`/admin/meters/${id}`)

/* ----------------------------- billing runs ----------------------------- */

export const getBillingRuns = (propertyId?: string) =>
  api.get<BillingRun[]>(
    propertyId ? `/admin/billing-runs?propertyId=${propertyId}` : '/admin/billing-runs'
  )

export const getBillingRun = (id: string) => api.get<BillingRunView>(`/admin/billing-runs/${id}`)

/** Opens the period's draft, or returns the existing run for that period. */
export const openBillingRun = (input: { propertyId: string; period: string }) =>
  api.post<BillingRunView>('/admin/billing-runs', input)

/** Figures for one main meter (provider connection) in a period. */
export interface MainReadingPayload {
  meterId: string
  currentReading?: number | null
  units?: number | null
  amount?: number | null
}

export interface SaveRunPayload {
  dueDate?: string
  electricity?: {
    mains?: MainReadingPayload[]
    mainCurrentReading?: number | null
    mainUnits?: number | null
    mainAmount?: number | null
  }
  water?: { mains?: MainReadingPayload[]; currentReading?: number | null; totalAmount?: number | null }
  common?: { mains?: MainReadingPayload[]; currentReading?: number | null; totalAmount?: number | null }
  tenants?: {
    tenancyId: string
    /** One entry per meter the tenant holds. */
    meters?: { meterId: string; currentReading?: number | null; overrideReason?: string }[]
  }[]
}

export const saveBillingRun = (id: string, input: SaveRunPayload) =>
  api.patch<BillingRunView>(`/admin/billing-runs/${id}`, input)

/**
 * Recalculate from values the owner is still typing, without saving them. The
 * server engine stays the only thing that works out a charge.
 */
export const previewBillingRun = (id: string, input: SaveRunPayload) =>
  api.post<{ preview: RunPreview }>(`/admin/billing-runs/${id}/preview`, input)

export const finalizeBillingRun = (id: string) =>
  api.post<BillingRunView>(`/admin/billing-runs/${id}/finalize`)

export const reopenBillingRun = (id: string, reason: string) =>
  api.post<BillingRunView>(`/admin/billing-runs/${id}/reopen`, { reason })

/* ----------------------------- utility bills ---------------------------- */

export const getUtilityBills = (period?: string) =>
  api.get<UtilityBillRecord[]>(
    period ? `/admin/utility-bills?period=${period}` : '/admin/utility-bills'
  )

export const getUtilityBill = (id: string) =>
  api.get<UtilityBillRecord>(`/admin/utility-bills/${id}`)

/* -------------------------------- tenant -------------------------------- */

export const getMyUtilityBills = () => api.get<UtilityBillRecord[]>('/tenant/utility-bills')

export const getMyUtilityBill = (id: string) =>
  api.get<UtilityBillRecord>(`/tenant/utility-bills/${id}`)

export interface TenantDocumentUpload {
  title: string
  category: 'agreement' | 'receipt' | 'id-proof' | 'notice' | 'other'
  fileName: string
  mimeType: string
  dataUrl: string
  sizeBytes: number
}

/** Tenant uploads their own document (e.g. an Aadhaar added after signup). */
export const uploadMyDocument = (input: TenantDocumentUpload) =>
  api.post<{ id: string }>('/tenant/documents', input)
