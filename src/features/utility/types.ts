/** Utility billing — electricity sub-meters, water and common charges. */

export type ComponentMode = 'fixed' | 'metered' | 'none'
export type MeterKind = 'electricity' | 'water' | 'common'
export type MeterScope = 'main' | 'sub'
export type BillingMethod =
  | 'fixed'
  | 'submeter'
  | 'submeter-water-common'
  | 'submeter-fixed-water-common'
  | 'custom'

export interface UtilityConfig {
  id: string
  propertyId: string
  method: BillingMethod
  electricity: {
    mode: ComponentMode
    fixedAmount: number
    rateSource: 'derived' | 'manual'
    manualRate: number
  }
  water: { mode: ComponentMode; fixedAmount: number; allocation: 'equal' | 'submeter' }
  common: { mode: ComponentMode; fixedAmount: number }
  dueDayOfMonth: number
  updatedAt: string | null
}

export interface Meter {
  id: string
  propertyId: string
  kind: MeterKind
  scope: MeterScope
  label: string
  unitId: string | null
  unitLabel: string | null
  tenantName: string | null
  /** For sub-meters: the main connection feeding this meter, if tied to one. */
  parentMeterId: string | null
  initialReading: number
  initialReadingDate: string | null
  lastReading: number | null
  lastReadingDate: string | null
  /** What the next billing period starts from — carried forward automatically. */
  nextPreviousReading: number
  status: 'active' | 'inactive'
  notes: string
}

export interface BillingIssue {
  level: 'blocking' | 'warning'
  code: string
  message: string
  tenancyId?: string
}

/** One sub-meter's contribution to a charge. */
export interface MeterLine {
  meterId: string
  label: string
  /** The main connection whose rate priced this meter. */
  connection: string | null
  connectionId: string | null
  previousReading: number | null
  currentReading: number | null
  consumption: number | null
  rate: number | null
  amount: number
}

export interface BillLine {
  method: ComponentMode
  previousReading: number | null
  currentReading: number | null
  consumption: number | null
  rate?: number | null
  share?: number | null
  amount: number
  details: string
  /** Present when the charge came from sub-meters — one entry per meter. */
  meters?: MeterLine[]
}

export interface TenantPreview {
  tenancyId: string
  name: string
  roomNumber: string
  electricity: BillLine
  water: BillLine
  common: BillLine
  total: number
  incomplete: boolean
}

export interface RunTotals {
  electricity: number
  water: number
  common: number
  grand: number
  tenantCount: number
}

export interface ResolvedMain {
  meterId: string
  label: string
  previousReading: number | null
  currentReading: number | null
  units: number | null
  amount: number | null
  /** This connection's own rate per unit. */
  rate: number | null
  /** Units the sub-meters on this connection account for. */
  allocatedUnits: number | null
  /** What no sub-meter accounts for — common areas and line loss. */
  remainingUnits: number | null
}

export interface AllocationSummary {
  totalUnits: number | null
  allocatedUnits: number
  remainingUnits: number | null
  /** Sub-meter consumption not tied to any connection. */
  unattributedUnits: number
}

export interface RunPreview {
  /** Blended rate across every connection. */
  rate: number | null
  rateSource: 'derived' | 'manual' | null
  mainUnits: number | null
  mains: ResolvedMain[]
  waterMains: ResolvedMain[]
  commonMains: ResolvedMain[]
  waterTotal: number | null
  commonTotal: number | null
  electricityAllocation: AllocationSummary
  waterAllocation: AllocationSummary | null
  tenants: TenantPreview[]
  totals: RunTotals
  issues: BillingIssue[]
  canFinalize: boolean
}

export interface BillingRun {
  id: string
  propertyId: string
  propertyName: string
  period: string
  periodLabel: string
  status: 'draft' | 'finalized'
  dueDate: string
  config: {
    electricity: {
      mode: ComponentMode
      fixedAmount: number
      rateSource: 'derived' | 'manual'
      manualRate: number
    }
    water: { mode: ComponentMode; fixedAmount: number; allocation: 'equal' | 'submeter' }
    common: { mode: ComponentMode; fixedAmount: number }
  }
  /** Every main meter billed this period, across all three utilities. */
  mains: (ResolvedMain & { kind: MeterKind })[]
  electricity: {
    mainPreviousReading: number | null
    mainCurrentReading: number | null
    mainUnits: number | null
    mainAmount: number | null
    rate: number | null
  }
  water: {
    previousReading: number | null
    currentReading: number | null
    consumption: number | null
    totalAmount: number | null
  }
  common: {
    previousReading: number | null
    currentReading: number | null
    consumption: number | null
    totalAmount: number | null
  }
  totals: RunTotals
  audit: { action: string; byName: string; at: string | null; reason: string; details: string }[]
  finalizedAt: string | null
  createdAt: string | null
  billCount?: number
}

/** One sub-meter a tenant is responsible for, as the billing screen edits it. */
export interface RunTenantMeter {
  meterId: string
  label: string
  kind: 'electricity' | 'water'
  parentMeterId: string | null
  parentMeterLabel: string | null
  previousReading: number
  currentReading: number | null
  overrideReason: string
}

export interface RunTenantRow {
  tenancyId: string
  userId: string
  name: string
  roomNumber: string
  /** Every meter assigned to this tenant — they are billed for all of them. */
  meters: RunTenantMeter[]
}

export interface MainMeterRow {
  meterId: string
  label: string
  kind: MeterKind
  previousReading: number | null
  currentReading: number | null
  units: number | null
  amount: number | null
}

/** One provider connection as it stood when a bill was issued. */
export interface BillConnection {
  label: string
  previousReading: number | null
  currentReading: number | null
  units: number | null
  amount: number | null
  rate: number | null
}

/** The property-wide figures behind a bill — frozen when it was issued. */
export interface BillPropertyContext {
  electricity: {
    mainUnits: number | null
    mainAmount: number | null
    rate: number | null
    allocatedUnits: number | null
    remainingUnits: number | null
    connections: BillConnection[]
  }
  water: {
    totalAmount: number | null
    consumption: number | null
    allocatedUnits: number | null
    remainingUnits: number | null
    connections: BillConnection[]
  }
  common: {
    totalAmount: number | null
    consumption: number | null
    connections: BillConnection[]
  }
  tenantCount: number
}

export interface UtilityBillRecord {
  id: string
  runId: string
  tenancyId: string
  userId: string
  period: string
  periodLabel: string
  billNo: string
  dueDate: string
  tenantName: string
  roomNumber: string
  propertyName: string
  propertyAddress: string
  electricity: BillLine
  water: BillLine
  common: BillLine
  total: number
  /** Null on bills issued before this was recorded. */
  propertyContext: BillPropertyContext | null
  status: 'draft' | 'finalized'
  generatedByName: string
  generatedAt: string | null
  paid?: boolean
  payment?: {
    paid: boolean
    rows: { id: string; type: string; amount: number; paidOn: string | null; receiptNo: string }[]
  }
}

export interface BillingRunView {
  run: BillingRun
  /** A property can be fed by several connections, so each utility is a list. */
  mains: { electricity: MainMeterRow[]; water: MainMeterRow[]; common: MainMeterRow[] }
  tenants: RunTenantRow[]
  preview: RunPreview
  bills: UtilityBillRecord[]
}
