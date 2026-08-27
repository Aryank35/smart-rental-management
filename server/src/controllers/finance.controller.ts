import type { Request, Response } from 'express'
import { Types } from 'mongoose'
import { Debt, debtStatusFor, type DebtDoc } from '../models/Debt.js'
import { FinanceCategory, type FinanceCategoryDoc } from '../models/FinanceCategory.js'
import { FinanceTransaction, type FinanceTransactionDoc } from '../models/FinanceTransaction.js'
import { PlannedExpense, type PlannedExpenseDoc } from '../models/PlannedExpense.js'
import { Pot, type PotDoc } from '../models/Pot.js'
import { Property } from '../models/Property.js'
import { User } from '../models/User.js'
import {
  allocationBreakdown,
  canRemovePot,
  expensesByCategory,
  financeAlerts,
  houseSummary,
  incomeByCategory,
  monthKey,
  monthlySeries,
  monthlyStatement,
  potBalances,
  recentMonths,
  reconcile,
  round2,
  runningBalances,
  validateMovement,
  type LedgerRow,
  type PotRow,
} from '../services/finance-ledger.js'
import {
  createSuggestedPots,
  ensureFinanceSetup,
  syncFinance,
} from '../services/finance-sync.js'
import { HttpError } from '../utils/http.js'
import {
  allocateSchema,
  createCategorySchema,
  createDebtSchema,
  createExpenseSchema,
  createIncomeSchema,
  createPlannedSchema,
  createPotSchema,
  createWithdrawalSchema,
  openingBalanceSchema,
  overviewQuerySchema,
  reportQuerySchema,
  settleDebtSchema,
  transactionQuerySchema,
  updateCategorySchema,
  updateDebtSchema,
  updatePlannedSchema,
  updatePotSchema,
  updateTransactionSchema,
  voidTransactionSchema,
} from '../validation/finance.js'

/**
 * House money: pots, the ledger, debts and plans.
 *
 * The controller's whole job is to load records, hand them to the calculation
 * engine, and write back what the owner asked for. Not one figure is worked out
 * here — every balance, total and warning comes from services/finance-ledger,
 * which is pure and tested. That is what keeps the numbers reconciling.
 */

/* -------------------------------- helpers --------------------------------- */

function orgId(req: Request): Types.ObjectId {
  const org = req.auth?.org
  if (!org) throw new HttpError(401, 'No organization on this session. Please sign in again.')
  return new Types.ObjectId(org)
}

async function actorName(req: Request) {
  const user = await User.findById(req.auth!.sub).select('name')
  return user?.name ?? ''
}

const id = (value: Types.ObjectId | null | undefined) => (value ? value.toString() : null)
const toObjectId = (value?: string | null) => (value ? new Types.ObjectId(value) : null)

/** Every live movement in the org, in the shape the engine expects. */
async function loadLedgerRows(org: Types.ObjectId): Promise<LedgerRow[]> {
  const rows = await FinanceTransaction.find({ org, status: 'active' })
    .select('type amount date fromPot toPot category scope tenant status')
    .sort({ date: 1 })
    .lean()

  return rows.map((row) => ({
    id: row._id.toString(),
    type: row.type,
    amount: row.amount,
    date: new Date(row.date),
    fromPot: id(row.fromPot),
    toPot: id(row.toPot),
    categoryId: id(row.category),
    scope: row.scope,
    tenantId: id(row.tenant),
    status: row.status,
  }))
}

const potRowOf = (pot: PotDoc): PotRow => ({
  id: pot._id.toString(),
  name: pot.name,
  type: pot.type,
  status: pot.status,
  targetAmount: pot.targetAmount ?? 0,
})

/**
 * Pots and ledger together — almost every endpoint needs both, because a pot
 * without the ledger has no balance.
 */
async function loadFinance(org: Types.ObjectId) {
  const [pots, rows] = await Promise.all([
    Pot.find({ org }).sort({ sortOrder: 1, createdAt: 1 }),
    loadLedgerRows(org),
  ])
  const potRows = pots.map(potRowOf)
  return { pots, potRows, rows, balances: potBalances(potRows, rows) }
}

/** The Main Pot, created on demand — it must always exist. */
async function mainPotOrThrow(org: Types.ObjectId, userId?: string) {
  const main = await ensureFinanceSetup(org, userId)
  if (!main) throw new HttpError(500, 'Could not open the Main House Pot.')
  return main
}

function potJson(pot: PotDoc, balance?: { allocated: number; spent: number; available: number; received: number }) {
  const allocated = round2((balance?.allocated ?? 0) + (balance?.received ?? 0))
  const spent = balance?.spent ?? 0
  const available = balance?.available ?? 0
  const target = pot.targetAmount ?? 0
  return {
    id: pot._id.toString(),
    name: pot.name,
    description: pot.description ?? '',
    type: pot.type,
    propertyId: id(pot.property),
    categoryId: id(pot.category),
    /** Everything ever put into this pot, however it arrived. */
    allocated,
    spent: round2(spent),
    available: round2(available),
    targetAmount: target,
    /** How far a savings pot has come, 0-100. */
    targetProgress: target > 0 ? Math.min(round2((available / target) * 100), 100) : null,
    /** How much of what was put in has been used, 0-100+. */
    spendProgress: allocated > 0 ? round2((spent / allocated) * 100) : 0,
    overspent: available < 0,
    targetDate: pot.targetDate ? pot.targetDate.toISOString() : null,
    icon: pot.icon ?? 'Wallet',
    color: pot.color ?? 'primary',
    status: pot.status,
    isSystemPot: !!pot.isSystemPot,
    sortOrder: pot.sortOrder ?? 0,
  }
}

/** Names for the ids on a transaction, so the ledger reads in plain words. */
async function buildLabelMaps(org: Types.ObjectId) {
  const [pots, categories, tenants, properties] = await Promise.all([
    Pot.find({ org }).select('name'),
    FinanceCategory.find({ org }).select('name kind'),
    User.find({ org, role: 'tenant' }).select('name'),
    Property.find({ org }).select('name'),
  ])
  return {
    potNames: new Map(pots.map((p) => [p._id.toString(), p.name])),
    categoryNames: new Map(categories.map((c) => [c._id.toString(), c.name])),
    tenantNames: new Map(tenants.map((t) => [t._id.toString(), t.name])),
    propertyNames: new Map(properties.map((p) => [p._id.toString(), p.name])),
  }
}

type LabelMaps = Awaited<ReturnType<typeof buildLabelMaps>>

function transactionJson(row: FinanceTransactionDoc, labels: LabelMaps, runningBalance?: number | null) {
  const fromPot = id(row.fromPot)
  const toPot = id(row.toPot)
  // Money in when it landed somewhere and came from outside; out when it left.
  const direction = toPot && !fromPot ? 'in' : fromPot && !toPot ? 'out' : 'internal'
  const last = row.audit?.[row.audit.length - 1]

  return {
    id: row._id.toString(),
    type: row.type,
    direction,
    amount: row.amount,
    date: row.date.toISOString(),
    fromPotId: fromPot,
    fromPotName: fromPot ? (labels.potNames.get(fromPot) ?? 'Removed pot') : null,
    toPotId: toPot,
    toPotName: toPot ? (labels.potNames.get(toPot) ?? 'Removed pot') : null,
    categoryId: id(row.category),
    categoryName: row.category ? (labels.categoryNames.get(row.category.toString()) ?? '') : '',
    scope: row.scope,
    tenantId: id(row.tenant),
    tenantName: row.tenant ? (labels.tenantNames.get(row.tenant.toString()) ?? 'Tenant') : null,
    propertyId: id(row.property),
    propertyName: row.property ? (labels.propertyNames.get(row.property.toString()) ?? '') : null,
    paymentMethod: row.paymentMethod ?? 'Cash',
    description: row.description ?? '',
    referenceType: row.referenceType ?? 'manual',
    referenceId: row.referenceId ?? null,
    /** Synced rows are corrected where they came from, not here. */
    editable: (row.referenceType ?? 'manual') === 'manual' && row.status === 'active',
    recoverable: !!row.recoverable,
    debtId: id(row.debt),
    receiptUrl: row.receiptUrl ?? '',
    status: row.status,
    voidedAt: row.voidedAt ? row.voidedAt.toISOString() : null,
    voidReason: row.voidReason ?? '',
    lastAudit: last
      ? {
          action: last.action,
          at: last.at ? new Date(last.at).toISOString() : null,
          byName: last.byName ?? '',
          reason: last.reason ?? '',
          details: last.details ?? '',
        }
      : null,
    runningBalance: runningBalance ?? null,
  }
}

function categoryJson(category: FinanceCategoryDoc) {
  return {
    id: category._id.toString(),
    name: category.name,
    kind: category.kind,
    key: category.key ?? '',
    icon: category.icon ?? 'Tag',
    isSystem: !!category.isSystem,
    status: category.status,
  }
}

function debtJson(debt: DebtDoc, labels?: LabelMaps) {
  const outstanding = round2(Math.max(debt.amount - (debt.settledAmount ?? 0), 0))
  return {
    id: debt._id.toString(),
    direction: debt.direction,
    tenantId: id(debt.tenant),
    partyName: debt.partyName,
    amount: debt.amount,
    settledAmount: round2(debt.settledAmount ?? 0),
    outstanding,
    categoryId: id(debt.category),
    categoryName:
      debt.category && labels ? (labels.categoryNames.get(debt.category.toString()) ?? '') : '',
    propertyId: id(debt.property),
    description: debt.description ?? '',
    dueDate: debt.dueDate ? debt.dueDate.toISOString() : null,
    status: debt.status,
    sourceTransactionId: id(debt.sourceTransaction),
    settlements: (debt.settlements ?? []).map((s) => ({
      id: (s as { _id?: Types.ObjectId })._id?.toString() ?? '',
      amount: s.amount,
      date: s.date ? new Date(s.date).toISOString() : null,
      paymentMethod: s.paymentMethod ?? 'Cash',
      note: s.note ?? '',
    })),
    createdAt: debt.createdAt?.toISOString() ?? null,
  }
}

function plannedJson(plan: PlannedExpenseDoc, labels?: LabelMaps) {
  return {
    id: plan._id.toString(),
    name: plan.name,
    description: plan.description ?? '',
    expectedAmount: plan.expectedAmount,
    dueMonth: plan.dueMonth,
    potId: id(plan.pot),
    potName: plan.pot && labels ? (labels.potNames.get(plan.pot.toString()) ?? '') : '',
    categoryId: id(plan.category),
    categoryName:
      plan.category && labels ? (labels.categoryNames.get(plan.category.toString()) ?? '') : '',
    propertyId: id(plan.property),
    recurrence: plan.recurrence,
    status: plan.status,
    recordedTransactionId: id(plan.recordedTransaction),
    recordedAt: plan.recordedAt ? plan.recordedAt.toISOString() : null,
  }
}

/** Receivable and payable totals, for the dashboard and the alerts. */
async function debtTotals(org: Types.ObjectId) {
  const open = await Debt.find({ org, status: { $in: ['pending', 'partial'] } }).select(
    'direction amount settledAmount'
  )
  let receivable = 0
  let payable = 0
  for (const debt of open) {
    const outstanding = Math.max(debt.amount - (debt.settledAmount ?? 0), 0)
    if (debt.direction === 'receivable') receivable += outstanding
    else payable += outstanding
  }
  return { receivable: round2(receivable), payable: round2(payable) }
}

/* ================================ overview ================================ */

/**
 * Everything the Finance home screen shows: what the house holds, where it
 * sits, how this month went, and anything worth a warning.
 */
export async function getFinanceOverview(req: Request, res: Response) {
  const org = orgId(req)
  const query = overviewQuerySchema.parse(req.query)

  // Pull in rent and utility figures the app already knows about, so the owner
  // never types the same money twice.
  await syncFinance(org, req.auth!.sub)

  const { pots, potRows, rows, balances } = await loadFinance(org)
  const month = query.month ?? monthKey(new Date())

  const [totals, planned, labels] = await Promise.all([
    debtTotals(org),
    PlannedExpense.find({ org, status: 'planned' }).sort({ dueMonth: 1 }).limit(10),
    buildLabelMaps(org),
  ])

  const upcoming = planned.map((p) => ({
    name: p.name,
    expectedAmount: p.expectedAmount,
    dueMonth: p.dueMonth,
  }))

  const recent = await FinanceTransaction.find({ org, status: 'active' })
    .sort({ date: -1, _id: -1 })
    .limit(8)

  const summary = houseSummary(potRows, rows)
  const statement = monthlyStatement(rows, month)

  res.json({
    month,
    summary: {
      ...summary,
      receivable: totals.receivable,
      payable: totals.payable,
    },
    thisMonth: statement,
    pots: pots.map((pot) => potJson(pot, balances.get(pot._id.toString()))),
    allocation: allocationBreakdown(potRows, rows),
    alerts: financeAlerts({
      pots: potRows,
      rows,
      receivable: totals.receivable,
      payable: totals.payable,
      upcomingPlanned: upcoming,
    }),
    upcomingPlanned: planned.map((p) => plannedJson(p, labels)),
    recentTransactions: recent.map((row) => transactionJson(row, labels)),
    /** The self-check: total cash must equal what the pots say they hold. */
    reconciliation: reconcile(potRows, rows),
    /** True before the owner has set anything up, so the UI can offer to. */
    needsSetup: pots.length <= 1 && rows.length === 0,
  })
}

/* ================================== pots ================================== */

export async function listPots(req: Request, res: Response) {
  const org = orgId(req)
  await ensureFinanceSetup(org, req.auth!.sub)
  const { pots, balances } = await loadFinance(org)
  res.json(pots.map((pot) => potJson(pot, balances.get(pot._id.toString()))))
}

/** One pot with its own movement history — where its money came from and went. */
export async function getPot(req: Request, res: Response) {
  const org = orgId(req)
  const pot = await Pot.findOne({ _id: req.params.id, org })
  if (!pot) throw new HttpError(404, 'Pot not found.')

  const { potRows, rows, balances } = await loadFinance(org)
  const [history, labels] = await Promise.all([
    FinanceTransaction.find({
      org,
      $or: [{ fromPot: pot._id }, { toPot: pot._id }],
    })
      .sort({ date: -1, _id: -1 })
      .limit(100),
    buildLabelMaps(org),
  ])

  res.json({
    ...potJson(pot, balances.get(pot._id.toString())),
    share: allocationBreakdown(potRows, rows).find((s) => s.potId === pot._id.toString())?.share ?? 0,
    transactions: history.map((row) => transactionJson(row, labels)),
  })
}

export async function createPot(req: Request, res: Response) {
  const org = orgId(req)
  const input = createPotSchema.parse(req.body)
  const main = await mainPotOrThrow(org, req.auth!.sub)

  const clash = await Pot.findOne({
    org,
    name: new RegExp(`^${input.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
    status: { $ne: 'archived' },
  })
  if (clash) throw new HttpError(409, `You already have a pot called "${clash.name}".`)

  const last = await Pot.findOne({ org }).sort({ sortOrder: -1 }).select('sortOrder')

  const pot = await Pot.create({
    org,
    property: toObjectId(input.propertyId),
    name: input.name,
    description: input.description,
    type: input.type,
    category: toObjectId(input.categoryId),
    targetAmount: input.targetAmount,
    targetDate: input.targetDate ?? null,
    icon: input.icon,
    color: input.color,
    sortOrder: (last?.sortOrder ?? 0) + 1,
    createdBy: new Types.ObjectId(req.auth!.sub),
  })

  // An opening allocation is a real transfer out of the Main Pot, not a
  // starting balance typed onto the pot — otherwise the money would appear
  // from nowhere and the reconciliation would break.
  if (input.initialAllocation > 0) {
    const { potRows, rows } = await loadFinance(org)
    const mainAvailable = potBalances(potRows, rows).get(main._id.toString())?.available ?? 0
    const check = validateMovement({
      amount: input.initialAllocation,
      fromPot: main._id.toString(),
      toPot: pot._id.toString(),
      fromAvailable: mainAvailable,
    })
    if (!check.ok) {
      await pot.deleteOne()
      throw new HttpError(400, check.reason)
    }
    await FinanceTransaction.create({
      org,
      type: 'transfer',
      amount: input.initialAllocation,
      date: new Date(),
      fromPot: main._id,
      toPot: pot._id,
      description: `Opening allocation to ${pot.name}`,
      createdBy: new Types.ObjectId(req.auth!.sub),
      audit: [{ action: 'created', at: new Date(), byName: await actorName(req) }],
    })
  }

  const { balances } = await loadFinance(org)
  res.status(201).json(potJson(pot, balances.get(pot._id.toString())))
}

export async function updatePot(req: Request, res: Response) {
  const org = orgId(req)
  const input = updatePotSchema.parse(req.body)
  const pot = await Pot.findOne({ _id: req.params.id, org })
  if (!pot) throw new HttpError(404, 'Pot not found.')

  if (pot.type === 'main') {
    // The Main Pot may be dressed up, but it stays the Main Pot and stays open.
    // `updatePotSchema` cannot even express 'main', so any type sent here is a
    // request to turn the house pot into something else.
    if (input.type) {
      throw new HttpError(409, 'The Main Pot cannot be changed into another kind of pot.')
    }
    if (input.status && input.status !== 'active') {
      throw new HttpError(409, 'The Main Pot cannot be paused or archived — house income lands there.')
    }
  }

  if (input.name !== undefined) pot.name = input.name
  if (input.description !== undefined) pot.description = input.description
  if (input.type !== undefined && pot.type !== 'main') pot.type = input.type
  if (input.propertyId !== undefined) pot.property = toObjectId(input.propertyId)
  if (input.categoryId !== undefined) pot.category = toObjectId(input.categoryId)
  if (input.targetAmount !== undefined) pot.targetAmount = input.targetAmount
  if (input.targetDate !== undefined) pot.targetDate = input.targetDate ?? null
  if (input.icon !== undefined) pot.icon = input.icon
  if (input.color !== undefined) pot.color = input.color
  if (input.status !== undefined) pot.status = input.status
  if (input.sortOrder !== undefined) pot.sortOrder = input.sortOrder
  await pot.save()

  const { balances } = await loadFinance(org)
  res.json(potJson(pot, balances.get(pot._id.toString())))
}

/**
 * Remove a pot — but only one that never held money. A pot with history is
 * archived instead, so past months still explain themselves.
 */
export async function deletePot(req: Request, res: Response) {
  const org = orgId(req)
  const pot = await Pot.findOne({ _id: req.params.id, org })
  if (!pot) throw new HttpError(404, 'Pot not found.')

  const used = await FinanceTransaction.countDocuments({
    org,
    $or: [{ fromPot: pot._id }, { toPot: pot._id }],
  })
  const check = canRemovePot(potRowOf(pot), used > 0)
  if (!check.ok) throw new HttpError(409, check.reason)

  await pot.deleteOne()
  res.status(204).end()
}

/** Offer the starter set of pots on a fresh setup. */
export async function setupDefaultPots(req: Request, res: Response) {
  const org = orgId(req)
  await mainPotOrThrow(org, req.auth!.sub)
  const created = await createSuggestedPots(org, req.auth!.sub)
  const { pots, balances } = await loadFinance(org)
  res.status(201).json({ created, pots: pots.map((p) => potJson(p, balances.get(p._id.toString()))) })
}

/* ============================== allocation ================================ */

/**
 * Move money from one pot to another.
 *
 * This is the only way money gets into a pot other than the Main one, and it is
 * recorded as a transfer — which by construction leaves the house total alone.
 */
export async function allocateMoney(req: Request, res: Response) {
  const org = orgId(req)
  const input = allocateSchema.parse(req.body)
  const main = await mainPotOrThrow(org, req.auth!.sub)

  const fromId = input.fromPotId ?? main._id.toString()
  const [from, to] = await Promise.all([
    Pot.findOne({ _id: fromId, org }),
    Pot.findOne({ _id: input.toPotId, org }),
  ])
  if (!from) throw new HttpError(404, 'The pot you are moving money from was not found.')
  if (!to) throw new HttpError(404, 'The pot you are moving money to was not found.')
  if (to.status === 'archived') throw new HttpError(409, `${to.name} is archived.`)

  const { potRows, rows } = await loadFinance(org)
  const balances = potBalances(potRows, rows)
  const check = validateMovement({
    amount: input.amount,
    fromPot: from._id.toString(),
    toPot: to._id.toString(),
    fromAvailable: balances.get(from._id.toString())?.available ?? 0,
  })
  if (!check.ok) throw new HttpError(400, check.reason)

  const transaction = await FinanceTransaction.create({
    org,
    type: 'transfer',
    amount: input.amount,
    date: input.date ?? new Date(),
    fromPot: from._id,
    toPot: to._id,
    description: input.note || `${from.name} → ${to.name}`,
    createdBy: new Types.ObjectId(req.auth!.sub),
    audit: [{ action: 'created', at: new Date(), byName: await actorName(req) }],
  })

  const after = await loadFinance(org)
  const labels = await buildLabelMaps(org)
  res.status(201).json({
    transaction: transactionJson(transaction, labels),
    from: potJson(from, after.balances.get(from._id.toString())),
    to: potJson(to, after.balances.get(to._id.toString())),
  })
}

/* ============================= transactions =============================== */

/**
 * The running house balance as at one row — what a bank statement shows in its
 * last column. Summed in the database so the browser never has to hold the
 * whole ledger to work it out.
 */
async function balanceAsAt(org: Types.ObjectId, date: Date, rowId: Types.ObjectId) {
  const [result] = await FinanceTransaction.aggregate<{ total: number }>([
    {
      $match: {
        org,
        status: 'active',
        $or: [{ date: { $lt: date } }, { date, _id: { $lte: rowId } }],
      },
    },
    {
      $group: {
        _id: null,
        total: {
          $sum: {
            $cond: [
              { $and: [{ $ne: ['$toPot', null] }, { $eq: ['$fromPot', null] }] },
              '$amount',
              {
                $cond: [
                  { $and: [{ $ne: ['$fromPot', null] }, { $eq: ['$toPot', null] }] },
                  { $multiply: ['$amount', -1] },
                  0,
                ],
              },
            ],
          },
        },
      },
    },
  ])
  return round2(result?.total ?? 0)
}

/** A stored transaction in the shape the calculation engine expects. */
function ledgerRowOf(row: FinanceTransactionDoc): LedgerRow {
  return {
    id: row._id.toString(),
    type: row.type,
    amount: row.amount,
    date: new Date(row.date),
    fromPot: id(row.fromPot),
    toPot: id(row.toPot),
    categoryId: id(row.category),
    scope: row.scope,
    tenantId: id(row.tenant),
    status: row.status,
  }
}

/** The searchable, filterable ledger. Paged — the browser never loads it all. */
export async function listTransactions(req: Request, res: Response) {
  const org = orgId(req)
  const query = transactionQuerySchema.parse(req.query)

  const filter: Record<string, unknown> = { org }
  if (!query.includeVoided) filter.status = 'active'
  if (query.type) filter.type = query.type
  if (query.categoryId) filter.category = new Types.ObjectId(query.categoryId)
  if (query.tenantId) filter.tenant = new Types.ObjectId(query.tenantId)
  if (query.propertyId) filter.property = new Types.ObjectId(query.propertyId)
  if (query.scope) filter.scope = query.scope
  if (query.paymentMethod) filter.paymentMethod = query.paymentMethod
  if (query.potId) {
    const pot = new Types.ObjectId(query.potId)
    filter.$or = [{ fromPot: pot }, { toPot: pot }]
  }
  if (query.search) {
    filter.description = { $regex: query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' }
  }

  // A month is a shorthand for the date range covering it.
  let from = query.from
  let to = query.to
  if (query.month) {
    const [year, month] = query.month.split('-').map(Number)
    from = new Date(year, month - 1, 1)
    to = new Date(year, month, 0, 23, 59, 59, 999)
  }
  if (from || to) {
    filter.date = { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) }
  }

  const sortDir = query.order === 'asc' ? 1 : -1
  const sort: Record<string, 1 | -1> =
    query.sort === 'amount' ? { amount: sortDir, _id: sortDir } : { date: sortDir, _id: sortDir }

  const [total, rows, labels] = await Promise.all([
    FinanceTransaction.countDocuments(filter),
    FinanceTransaction.find(filter)
      .sort(sort)
      .skip((query.page - 1) * query.pageSize)
      .limit(query.pageSize),
    buildLabelMaps(org),
  ])

  // A running balance only means anything in date order. Ask the database for
  // the balance as at the earliest row on the page — that one figure covers the
  // entire history before it — then walk forward through the page adding each
  // row's own effect. One aggregation per page, whichever way it is sorted.
  let balanceById = new Map<string, number>()
  if (query.sort === 'date' && rows.length) {
    const earliest = query.order === 'desc' ? rows[rows.length - 1] : rows[0]
    balanceById = runningBalances(
      rows.map(ledgerRowOf),
      // Inclusive of the earliest row itself, so the walk starts from there.
      await balanceAsAt(org, earliest.date, earliest._id),
      query.order
    )
  }

  res.json({
    page: query.page,
    pageSize: query.pageSize,
    total,
    pageCount: Math.max(Math.ceil(total / query.pageSize), 1),
    rows: rows.map((row) => transactionJson(row, labels, balanceById.get(row._id.toString()) ?? null)),
  })
}

/** Money the owner received that did not come through a tenant bill. */
export async function createIncome(req: Request, res: Response) {
  const org = orgId(req)
  const input = createIncomeSchema.parse(req.body)
  const main = await mainPotOrThrow(org, req.auth!.sub)

  const target = input.potId ? await Pot.findOne({ _id: input.potId, org }) : main
  if (!target) throw new HttpError(404, 'Pot not found.')

  const transaction = await FinanceTransaction.create({
    org,
    type: 'income',
    amount: input.amount,
    date: input.date ?? new Date(),
    fromPot: null,
    toPot: target._id,
    category: toObjectId(input.categoryId),
    scope: input.scope ?? 'common',
    tenant: toObjectId(input.tenantId),
    property: toObjectId(input.propertyId),
    paymentMethod: input.paymentMethod ?? 'Cash',
    description: input.description,
    receiptUrl: input.receiptUrl,
    createdBy: new Types.ObjectId(req.auth!.sub),
    audit: [{ action: 'created', at: new Date(), byName: await actorName(req) }],
  })

  const labels = await buildLabelMaps(org)
  res.status(201).json(transactionJson(transaction, labels))
}

/**
 * Money that actually left the house.
 *
 * When it was spent on a tenant and the owner means to get it back, the same
 * event is both a house expense and a receivable — one reduces the cash, the
 * other records that it is owed. Neither cancels the other out.
 */
export async function createExpense(req: Request, res: Response) {
  const org = orgId(req)
  const input = createExpenseSchema.parse(req.body)
  const main = await mainPotOrThrow(org, req.auth!.sub)

  const source = input.potId ? await Pot.findOne({ _id: input.potId, org }) : main
  if (!source) throw new HttpError(404, 'Pot not found.')

  const check = validateMovement({ amount: input.amount, fromPot: source._id.toString(), toPot: null })
  if (!check.ok) throw new HttpError(400, check.reason)

  const scope = input.scope ?? (input.tenantId ? 'tenant' : 'common')
  const transaction = await FinanceTransaction.create({
    org,
    type: 'expense',
    amount: input.amount,
    date: input.date ?? new Date(),
    fromPot: source._id,
    toPot: null,
    category: toObjectId(input.categoryId),
    scope,
    tenant: toObjectId(input.tenantId),
    property: toObjectId(input.propertyId),
    paymentMethod: input.paymentMethod ?? 'Cash',
    description: input.description,
    receiptUrl: input.receiptUrl,
    recoverable: input.recoverable,
    createdBy: new Types.ObjectId(req.auth!.sub),
    audit: [{ action: 'created', at: new Date(), byName: await actorName(req) }],
  })

  let debt = null
  if (input.recoverable && input.tenantId) {
    const tenant = await User.findOne({ _id: input.tenantId, org }).select('name')
    debt = await Debt.create({
      org,
      direction: 'receivable',
      tenant: new Types.ObjectId(input.tenantId),
      partyName: tenant?.name ?? 'Tenant',
      amount: input.amount,
      category: toObjectId(input.categoryId),
      property: toObjectId(input.propertyId),
      description: input.description || 'Recoverable expense',
      sourceTransaction: transaction._id,
      createdBy: new Types.ObjectId(req.auth!.sub),
    })
    transaction.debt = debt._id
    await transaction.save()
  }

  // A plan is only ever a plan until the money actually moves; this is where it
  // stops being one.
  if (input.plannedExpenseId) {
    await markPlanRecorded(org, input.plannedExpenseId, transaction._id)
  }

  const labels = await buildLabelMaps(org)
  res.status(201).json({
    transaction: transactionJson(transaction, labels),
    debt: debt ? debtJson(debt, labels) : null,
  })
}

/** Money the owner took for themselves — cash out, but not a running cost. */
export async function createWithdrawal(req: Request, res: Response) {
  const org = orgId(req)
  const input = createWithdrawalSchema.parse(req.body)
  const main = await mainPotOrThrow(org, req.auth!.sub)

  // Default to the Owner pot when one exists — that is what it is for.
  const source = input.potId
    ? await Pot.findOne({ _id: input.potId, org })
    : ((await Pot.findOne({ org, type: 'owner', status: 'active' })) ?? main)
  if (!source) throw new HttpError(404, 'Pot not found.')

  const transaction = await FinanceTransaction.create({
    org,
    type: 'owner_withdrawal',
    amount: input.amount,
    date: input.date ?? new Date(),
    fromPot: source._id,
    toPot: null,
    category: toObjectId(input.categoryId),
    scope: 'owner',
    property: toObjectId(input.propertyId),
    paymentMethod: input.paymentMethod ?? 'Cash',
    description: input.description || input.note || 'Owner withdrawal',
    createdBy: new Types.ObjectId(req.auth!.sub),
    audit: [{ action: 'created', at: new Date(), byName: await actorName(req) }],
  })

  const labels = await buildLabelMaps(org)
  res.status(201).json(transactionJson(transaction, labels))
}

/** Where the books started, before the app was keeping them. */
export async function setOpeningBalance(req: Request, res: Response) {
  const org = orgId(req)
  const input = openingBalanceSchema.parse(req.body)
  const main = await mainPotOrThrow(org, req.auth!.sub)

  const existing = await FinanceTransaction.findOne({ org, referenceType: 'opening-balance' })
  if (existing) {
    existing.amount = input.amount
    existing.date = input.date ?? existing.date
    existing.status = input.amount > 0 ? 'active' : 'voided'
    existing.description = input.note || 'Opening balance'
    existing.audit.push({
      action: 'edited',
      at: new Date(),
      byName: await actorName(req),
      details: `Opening balance set to ${input.amount}`,
    })
    await existing.save()
    const labels = await buildLabelMaps(org)
    return res.json(transactionJson(existing, labels))
  }

  if (input.amount <= 0) throw new HttpError(400, 'Enter the amount the house started with.')

  const transaction = await FinanceTransaction.create({
    org,
    type: 'income',
    amount: input.amount,
    date: input.date ?? new Date(),
    fromPot: null,
    toPot: main._id,
    scope: 'common',
    description: input.note || 'Opening balance',
    referenceType: 'opening-balance',
    referenceId: org.toString(),
    createdBy: new Types.ObjectId(req.auth!.sub),
    audit: [{ action: 'created', at: new Date(), byName: await actorName(req) }],
  })

  const labels = await buildLabelMaps(org)
  res.status(201).json(transactionJson(transaction, labels))
}

/**
 * Correct a record the owner entered by hand.
 *
 * Nothing else has to be touched afterwards: pot balances are read from the
 * ledger every time, so an edited amount is simply the new truth — there is no
 * cached figure left behind to go stale.
 */
export async function updateTransaction(req: Request, res: Response) {
  const org = orgId(req)
  const input = updateTransactionSchema.parse(req.body)
  const row = await FinanceTransaction.findOne({ _id: req.params.id, org })
  if (!row) throw new HttpError(404, 'Transaction not found.')
  if (row.status === 'voided') throw new HttpError(409, 'This record was reversed and cannot be edited.')
  if ((row.referenceType ?? 'manual') !== 'manual') {
    throw new HttpError(
      409,
      row.referenceType === 'bill'
        ? 'This came from a tenant bill. Correct it on the bill and Finance will follow.'
        : 'This came from a finalized billing run. Reopen that run to change it.'
    )
  }

  const before = { amount: row.amount, date: row.date }

  if (input.amount !== undefined) row.amount = input.amount
  if (input.date !== undefined) row.date = input.date
  if (input.categoryId !== undefined) row.category = toObjectId(input.categoryId)
  if (input.propertyId !== undefined) row.property = toObjectId(input.propertyId)
  if (input.scope !== undefined) row.scope = input.scope
  if (input.tenantId !== undefined) row.tenant = toObjectId(input.tenantId)
  if (input.paymentMethod !== undefined) row.paymentMethod = input.paymentMethod
  if (input.description !== undefined) row.description = input.description
  if (input.receiptUrl !== undefined) row.receiptUrl = input.receiptUrl

  // Moving a record to a different pot means moving the side it touched — the
  // side money left for an outflow, the side it landed for an inflow.
  if (input.potId !== undefined && input.potId) {
    const pot = await Pot.findOne({ _id: input.potId, org })
    if (!pot) throw new HttpError(404, 'Pot not found.')
    if (row.type === 'income' || (row.toPot && !row.fromPot)) row.toPot = pot._id
    else row.fromPot = pot._id
  }

  const check = validateMovement({
    amount: row.amount,
    fromPot: id(row.fromPot),
    toPot: id(row.toPot),
  })
  if (!check.ok) throw new HttpError(400, check.reason)

  row.audit.push({
    action: 'edited',
    at: new Date(),
    by: new Types.ObjectId(req.auth!.sub),
    byName: await actorName(req),
    details:
      before.amount !== row.amount
        ? `Amount changed from ${before.amount} to ${row.amount}`
        : 'Details updated',
  })
  await row.save()

  // A receivable raised from this expense follows the amount it came from.
  if (row.debt) {
    const debt = await Debt.findOne({ _id: row.debt, org })
    if (debt && debt.settlements.length === 0) {
      debt.amount = row.amount
      debt.status = debtStatusFor(debt.amount, debt.settledAmount ?? 0)
      await debt.save()
    }
  }

  const labels = await buildLabelMaps(org)
  res.json(transactionJson(row, labels))
}

/**
 * Reverse a record rather than erasing it.
 *
 * A voided row drops out of every total but stays on file with the reason,
 * because a ledger that can quietly lose entries is not worth keeping.
 */
export async function voidTransaction(req: Request, res: Response) {
  const org = orgId(req)
  const { reason } = voidTransactionSchema.parse(req.body)
  const row = await FinanceTransaction.findOne({ _id: req.params.id, org })
  if (!row) throw new HttpError(404, 'Transaction not found.')
  if (row.status === 'voided') throw new HttpError(409, 'This record has already been reversed.')
  if (row.referenceType === 'bill') {
    throw new HttpError(
      409,
      'This is a tenant payment. Mark the bill unpaid instead and Finance will follow.'
    )
  }
  if (row.referenceType === 'billing-run') {
    throw new HttpError(409, 'This came from a finalized billing run. Reopen that run instead.')
  }

  row.status = 'voided'
  row.voidedAt = new Date()
  row.voidedBy = new Types.ObjectId(req.auth!.sub)
  row.voidReason = reason
  row.audit.push({
    action: 'voided',
    at: new Date(),
    by: row.voidedBy,
    byName: await actorName(req),
    reason,
    details: `Reversed ${row.amount}`,
  })
  await row.save()

  // A receivable that only existed because of this expense goes with it.
  if (row.debt) {
    const debt = await Debt.findOne({ _id: row.debt, org })
    if (debt && debt.settlements.length === 0) {
      debt.status = 'cancelled'
      await debt.save()
    }
  }

  const labels = await buildLabelMaps(org)
  res.json(transactionJson(row, labels))
}

/* =============================== categories =============================== */

export async function listCategories(req: Request, res: Response) {
  const org = orgId(req)
  await ensureFinanceSetup(org, req.auth!.sub)
  const categories = await FinanceCategory.find({ org }).sort({ kind: 1, sortOrder: 1, name: 1 })
  res.json(categories.map(categoryJson))
}

export async function createCategory(req: Request, res: Response) {
  const org = orgId(req)
  const input = createCategorySchema.parse(req.body)
  const category = await FinanceCategory.create({
    org,
    name: input.name,
    kind: input.kind,
    icon: input.icon,
    sortOrder: 100,
  })
  res.status(201).json(categoryJson(category))
}

export async function updateCategory(req: Request, res: Response) {
  const org = orgId(req)
  const input = updateCategorySchema.parse(req.body)
  const category = await FinanceCategory.findOne({ _id: req.params.id, org })
  if (!category) throw new HttpError(404, 'Category not found.')

  if (input.name !== undefined) category.name = input.name
  if (input.icon !== undefined) category.icon = input.icon
  if (input.status !== undefined) category.status = input.status
  await category.save()
  res.json(categoryJson(category))
}

/* ================================= debts ================================== */

export async function listDebts(req: Request, res: Response) {
  const org = orgId(req)
  const [debts, labels, totals] = await Promise.all([
    Debt.find({ org }).sort({ status: 1, dueDate: 1, createdAt: -1 }).limit(500),
    buildLabelMaps(org),
    debtTotals(org),
  ])
  res.json({
    receivable: totals.receivable,
    payable: totals.payable,
    rows: debts.map((debt) => debtJson(debt, labels)),
  })
}

export async function createDebt(req: Request, res: Response) {
  const org = orgId(req)
  const input = createDebtSchema.parse(req.body)

  let partyName = input.partyName
  if (input.tenantId) {
    const tenant = await User.findOne({ _id: input.tenantId, org }).select('name')
    if (!tenant) throw new HttpError(404, 'Tenant not found in your organization.')
    partyName = partyName || tenant.name
  }

  const debt = await Debt.create({
    org,
    direction: input.direction,
    tenant: toObjectId(input.tenantId),
    partyName,
    amount: input.amount,
    category: toObjectId(input.categoryId),
    property: toObjectId(input.propertyId),
    description: input.description,
    dueDate: input.dueDate ?? null,
    createdBy: new Types.ObjectId(req.auth!.sub),
  })

  const labels = await buildLabelMaps(org)
  res.status(201).json(debtJson(debt, labels))
}

export async function updateDebt(req: Request, res: Response) {
  const org = orgId(req)
  const input = updateDebtSchema.parse(req.body)
  const debt = await Debt.findOne({ _id: req.params.id, org })
  if (!debt) throw new HttpError(404, 'Record not found.')

  if (input.amount !== undefined) {
    if (input.amount < (debt.settledAmount ?? 0)) {
      throw new HttpError(409, 'That is less than what has already been settled against it.')
    }
    debt.amount = input.amount
  }
  if (input.partyName !== undefined) debt.partyName = input.partyName
  if (input.categoryId !== undefined) debt.category = toObjectId(input.categoryId)
  if (input.description !== undefined) debt.description = input.description
  if (input.dueDate !== undefined) debt.dueDate = input.dueDate ?? null
  if (input.status !== undefined) debt.status = input.status
  else debt.status = debtStatusFor(debt.amount, debt.settledAmount ?? 0)
  await debt.save()

  const labels = await buildLabelMaps(org)
  res.json(debtJson(debt, labels))
}

/**
 * Record a payment against a debt.
 *
 * Settling is the moment money actually moves: a receivable brings cash in to
 * the Main Pot, a payable takes it out of a pot. Raising the debt did neither.
 */
export async function settleDebt(req: Request, res: Response) {
  const org = orgId(req)
  const input = settleDebtSchema.parse(req.body)
  const debt = await Debt.findOne({ _id: req.params.id, org })
  if (!debt) throw new HttpError(404, 'Record not found.')
  if (debt.status === 'settled') throw new HttpError(409, 'This is already fully settled.')
  if (debt.status === 'cancelled') throw new HttpError(409, 'This record was cancelled.')

  const outstanding = round2(debt.amount - (debt.settledAmount ?? 0))
  if (input.amount > outstanding) {
    throw new HttpError(400, `Only ${outstanding} is still outstanding.`)
  }

  const main = await mainPotOrThrow(org, req.auth!.sub)
  const incoming = debt.direction === 'receivable'
  const pot = input.potId ? await Pot.findOne({ _id: input.potId, org }) : main
  if (!pot) throw new HttpError(404, 'Pot not found.')

  const settlementIndex = debt.settlements.length
  const transaction = await FinanceTransaction.create({
    org,
    type: 'debt_settlement',
    amount: input.amount,
    date: input.date ?? new Date(),
    // Money owed to us arrives from outside; money we owe leaves a pot.
    fromPot: incoming ? null : pot._id,
    toPot: incoming ? main._id : null,
    category: debt.category ?? null,
    scope: debt.tenant ? 'tenant' : 'common',
    tenant: debt.tenant ?? null,
    property: debt.property ?? null,
    paymentMethod: input.paymentMethod ?? 'Cash',
    description:
      input.note || `${incoming ? 'Received from' : 'Paid to'} ${debt.partyName}`,
    referenceType: 'debt',
    referenceId: `${debt._id.toString()}:${settlementIndex}`,
    debt: debt._id,
    createdBy: new Types.ObjectId(req.auth!.sub),
    audit: [{ action: 'created', at: new Date(), byName: await actorName(req) }],
  })

  debt.settlements.push({
    amount: input.amount,
    date: input.date ?? new Date(),
    paymentMethod: input.paymentMethod ?? 'Cash',
    note: input.note,
    transaction: transaction._id,
    by: new Types.ObjectId(req.auth!.sub),
  })
  debt.settledAmount = round2((debt.settledAmount ?? 0) + input.amount)
  debt.status = debtStatusFor(debt.amount, debt.settledAmount)
  await debt.save()

  const labels = await buildLabelMaps(org)
  res.status(201).json({
    debt: debtJson(debt, labels),
    transaction: transactionJson(transaction, labels),
  })
}

/* =========================== planned expenses ============================= */

/** Roll a plan forward once it has been paid, or close it if it was one-off. */
async function markPlanRecorded(
  org: Types.ObjectId,
  planId: string,
  transactionId: Types.ObjectId
) {
  const plan = await PlannedExpense.findOne({ _id: planId, org })
  if (!plan) return

  if (plan.recurrence === 'none') {
    plan.status = 'recorded'
    plan.recordedTransaction = transactionId
    plan.recordedAt = new Date()
    await plan.save()
    return
  }

  const step = { monthly: 1, quarterly: 3, 'half-yearly': 6, yearly: 12 }[plan.recurrence] ?? 0
  const [year, month] = plan.dueMonth.split('-').map(Number)
  const next = new Date(year, month - 1 + step, 1)
  plan.dueMonth = monthKey(next)
  plan.recordedTransaction = transactionId
  plan.recordedAt = new Date()
  await plan.save()
}

export async function listPlannedExpenses(req: Request, res: Response) {
  const org = orgId(req)
  const [plans, labels] = await Promise.all([
    PlannedExpense.find({ org }).sort({ status: 1, dueMonth: 1 }).limit(300),
    buildLabelMaps(org),
  ])
  const planned = plans.filter((p) => p.status === 'planned')
  res.json({
    totalPlanned: round2(planned.reduce((sum, p) => sum + p.expectedAmount, 0)),
    rows: plans.map((plan) => plannedJson(plan, labels)),
  })
}

export async function createPlannedExpense(req: Request, res: Response) {
  const org = orgId(req)
  const input = createPlannedSchema.parse(req.body)
  const plan = await PlannedExpense.create({
    org,
    name: input.name,
    description: input.description,
    expectedAmount: input.expectedAmount,
    dueMonth: input.dueMonth,
    pot: toObjectId(input.potId),
    category: toObjectId(input.categoryId),
    property: toObjectId(input.propertyId),
    recurrence: input.recurrence,
    createdBy: new Types.ObjectId(req.auth!.sub),
  })
  const labels = await buildLabelMaps(org)
  res.status(201).json(plannedJson(plan, labels))
}

export async function updatePlannedExpense(req: Request, res: Response) {
  const org = orgId(req)
  const input = updatePlannedSchema.parse(req.body)
  const plan = await PlannedExpense.findOne({ _id: req.params.id, org })
  if (!plan) throw new HttpError(404, 'Plan not found.')

  if (input.name !== undefined) plan.name = input.name
  if (input.description !== undefined) plan.description = input.description
  if (input.expectedAmount !== undefined) plan.expectedAmount = input.expectedAmount
  if (input.dueMonth !== undefined) plan.dueMonth = input.dueMonth
  if (input.potId !== undefined) plan.pot = toObjectId(input.potId)
  if (input.categoryId !== undefined) plan.category = toObjectId(input.categoryId)
  if (input.recurrence !== undefined) plan.recurrence = input.recurrence
  if (input.status !== undefined) plan.status = input.status
  await plan.save()

  const labels = await buildLabelMaps(org)
  res.json(plannedJson(plan, labels))
}

/** A plan is not money, so removing one is safe — nothing has to be reversed. */
export async function deletePlannedExpense(req: Request, res: Response) {
  const org = orgId(req)
  const plan = await PlannedExpense.findOne({ _id: req.params.id, org })
  if (!plan) throw new HttpError(404, 'Plan not found.')
  await plan.deleteOne()
  res.status(204).end()
}

/* ================================ reports ================================= */

/**
 * The reporting figures: the month-by-month statement, where money came from
 * and went, and how it is currently divided.
 */
export async function getFinanceReports(req: Request, res: Response) {
  const org = orgId(req)
  const query = reportQuerySchema.parse(req.query)
  await syncFinance(org, req.auth!.sub)

  const { potRows, rows } = await loadFinance(org)
  const month = query.month ?? monthKey(new Date())
  const months = recentMonths(new Date(), query.months)

  const [categories, totals] = await Promise.all([
    FinanceCategory.find({ org }).select('name kind icon'),
    debtTotals(org),
  ])
  const nameById = new Map(categories.map((c) => [c._id.toString(), c.name]))
  const label = (categoryId: string | null) =>
    categoryId ? (nameById.get(categoryId) ?? 'Uncategorised') : 'Uncategorised'

  const statement = monthlyStatement(rows, month)
  const series = monthlySeries(rows, months)

  res.json({
    month,
    months,
    statement: {
      ...statement,
      receivable: totals.receivable,
      payable: totals.payable,
      allocated: houseSummary(potRows, rows).allocated,
      unallocated: houseSummary(potRows, rows).unallocated,
      incomeByCategory: incomeByCategory(rows, [month]).map((c) => ({ ...c, name: label(c.categoryId) })),
      expensesByCategory: expensesByCategory(rows, [month]).map((c) => ({
        ...c,
        name: label(c.categoryId),
      })),
    },
    cashFlow: series,
    expensesByCategory: expensesByCategory(rows, months).map((c) => ({
      ...c,
      name: label(c.categoryId),
    })),
    incomeByCategory: incomeByCategory(rows, months).map((c) => ({ ...c, name: label(c.categoryId) })),
    allocation: allocationBreakdown(potRows, rows),
  })
}
