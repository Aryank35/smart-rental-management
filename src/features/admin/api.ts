import { api } from '@/lib/api-client'
import type {
  AdminComplaint,
  AdminDashboard,
  AdminDocument,
  AdminNotice,
  BillRow,
  CollectionDetail,
  CollectionRow,
  ContributionRole,
  Organization,
  PaymentRow,
  PropertyDetail,
  PropertyRow,
  Staff,
  TenantDetail,
  TenantOption,
  TenantRow,
  VacantUnit,
} from './types'
import type {
  BillInput,
  NoticeInput,
  PropertyInput,
  SettingsInput,
  StaffInput,
  TenantInput,
  UnitInput,
} from './schemas'

/** Admin API calls against the TenantFlow backend (MongoDB-backed, org-scoped). */

export const getAdminDashboard = () => api.get<AdminDashboard>('/admin/dashboard')

/* Properties + units */
export const getProperties = () => api.get<PropertyRow[]>('/admin/properties')
export const getProperty = (id: string) => api.get<PropertyDetail>(`/admin/properties/${id}`)
export const createProperty = (input: PropertyInput) =>
  api.post<{ id: string }>('/admin/properties', input)
export const updateProperty = (id: string, input: Partial<PropertyInput>) =>
  api.patch<{ id: string }>(`/admin/properties/${id}`, input)
export const deleteProperty = (id: string) => api.delete<void>(`/admin/properties/${id}`)

export const createUnit = (propertyId: string, input: UnitInput) =>
  api.post<{ id: string }>(`/admin/properties/${propertyId}/units`, input)
export const updateUnit = (id: string, input: Partial<UnitInput> & { status?: string }) =>
  api.patch<{ id: string }>(`/admin/units/${id}`, input)
export const deleteUnit = (id: string) => api.delete<void>(`/admin/units/${id}`)

/* Tenants */
export const getTenants = () => api.get<TenantRow[]>('/admin/tenants')
export const getTenant = (id: string) => api.get<TenantDetail>(`/admin/tenants/${id}`)
export const getTenantOptions = () => api.get<TenantOption[]>('/admin/tenant-options')
export const getVacantUnits = () => api.get<VacantUnit[]>('/admin/vacant-units')
export interface TenantCreatePayload extends TenantInput {
  /** Aadhaar / ID proof. Optional — its absence never blocks registration. */
  aadhaar?: { fileName: string; mimeType: string; dataUrl: string; sizeBytes: number }
}
export const createTenant = (input: TenantCreatePayload) =>
  api.post<{ id: string; userId: string }>('/admin/tenants', input)
export interface TenantUpdatePayload {
  name?: string
  /** '' clears the email. */
  email?: string
  phone?: string
  occupation?: string
  /** The owner's private nickname for them. '' clears it. */
  referenceName?: string
  status?: 'active' | 'inactive'
  unitId?: string
  monthlyRent?: number
  securityDeposit?: number
  movedInAt?: string
  agreementEndsAt?: string
  /** Only send this to reset the tenant's login password. */
  password?: string
}
export const updateTenant = (id: string, input: TenantUpdatePayload) =>
  api.patch<{ id: string }>(`/admin/tenants/${id}`, input)
export const offboardTenant = (
  id: string,
  input: { reason: string; depositDeduction: number; depositDeductionNote?: string }
) =>
  api.post<{ id: string; depositDeducted: number; depositRefunded: number }>(
    `/admin/tenants/${id}/offboard`,
    input
  )
export const restoreTenant = (id: string) =>
  api.post<{ id: string }>(`/admin/tenants/${id}/restore`)

/* Billing + payments */
export const getBills = () => api.get<BillRow[]>('/admin/bills')
export const createBill = (input: BillInput) => api.post<{ id: string }>('/admin/bills', input)
export const generateRent = () =>
  api.post<{ generated: number; period: string }>('/admin/bills/generate-rent')
/** Also used to correct an already-recorded payment (method and/or date). */
export const markBillPaid = (id: string, method: string, paidOn?: string) =>
  api.post<{ id: string }>(`/admin/bills/${id}/mark-paid`, { method, paidOn })
/**
 * Reverse a recorded payment. The reason is required and kept on the bill's
 * audit trail.
 */
export const markBillUnpaid = (id: string, reason: string) =>
  api.post<{ id: string; status: string }>(`/admin/bills/${id}/mark-unpaid`, { reason })

export const updateBill = (
  id: string,
  input: {
    tenantId?: string
    type?: BillInput['type']
    period?: string
    amount?: number
    dueDate?: string
  }
) => api.patch<{ id: string }>(`/admin/bills/${id}`, input)
export const deleteBill = (id: string) => api.delete<void>(`/admin/bills/${id}`)
export const getPayments = () => api.get<PaymentRow[]>('/admin/payments')

/* Complaints */
export const getAdminComplaints = () => api.get<AdminComplaint[]>('/admin/complaints')
export const updateComplaint = (
  id: string,
  input: { status?: string; assignedTo?: string | null; resolutionNote?: string | null }
) => api.patch<{ id: string }>(`/admin/complaints/${id}`, input)

/* Notices */
export const getAdminNotices = () => api.get<AdminNotice[]>('/admin/notices')
export const createNotice = (input: NoticeInput) =>
  api.post<{ id: string }>('/admin/notices', input)
export const updateNotice = (id: string, input: Partial<NoticeInput>) =>
  api.patch<{ id: string }>(`/admin/notices/${id}`, input)
export const deleteNotice = (id: string) => api.delete<void>(`/admin/notices/${id}`)

/* Documents */
export interface DocumentUpload {
  title: string
  category: string
  fileName: string
  mimeType: string
  dataUrl: string
  sizeBytes: number
  audience: 'all' | 'tenant'
  tenantId?: string | null
}
export const getAdminDocuments = () => api.get<AdminDocument[]>('/admin/documents')
export const createDocument = (input: DocumentUpload) =>
  api.post<{ id: string }>('/admin/documents', input)
export const downloadAdminDocument = (id: string) =>
  api.get<{ fileName: string; mimeType: string; dataUrl: string }>(
    `/admin/documents/${id}/download`
  )
/** Metadata only — the uploaded file itself cannot be swapped. */
export const updateDocument = (
  id: string,
  input: Pick<DocumentUpload, 'title' | 'category' | 'audience' | 'tenantId'>
) => api.patch<{ id: string }>(`/admin/documents/${id}`, input)
export const deleteDocument = (id: string) => api.delete<void>(`/admin/documents/${id}`)

/* Collections (community/event contributions) */
export interface ParticipantPayload {
  userId?: string
  name?: string
  role: ContributionRole
  expectedAmount?: number
}
export interface CollectionCreateInput {
  title: string
  category: string
  description?: string
  dueDate?: string
  visibility: string
  participants: ParticipantPayload[]
}
export interface CollectionUpdateInput {
  title?: string
  category?: string
  description?: string
  dueDate?: string | null
  visibility?: string
  status?: string
}
export interface RecordEntryPayload {
  status?: 'pending' | 'paid'
  paidAmount?: number
  method?: string
  paidOn?: string
  note?: string
  expectedAmount?: number
}

export const getCollections = () => api.get<CollectionRow[]>('/admin/collections')
export const getCollection = (id: string) => api.get<CollectionDetail>(`/admin/collections/${id}`)
export const createCollection = (input: CollectionCreateInput) =>
  api.post<CollectionDetail>('/admin/collections', input)
export const updateCollection = (id: string, input: CollectionUpdateInput) =>
  api.patch<CollectionDetail>(`/admin/collections/${id}`, input)
export const deleteCollection = (id: string) => api.delete<void>(`/admin/collections/${id}`)
export const addCollectionEntry = (id: string, input: ParticipantPayload) =>
  api.post<CollectionDetail>(`/admin/collections/${id}/entries`, input)
export const updateCollectionEntry = (id: string, entryId: string, input: RecordEntryPayload) =>
  api.patch<CollectionDetail>(`/admin/collections/${id}/entries/${entryId}`, input)
export const deleteCollectionEntry = (id: string, entryId: string) =>
  api.delete<void>(`/admin/collections/${id}/entries/${entryId}`)

/* Staff */
export const getStaff = () => api.get<Staff[]>('/admin/staff')
export const createStaff = (input: StaffInput) => api.post<Staff>('/admin/staff', input)
export const updateStaff = (id: string, input: StaffInput) =>
  api.patch<Staff>(`/admin/staff/${id}`, input)
export const deleteStaff = (id: string) => api.delete<void>(`/admin/staff/${id}`)

/* Settings */
export const getSettings = () => api.get<Organization>('/admin/settings')
export const updateSettings = (input: SettingsInput) =>
  api.patch<Organization>('/admin/settings', {
    name: input.name,
    settings: {
      currency: input.currency,
      dueDayOfMonth: input.dueDayOfMonth,
      penaltyPerDay: input.penaltyPerDay,
      graceDays: input.graceDays,
      supportEmail: input.supportEmail,
      supportPhone: input.supportPhone,
      allowTenantSelfPayment: input.allowTenantSelfPayment,
      tenantPaymentMethods: input.tenantPaymentMethods,
    },
  })
