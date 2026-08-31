import type { Request, Response } from 'express'
import { Types } from 'mongoose'
import {
  EXPENSE_CATEGORIES,
  PlatformExpense,
  activeInMonth,
  monthlyCost,
  toPublicExpense,
} from '../models/PlatformExpense.js'
import { Invoice, effectiveInvoiceStatus } from '../models/Invoice.js'
import { Subscription, isLive, monthlyRecurring } from '../models/Subscription.js'
import { PlatformSettings, getPlatformSettings } from '../models/PlatformSettings.js'
import { AuditLog, recordAudit } from '../models/AuditLog.js'
import { User } from '../models/User.js'
import { HttpError } from '../utils/http.js'
import { expenseSchema, reasonSchema, updateExpenseSchema } from '../validation/platform.js'

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]

const oid = (value: string) => {
  if (!Types.ObjectId.isValid(value)) throw new HttpError(400, 'Invalid record id.')
  return new Types.ObjectId(value)
}

async function actor(req: Request) {
  const user = await User.findById(req.auth!.sub).select('name')
  return { id: req.auth!.sub, name: user?.name ?? 'Super admin' }
}

const parseDate = (value?: string | null) => (value ? new Date(value) : null)

/* ========================================================================== */
/*                                  overview                                  */
/* ========================================================================== */

/**
 * The software business, as a set of numbers.
 *
 * Revenue is taken from invoices actually collected rather than from what was
 * billed, because an invoice nobody paid is not income. The forward-looking
 * half — run-rate, burn, runway, projection — is built from the subscriptions
 * and recurring costs that are live right now.
 */
export async function getFinanceOverview(req: Request, res: Response) {
  const months = Math.min(Math.max(Number(req.query.months) || 12, 3), 24)

  const [invoices, expenses, subs, settings] = await Promise.all([
    Invoice.find(),
    PlatformExpense.find(),
    Subscription.find(),
    getPlatformSettings(),
  ])

  const now = new Date()
  const series: {
    month: string
    revenue: number
    billed: number
    costs: number
    profit: number
  }[] = []

  for (let i = months - 1; i >= 0; i--) {
    const start = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1)
    const within = (d?: Date | null) => !!d && new Date(d) >= start && new Date(d) < end

    const revenue = invoices
      .filter((inv) => inv.status === 'paid' && within(inv.paidAt))
      .reduce((sum, inv) => sum + inv.total, 0)

    const billed = invoices
      .filter((inv) => inv.status !== 'void' && within(inv.issuedAt))
      .reduce((sum, inv) => sum + inv.total, 0)

    // One-off costs land in the month they were incurred; recurring ones are
    // charged to every month they were live.
    const oneOff = expenses
      .filter((e) => e.cadence === 'once' && within(e.incurredAt))
      .reduce((sum, e) => sum + e.amount, 0)
    const recurring = expenses
      .filter((e) => activeInMonth(e, start, end))
      .reduce((sum, e) => sum + monthlyCost(e), 0)
    const costs = Math.round(oneOff + recurring)

    series.push({
      month: `${MONTHS[start.getMonth()]} ${String(start.getFullYear()).slice(2)}`,
      revenue,
      billed,
      costs,
      profit: revenue - costs,
    })
  }

  /* ------------------------------ run rates ------------------------------ */

  const liveSubs = subs.filter((s) => isLive(s.status) && s.status !== 'trialing')
  const mrr = liveSubs.reduce((sum, s) => sum + monthlyRecurring(s), 0)
  const committedTrialMrr = subs
    .filter((s) => s.status === 'trialing')
    .reduce((sum, s) => sum + monthlyRecurring(s), 0)

  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1)
  const burn = Math.round(
    expenses.filter((e) => activeInMonth(e, monthStart, monthEnd)).reduce((s, e) => s + monthlyCost(e), 0)
  )

  const netMonthly = mrr - burn
  const cashCollected = invoices
    .filter((i) => i.status === 'paid')
    .reduce((sum, i) => sum + i.total, 0)
  const totalSpent = expenses.reduce(
    (sum, e) => sum + (e.cadence === 'once' ? e.amount : 0),
    0
  )
  const recurringSpentToDate = series.reduce((sum, row) => sum + row.costs, 0)

  // Runway only means anything while losing money; when profitable it is
  // infinite, and reporting a number there would be actively misleading.
  const reserve = cashCollected - recurringSpentToDate - totalSpent
  const runwayMonths = netMonthly >= 0 ? null : Math.max(0, Math.floor(reserve / Math.abs(netMonthly)))

  /* ------------------------------ breakdown ------------------------------ */

  const byCategory = EXPENSE_CATEGORIES.map((category) => {
    const mine = expenses.filter((e) => e.category === category)
    return {
      category,
      monthly: Math.round(
        mine.filter((e) => activeInMonth(e, monthStart, monthEnd)).reduce((s, e) => s + monthlyCost(e), 0)
      ),
      oneOff: Math.round(mine.filter((e) => e.cadence === 'once').reduce((s, e) => s + e.amount, 0)),
      count: mine.length,
    }
  }).filter((c) => c.count > 0)

  /* ----------------------------- projection ------------------------------ */

  // Average month-on-month MRR growth over the window, applied forward. It is
  // a straight-line estimate and is labelled as one in the UI — anything more
  // elaborate would imply a confidence the data does not support.
  const growthSamples = series
    .slice(-6)
    .map((row, i, arr) => (i === 0 || arr[i - 1].revenue === 0 ? null : row.revenue / arr[i - 1].revenue - 1))
    .filter((g): g is number => g !== null && Number.isFinite(g))
  const avgGrowth = growthSamples.length
    ? growthSamples.reduce((a, b) => a + b, 0) / growthSamples.length
    : 0
  const cappedGrowth = Math.max(-0.5, Math.min(0.5, avgGrowth))

  const projection: { month: string; revenue: number; costs: number; profit: number }[] = []
  let projectedMrr = mrr
  for (let i = 1; i <= 6; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1)
    projectedMrr = Math.round(projectedMrr * (1 + cappedGrowth))
    projection.push({
      month: `${MONTHS[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`,
      revenue: projectedMrr,
      costs: burn,
      profit: projectedMrr - burn,
    })
  }

  const outstanding = invoices
    .filter((i) => ['due', 'overdue'].includes(effectiveInvoiceStatus(i)))
    .reduce((sum, i) => sum + i.total, 0)

  res.json({
    stats: {
      mrr,
      arr: mrr * 12,
      committedTrialMrr,
      burn,
      netMonthly,
      grossMargin: mrr > 0 ? Math.round(((mrr - burn) / mrr) * 100) : 0,
      cashCollected,
      outstanding,
      runwayMonths,
      customers: liveSubs.length,
      /** What one customer must cover for the business to break even. */
      breakEvenCustomers:
        liveSubs.length > 0 && mrr > 0 ? Math.ceil(burn / (mrr / liveSubs.length)) : 0,
      projectedGrowth: Math.round(cappedGrowth * 1000) / 10,
    },
    series,
    projection,
    byCategory,
    currency: settings.currency ?? 'INR',
  })
}

/* ========================================================================== */
/*                                  expenses                                  */
/* ========================================================================== */

export async function listExpenses(_req: Request, res: Response) {
  const expenses = await PlatformExpense.find().sort({ active: -1, incurredAt: -1 })
  res.json({
    expenses: expenses.map(toPublicExpense),
    categories: EXPENSE_CATEGORIES,
  })
}

export async function createExpense(req: Request, res: Response) {
  const input = expenseSchema.parse(req.body)
  const who = await actor(req)

  const expense = await PlatformExpense.create({
    ...input,
    incurredAt: parseDate(input.incurredAt) ?? new Date(),
    startsOn: parseDate(input.startsOn) ?? new Date(),
    endsOn: parseDate(input.endsOn),
    audit: [{ action: 'created', at: new Date(), byName: who.name, details: 'Added' }],
  })

  await recordAudit({
    actor: who.id,
    actorName: who.name,
    action: 'expense.create',
    targetType: 'expense',
    targetId: expense._id.toString(),
    targetLabel: expense.label,
    summary: `Added cost "${expense.label}" at ${expense.amount}/${expense.cadence}`,
  })
  res.status(201).json({ expense: toPublicExpense(expense) })
}

export async function updateExpense(req: Request, res: Response) {
  const input = updateExpenseSchema.parse(req.body)
  const expense = await PlatformExpense.findById(oid(req.params.id))
  if (!expense) throw new HttpError(404, 'Cost not found.')

  const changes: string[] = []
  if (input.amount !== undefined && input.amount !== expense.amount) {
    changes.push(`amount ${expense.amount} -> ${input.amount}`)
  }
  if (input.cadence && input.cadence !== expense.cadence) {
    changes.push(`cadence ${expense.cadence} -> ${input.cadence}`)
  }

  if (input.label !== undefined) expense.label = input.label
  if (input.category !== undefined) expense.category = input.category
  if (input.vendor !== undefined) expense.vendor = input.vendor
  if (input.amount !== undefined) expense.amount = input.amount
  if (input.cadence !== undefined) expense.cadence = input.cadence
  // incurredAt and startsOn always hold a date; only endsOn is nullable.
  if (input.incurredAt) expense.incurredAt = new Date(input.incurredAt)
  if (input.startsOn) expense.startsOn = new Date(input.startsOn)
  if (input.endsOn !== undefined) expense.endsOn = parseDate(input.endsOn)
  if (input.active !== undefined) expense.active = input.active
  if (input.notes !== undefined) expense.notes = input.notes

  const who = await actor(req)
  expense.audit.push({
    action: 'edited',
    at: new Date(),
    byName: who.name,
    reason: input.reason ?? '',
    details: changes.join(', ') || 'Details updated',
  })
  await expense.save()

  await recordAudit({
    actor: who.id,
    actorName: who.name,
    action: 'expense.update',
    targetType: 'expense',
    targetId: expense._id.toString(),
    targetLabel: expense.label,
    summary: `Edited cost "${expense.label}"${changes.length ? ` — ${changes.join(', ')}` : ''}`,
  })
  res.json({ expense: toPublicExpense(expense) })
}

export async function deleteExpense(req: Request, res: Response) {
  const { reason } = reasonSchema.parse(req.body)
  const expense = await PlatformExpense.findById(oid(req.params.id))
  if (!expense) throw new HttpError(404, 'Cost not found.')

  const label = expense.label
  await expense.deleteOne()

  const who = await actor(req)
  await recordAudit({
    actor: who.id,
    actorName: who.name,
    action: 'expense.delete',
    targetType: 'expense',
    targetId: req.params.id,
    targetLabel: label,
    summary: `Deleted cost "${label}" — ${reason}`,
    meta: { reason },
  })
  res.json({ ok: true })
}

/* ========================================================================== */
/*                                  cleanup                                   */
/* ========================================================================== */

/** Prune the platform activity log. Old entries, with a reason for the prune. */
export async function pruneAudit(req: Request, res: Response) {
  const { reason } = reasonSchema.parse(req.body)
  const beforeDays = Math.max(30, Number(req.body?.beforeDays) || 365)
  const cutoff = new Date(Date.now() - beforeDays * 86_400_000)

  const result = await AuditLog.deleteMany({ at: { $lt: cutoff } })
  const who = await actor(req)
  await recordAudit({
    actor: who.id,
    actorName: who.name,
    action: 'audit.prune',
    targetType: 'platform',
    summary: `Pruned ${result.deletedCount} log entries older than ${beforeDays} days — ${reason}`,
    meta: { reason, beforeDays, removed: result.deletedCount },
  })
  res.json({ ok: true, removed: result.deletedCount })
}

/** Reset the storefront copy back to the shipped defaults. */
export async function resetLanding(req: Request, res: Response) {
  const { reason } = reasonSchema.parse(req.body)
  await PlatformSettings.updateOne({ key: 'default' }, { $unset: { landing: '' } })
  const settings = await getPlatformSettings()

  const who = await actor(req)
  await recordAudit({
    actor: who.id,
    actorName: who.name,
    action: 'settings.reset-landing',
    targetType: 'platform',
    summary: `Reset the storefront copy to defaults — ${reason}`,
  })
  res.json({ ok: true, settings: settings.landing })
}
