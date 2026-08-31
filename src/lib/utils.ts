import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

/** Merge Tailwind class names, resolving conflicts (later wins). */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Format a number as Indian Rupees (no decimals by default). */
export function formatCurrency(amount: number, opts?: Intl.NumberFormatOptions) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
    ...opts,
  }).format(amount)
}

/**
 * A per-unit rate, always with paise — "₹5.68", never "₹6".
 *
 * Amounts round to whole rupees for readability, but a rate is multiplied by
 * hundreds of units: showing ₹6 when the rate is ₹5.68 makes a bill line like
 * "227 units × ₹6 = ₹1,289" fail to multiply out.
 */
export function formatRate(amount: number) {
  return formatCurrency(amount, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

/** Format an ISO date string as e.g. "23 Jun 2026". */
export function formatDate(date: string | Date) {
  const d = typeof date === 'string' ? new Date(date) : date
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d)
}

/** Whole days from today until the given date (negative if in the past). */
export function daysUntil(date: string | Date) {
  const d = typeof date === 'string' ? new Date(date) : date
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  const target = new Date(d)
  target.setHours(0, 0, 0, 0)
  return Math.round((target.getTime() - start.getTime()) / 86_400_000)
}

/** Human relative phrasing for a due date, e.g. "in 3 days", "today", "2 days ago". */
export function relativeDueLabel(date: string | Date) {
  const days = daysUntil(date)
  if (days === 0) return 'Due today'
  if (days === 1) return 'Due tomorrow'
  if (days === -1) return '1 day overdue'
  if (days > 1) return `Due in ${days} days`
  return `${Math.abs(days)} days overdue`
}

/** Build initials from a name, e.g. "Aryan Mohapatra" -> "AM". */
export function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

/**
 * Compare labels the way people read them: "2" before "10", "A-2" before
 * "A-10". Used for unit numbers and meter serials.
 */
export function compareNatural(a: string, b: string): number {
  return (a ?? '').localeCompare(b ?? '', undefined, { numeric: true, sensitivity: 'base' })
}

/** "2h ago", "Yesterday", "3 Jun" — how recent an event was, in plain words. */
export function relativeTime(value: string | Date) {
  const then = new Date(value).getTime()
  if (Number.isNaN(then)) return ''
  const diffMs = Date.now() - then
  const future = diffMs < 0
  const minutes = Math.round(Math.abs(diffMs) / 60000)

  if (minutes < 1) return 'Just now'
  if (minutes < 60) return future ? `In ${minutes}m` : `${minutes}m ago`

  const hours = Math.round(minutes / 60)
  if (hours < 24) return future ? `In ${hours}h` : `${hours}h ago`

  const days = Math.round(hours / 24)
  if (days === 1) return future ? 'Tomorrow' : 'Yesterday'
  if (days < 7) return future ? `In ${days} days` : `${days} days ago`

  return formatDate(value)
}

/**
 * Text on its way into a jsPDF page, with glyphs the built-in fonts cannot
 * draw swapped for ones they can.
 *
 * jsPDF's standard fonts are WinAnsi-encoded and ₹ (U+20B9) is not in that
 * character set, so a rupee sign lands on the page as a stray superscript mark
 * — "₹12,200" prints as "¹2,200". Embedding a full Unicode font for one glyph
 * would add hundreds of kilobytes to the bundle, so amounts read as
 * "Rs. 12200" on paper instead.
 *
 * Only the glyphs are swapped. Commas are left alone, because this same
 * sanitiser runs over addresses and clause prose, where a comma is
 * punctuation rather than digit grouping.
 */
export function pdfText(text: string) {
  return text.replace(/\u20B9\s*/g, 'Rs. ').replace(/[\u00A0\u202F]/g, ' ')
}

/**
 * An amount for a PDF page: "Rs. 12200".
 *
 * Digit grouping is dropped at the formatting step rather than stripped from
 * the finished string, because a blanket comma strip would also flatten the
 * address and the clause prose the same document is built from.
 */
export function pdfCurrency(amount: number) {
  return pdfText(formatCurrency(amount, { useGrouping: false }))
}
