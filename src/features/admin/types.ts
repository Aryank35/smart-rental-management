import type { PaymentMethod, PaymentStatus } from '@/features/tenant/types'

export type PropertyType = 'apartment' | 'independent-house' | 'pg' | 'commercial'
export type UnitStatus = 'vacant' | 'occupied' | 'maintenance'
export type BillType = 'rent' | 'electricity' | 'water' | 'common' | 'penalty'
export type NoticeCategory = 'maintenance' | 'rent' | 'community' | 'emergency'
export type ComplaintStatus = 'open' | 'in-progress' | 'resolved' | 'closed'
export type ComplaintPriority = 'low' | 'medium' | 'high' | 'urgent'
export type DocumentCategory = 'agreement' | 'receipt' | 'id-proof' | 'notice' | 'other'

export interface OrgSettings {
  currency: string
  dueDayOfMonth: number
  penaltyPerDay: number
  graceDays: number
  supportEmail: string
  supportPhone: string
  allowTenantSelfPayment: boolean
  tenantPaymentMethods: string[]
}

export interface Organization {
  id: string
  name: string
  settings: OrgSettings
}

export interface AdminDashboard {
  org: Organization | null
  stats: {
    properties: number
    units: number
    occupied: number
    vacant: number
    maintenance: number
    occupancyRate: number
    tenants: number
    collectedThisMonth: number
    totalOutstanding: number
    overdueAmount: number
    openComplaints: number
  }
  revenueByMonth: { month: string; amount: number }[]
  recentPayments: {
    id: string
    tenantName: string
    type: BillType
    period: string
    amount: number
    method: PaymentMethod
    paidOn: string
  }[]
}

export interface PropertyRow {
  id: string
  name: string
  type: PropertyType
  addressLine: string
  city: string
  state: string
  pincode: string
  notes: string
  unitCount: number
  occupiedCount: number
  vacantCount: number
  createdAt: string
}

export type Furnishing = 'unfurnished' | 'semi-furnished' | 'fully-furnished'

export interface UnitRow {
  id: string
  label: string
  floor: number
  bedrooms: number
  bathrooms: number
  sizeSqft: number
  rentAmount: number
  depositAmount: number
  furnished: Furnishing
  amenities: string[]
  status: UnitStatus
  tenantName: string | null
  tenancyId: string | null
}

export interface PropertyDetail {
  id: string
  name: string
  type: PropertyType
  addressLine: string
  city: string
  state: string
  pincode: string
  notes: string
  units: UnitRow[]
}

export interface TenantRow {
  id: string
  userId: string
  name: string
  /** The owner's private nickname for them. Never shown to the tenant. */
  referenceName: string
  email: string
  phone: string
  status: 'active' | 'inactive'
  propertyName: string
  roomNumber: string
  floor: number
  monthlyRent: number
  occupancy: 'active' | 'notice-period' | 'vacated'
  movedInAt: string
  agreementEndsAt: string
  outstanding: number
}

export interface TenantDetail {
  id: string
  userId: string
  name: string
  /** The owner's private nickname for them. Never shown to the tenant. */
  referenceName: string
  email: string
  phone: string
  status: 'active' | 'inactive'
  occupation: string | null
  emergencyContact: { name: string; phone: string; relation?: string } | null
  unitId: string | null
  propertyName: string
  roomNumber: string
  floor: number
  occupancy: string
  monthlyRent: number
  securityDeposit: number
  movedInAt: string
  agreementEndsAt: string
  offboardReason: string | null
  offboardedAt: string | null
  furnished: Furnishing
  amenities: string[]
  /** Electricity sub-meter on their unit, if one is fitted. */
  meter: {
    id: string
    label: string
    initialReading: number
    lastReading: number | null
    nextPreviousReading: number
  } | null
  /** Aadhaar / ID proofs on file. Empty is a valid state. */
  identityDocuments: { id: string; title: string; fileName: string; uploadedAt: string }[]
  utilityBills: { id: string; period: string; periodLabel: string; total: number; billNo: string }[]
  deposit: {
    amount: number
    settled: boolean
    deducted: number
    deductionNote: string
    refunded: number | null
  }
  bills: {
    id: string
    type: BillType
    period: string
    amount: number
    dueDate: string
    paidOn: string | null
    method: PaymentMethod | null
    status: PaymentStatus
    receiptNo: string
  }[]
  complaints: {
    id: string
    title: string
    category: string
    priority: ComplaintPriority
    status: ComplaintStatus
    referenceNo: string
    raisedAt: string
  }[]
}

export interface TenantOption {
  userId: string
  name: string
  referenceName: string
  roomNumber: string
  propertyName: string
  monthlyRent: number
}

export interface VacantUnit {
  id: string
  label: string
  floor: number
  propertyName: string
  rentAmount: number
  depositAmount: number
}

/** The latest payment correction on a bill. */
export interface BillAudit {
  action: string
  at: string | null
  byName: string
  reason: string
  details: string
}

export interface BillRow {
  id: string
  tenantId: string
  tenantName: string
  type: BillType
  period: string
  amount: number
  dueDate: string
  paidOn: string | null
  method: PaymentMethod | null
  status: PaymentStatus
  receiptNo: string
  /** 'utility' rows belong to a finalized billing run and are read-only here. */
  source?: 'manual' | 'utility'
  lastAudit?: BillAudit | null
}

export interface PaymentRow {
  id: string
  tenantName: string
  type: BillType
  period: string
  amount: number
  method: PaymentMethod
  paidOn: string
  receiptNo: string
  lastAudit?: BillAudit | null
}

export interface AdminComplaint {
  id: string
  tenantName: string
  title: string
  category: string
  priority: ComplaintPriority
  status: ComplaintStatus
  description: string
  location: string
  referenceNo: string
  raisedAt: string
  updatedAt: string
  resolvedAt: string | null
  assignedTo: string | null
  resolutionNote: string | null
}

export interface AdminNotice {
  id: string
  title: string
  category: NoticeCategory
  date: string
  excerpt: string
  body: string
  readCount: number
}

export type StaffProfession =
  | 'manager'
  | 'caretaker'
  | 'plumber'
  | 'electrician'
  | 'cleaner'
  | 'security'
  | 'gardener'
  | 'accountant'
  | 'other'

export interface Staff {
  id: string
  name: string
  phone: string
  email: string
  address: string
  profession: StaffProfession
  availabilityDays: string[]
  availableFrom: string
  availableTo: string
  notes: string
  status: 'active' | 'inactive'
}

export interface AdminDocument {
  id: string
  title: string
  category: DocumentCategory
  fileName: string
  mimeType: string
  sizeBytes: number
  audience: 'all' | 'tenant'
  tenantId: string | null
  tenantName: string | null
  createdAt: string
}

/* ----------------------------- Collections ------------------------------ */

export type CollectionCategory =
  | 'festival'
  | 'puja'
  | 'party'
  | 'purchase'
  | 'maintenance'
  | 'welfare'
  | 'other'
export type CollectionStatus = 'open' | 'closed' | 'cancelled'
export type CollectionVisibility = 'summary' | 'full'
export type ContributionRole = 'owner' | 'tenant' | 'guest'
export type ContributionStatus = 'pending' | 'paid'

export interface ContributionEntry {
  id: string
  userId: string | null
  name: string
  role: ContributionRole
  /** Amount requested; 0 means "any amount". */
  expectedAmount: number
  paidAmount: number
  status: ContributionStatus
  method: PaymentMethod | null
  paidOn: string | null
  note: string
}

export interface CollectionRow {
  id: string
  title: string
  category: CollectionCategory
  description: string
  dueDate: string | null
  status: CollectionStatus
  visibility: CollectionVisibility
  participantCount: number
  paidCount: number
  expectedTotal: number
  collectedTotal: number
  createdAt: string
}

export interface CollectionDetail extends CollectionRow {
  entries: ContributionEntry[]
}
