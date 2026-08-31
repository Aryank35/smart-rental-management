export type AgreementStatus =
  | 'draft'
  | 'sent'
  | 'signed'
  | 'active'
  | 'expired'
  | 'terminated'
  | 'declined'

export interface AgreementTerms {
  monthlyRent: number
  securityDeposit: number
  startDate: string | null
  endDate: string | null
  dueDayOfMonth: number
  noticePeriodDays: number
  lockInMonths: number
  escalationPercent: number
  maintenanceIncluded: boolean
  electricityBorneBy: 'tenant' | 'owner'
  permittedUse: string
}

export interface AgreementClause {
  heading: string
  body: string
}

export interface AgreementSignature {
  name: string
  signedAt: string | null
}

export interface AgreementAuditEntry {
  action: string
  at: string | null
  byName: string
  reason: string
  details: string
}

export interface Agreement {
  id: string
  reference: string
  title: string
  orgId: string
  tenantId: string
  tenantName: string
  tenantEmail: string
  tenantPhone: string
  landlordName: string
  landlordBusiness: string
  propertyName: string
  unitLabel: string
  address: string
  terms: AgreementTerms
  clauses: AgreementClause[]
  /** Derived — an active agreement past its end date reads as expired. */
  status: AgreementStatus
  /** What is actually stored, before that derivation. */
  rawStatus: AgreementStatus
  ownerSignature: AgreementSignature
  tenantSignature: AgreementSignature
  sentAt: string | null
  signedAt: string | null
  terminatedAt: string | null
  terminationReason: string
  declineReason: string
  notes: string
  createdAt: string
  audit: AgreementAuditEntry[]
}

/** A tenancy that could be sent an agreement, with its terms pre-filled. */
export interface AgreementTarget {
  tenancyId: string
  tenantId: string
  tenantName: string
  tenantEmail: string
  tenantPhone: string
  propertyName: string
  unitLabel: string
  monthlyRent: number
  securityDeposit: number
  dueDayOfMonth: number
  startDate: string | null
  endDate: string | null
  hasLiveAgreement: boolean
}

export interface AgreementInput {
  tenancyId?: string
  title?: string
  monthlyRent?: number
  securityDeposit?: number
  startDate?: string | null
  endDate?: string | null
  dueDayOfMonth?: number
  noticePeriodDays?: number
  lockInMonths?: number
  escalationPercent?: number
  maintenanceIncluded?: boolean
  electricityBorneBy?: 'tenant' | 'owner'
  permittedUse?: string
  clauses?: AgreementClause[]
  notes?: string
  reason?: string
}
