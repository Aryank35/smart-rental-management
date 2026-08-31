import { isoDate, type ExportColumn } from '@/lib/export'
import type {
  AdminComplaint,
  AdminDocument,
  AdminNotice,
  BillRow,
  PaymentRow,
  PropertyRow,
  Staff,
  TenantRow,
} from './types'

/**
 * How every owner-facing table leaves the app.
 *
 * Declared in one place rather than beside each screen, so a column added to a
 * table and a column added to its export stay one decision instead of two.
 * Money is exported as a bare number and dates as ISO — a spreadsheet can
 * format those, but it cannot un-format "₹12,000" or guess at "05/06/26".
 */

export const TENANT_COLUMNS: ExportColumn<TenantRow>[] = [
  { header: 'Name', value: (t) => t.name, width: 24 },
  { header: 'Reference name', value: (t) => t.referenceName, width: 20 },
  { header: 'Email', value: (t) => t.email, width: 28 },
  { header: 'Phone', value: (t) => t.phone },
  { header: 'Property', value: (t) => t.propertyName, width: 22 },
  { header: 'Unit', value: (t) => t.roomNumber },
  { header: 'Floor', value: (t) => t.floor, numeric: true },
  { header: 'Monthly rent', value: (t) => t.monthlyRent, numeric: true },
  { header: 'Outstanding', value: (t) => t.outstanding, numeric: true },
  { header: 'Occupancy', value: (t) => t.occupancy },
  { header: 'Status', value: (t) => t.status },
  { header: 'Moved in', value: (t) => isoDate(t.movedInAt) },
  { header: 'Agreement ends', value: (t) => isoDate(t.agreementEndsAt) },
]

export const BILL_COLUMNS: ExportColumn<BillRow>[] = [
  { header: 'Receipt no', value: (b) => b.receiptNo, width: 20 },
  { header: 'Tenant', value: (b) => b.tenantName, width: 24 },
  { header: 'Type', value: (b) => b.type },
  { header: 'Period', value: (b) => b.period },
  { header: 'Amount', value: (b) => b.amount, numeric: true },
  { header: 'Status', value: (b) => b.status },
  { header: 'Due date', value: (b) => isoDate(b.dueDate) },
  { header: 'Paid on', value: (b) => isoDate(b.paidOn) },
  { header: 'Method', value: (b) => b.method ?? '' },
  { header: 'Source', value: (b) => b.source ?? 'manual' },
]

export const PAYMENT_COLUMNS: ExportColumn<PaymentRow>[] = [
  { header: 'Receipt no', value: (p) => p.receiptNo, width: 20 },
  { header: 'Tenant', value: (p) => p.tenantName, width: 24 },
  { header: 'For', value: (p) => p.type },
  { header: 'Period', value: (p) => p.period },
  { header: 'Amount', value: (p) => p.amount, numeric: true },
  { header: 'Method', value: (p) => p.method ?? '' },
  { header: 'Paid on', value: (p) => isoDate(p.paidOn) },
]

export const PROPERTY_COLUMNS: ExportColumn<PropertyRow>[] = [
  { header: 'Property', value: (p) => p.name, width: 26 },
  { header: 'Type', value: (p) => p.type },
  { header: 'Address', value: (p) => p.addressLine, width: 32 },
  { header: 'City', value: (p) => p.city },
  { header: 'State', value: (p) => p.state },
  { header: 'Pincode', value: (p) => p.pincode },
  { header: 'Units', value: (p) => p.unitCount, numeric: true },
  { header: 'Occupied', value: (p) => p.occupiedCount, numeric: true },
  { header: 'Vacant', value: (p) => p.vacantCount, numeric: true },
  { header: 'Added', value: (p) => isoDate(p.createdAt) },
]

export const COMPLAINT_COLUMNS: ExportColumn<AdminComplaint>[] = [
  { header: 'Reference', value: (c) => c.referenceNo, width: 18 },
  { header: 'Tenant', value: (c) => c.tenantName, width: 22 },
  { header: 'Title', value: (c) => c.title, width: 30 },
  { header: 'Category', value: (c) => c.category },
  { header: 'Priority', value: (c) => c.priority },
  { header: 'Status', value: (c) => c.status },
  { header: 'Location', value: (c) => c.location },
  { header: 'Assigned to', value: (c) => c.assignedTo ?? '' },
  { header: 'Raised', value: (c) => isoDate(c.raisedAt) },
  { header: 'Resolved', value: (c) => isoDate(c.resolvedAt) },
  { header: 'Resolution', value: (c) => c.resolutionNote ?? '', width: 36 },
]

export const STAFF_COLUMNS: ExportColumn<Staff>[] = [
  { header: 'Name', value: (s) => s.name, width: 24 },
  { header: 'Profession', value: (s) => s.profession },
  { header: 'Phone', value: (s) => s.phone },
  { header: 'Email', value: (s) => s.email, width: 26 },
  { header: 'Address', value: (s) => s.address, width: 30 },
  { header: 'Status', value: (s) => s.status },
]

export const NOTICE_COLUMNS: ExportColumn<AdminNotice>[] = [
  { header: 'Title', value: (n) => n.title, width: 32 },
  { header: 'Category', value: (n) => n.category },
  { header: 'Date', value: (n) => isoDate(n.date) },
  { header: 'Read by', value: (n) => n.readCount, numeric: true },
  { header: 'Summary', value: (n) => n.excerpt, width: 44 },
]

export const DOCUMENT_COLUMNS: ExportColumn<AdminDocument>[] = [
  { header: 'Title', value: (d) => d.title, width: 30 },
  { header: 'Category', value: (d) => d.category },
  { header: 'Shared with', value: (d) => d.tenantName ?? 'Everyone', width: 22 },
  { header: 'File', value: (d) => d.fileName, width: 26 },
  { header: 'Size (KB)', value: (d) => Math.round(d.sizeBytes / 1024), numeric: true },
  { header: 'Uploaded', value: (d) => isoDate(d.createdAt) },
]
