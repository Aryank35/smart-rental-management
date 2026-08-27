import { Types } from 'mongoose'
import { Bill, effectiveStatus, type BillDoc } from '../models/Bill.js'
import { BillingRun } from '../models/BillingRun.js'
import { FinanceCategory } from '../models/FinanceCategory.js'
import { FinanceTransaction } from '../models/FinanceTransaction.js'
import { Pot } from '../models/Pot.js'

/**
 * Keeping Finance in step with the rest of the app.
 *
 * The owner already records rent payments and finalizes utility bills; making
 * them type those figures again into a second ledger would guarantee the two
 * disagree. So money that the app already knows about flows into Finance on its
 * own, and everything here is written to be safe to run repeatedly: each synced
 * row is keyed by what produced it (`referenceType` + `referenceId`, unique in
 * the database), so a second run updates the existing row rather than adding a
 * duplicate.
 */

/* ------------------------------- first setup ------------------------------ */

/** The pots offered on first setup — the owner may keep, rename or drop any. */
const DEFAULT_POTS = [
  { name: 'Electricity', type: 'expense', icon: 'Zap', color: 'warning', key: 'electricity' },
  { name: 'Water', type: 'expense', icon: 'Droplets', color: 'info', key: 'water' },
  { name: 'Maintenance', type: 'expense', icon: 'Wrench', color: 'primary', key: 'maintenance' },
  { name: 'Repairs', type: 'expense', icon: 'Hammer', color: 'primary', key: 'repairs' },
  { name: 'Property Tax', type: 'expense', icon: 'Landmark', color: 'info', key: 'property-tax' },
  { name: 'Emergency', type: 'emergency', icon: 'ShieldAlert', color: 'destructive', key: 'emergency' },
  { name: 'Owner', type: 'owner', icon: 'UserRound', color: 'success', key: 'owner' },
] as const

const DEFAULT_CATEGORIES = [
  // Income
  { key: 'rent', name: 'Rent', kind: 'income', icon: 'Home' },
  { key: 'electricity-income', name: 'Electricity recovery', kind: 'income', icon: 'Zap' },
  { key: 'water-income', name: 'Water recovery', kind: 'income', icon: 'Droplets' },
  { key: 'common-income', name: 'Common charges', kind: 'income', icon: 'Users' },
  { key: 'penalty', name: 'Late fee', kind: 'income', icon: 'AlarmClock' },
  { key: 'deposit', name: 'Security deposit', kind: 'income', icon: 'Lock' },
  { key: 'other-income', name: 'Other income', kind: 'income', icon: 'CirclePlus' },
  // Expenses
  { key: 'electricity-bill', name: 'Electricity bill', kind: 'expense', icon: 'Zap' },
  { key: 'water-bill', name: 'Water bill', kind: 'expense', icon: 'Droplets' },
  { key: 'common-bill', name: 'Common charges', kind: 'expense', icon: 'Building2' },
  { key: 'maintenance', name: 'Maintenance', kind: 'expense', icon: 'Wrench' },
  { key: 'repairs', name: 'Repairs', kind: 'expense', icon: 'Hammer' },
  { key: 'plumbing', name: 'Plumbing', kind: 'expense', icon: 'Droplets' },
  { key: 'cleaning', name: 'Cleaning', kind: 'expense', icon: 'Sparkles' },
  { key: 'security', name: 'Security', kind: 'expense', icon: 'ShieldCheck' },
  { key: 'property-tax', name: 'Property tax', kind: 'expense', icon: 'Landmark' },
  { key: 'staff', name: 'Staff wages', kind: 'expense', icon: 'Users' },
  { key: 'renovation', name: 'Renovation', kind: 'expense', icon: 'PaintRoller' },
  { key: 'owner-withdrawal', name: 'Owner withdrawal', kind: 'expense', icon: 'UserRound' },
  { key: 'other-expense', name: 'Other expense', kind: 'expense', icon: 'CircleMinus' },
] as const

/**
 * Make sure the organization has a Main Pot and its starting categories.
 *
 * Called at the top of every Finance read, so the feature works the first time
 * it is opened without a migration step. The Main Pot is created through a
 * unique index rather than a "does it exist" check, so two requests arriving at
 * once still produce exactly one.
 */
export async function ensureFinanceSetup(org: Types.ObjectId, userId?: string) {
  const createdBy = userId ? new Types.ObjectId(userId) : null

  let main = await Pot.findOne({ org, type: 'main' })
  if (!main) {
    try {
      main = await Pot.create({
        org,
        name: 'Main House Pot',
        description: 'Where all house income lands before it is set aside.',
        type: 'main',
        icon: 'Home',
        color: 'primary',
        isSystemPot: true,
        sortOrder: -1,
        createdBy,
      })
    } catch {
      // Lost the race against a concurrent request — the other one made it.
      main = await Pot.findOne({ org, type: 'main' })
    }
  }

  const existing = await FinanceCategory.countDocuments({ org })
  if (existing === 0) {
    await FinanceCategory.insertMany(
      DEFAULT_CATEGORIES.map((c, i) => ({
        org,
        key: c.key,
        name: c.name,
        kind: c.kind,
        icon: c.icon,
        isSystem: true,
        sortOrder: i,
      })),
      { ordered: false }
    ).catch(() => undefined) // A concurrent first request already seeded them.
  }

  return main
}

/** Create the suggested starter pots, skipping any the owner already has. */
export async function createSuggestedPots(org: Types.ObjectId, userId?: string) {
  const categories = await FinanceCategory.find({ org, kind: 'expense' })
  const categoryByKey = new Map(categories.map((c) => [c.key, c._id]))
  const existing = await Pot.find({ org }).select('name')
  const taken = new Set(existing.map((p) => p.name.trim().toLowerCase()))

  const toCreate = DEFAULT_POTS.filter((p) => !taken.has(p.name.toLowerCase())).map((p, i) => ({
    org,
    name: p.name,
    type: p.type,
    icon: p.icon,
    color: p.color,
    category: categoryByKey.get(p.key) ?? null,
    sortOrder: i,
    createdBy: userId ? new Types.ObjectId(userId) : null,
  }))

  if (toCreate.length) await Pot.insertMany(toCreate)
  return toCreate.length
}

/* ------------------------------- categories ------------------------------- */

/** Look up a seeded category by its stable key. */
export async function categoryIdByKey(org: Types.ObjectId, key: string) {
  const category = await FinanceCategory.findOne({ org, key })
  return category?._id ?? null
}

/** Which income category a tenant charge of this type belongs to. */
function incomeCategoryKey(type: BillDoc['type']) {
  switch (type) {
    case 'rent':
      return 'rent'
    case 'electricity':
      return 'electricity-income'
    case 'water':
      return 'water-income'
    case 'common':
      return 'common-income'
    case 'penalty':
      return 'penalty'
    default:
      return 'other-income'
  }
}

/* ---------------------------- rent + tenant bills -------------------------- */

/**
 * Turn paid tenant charges into house income.
 *
 * A rent payment is already recorded once, on the bill. Finance reads that same
 * record rather than asking for it again — so the owner never enters rent
 * twice, and the two screens can never disagree about what came in.
 *
 * Reversals are honoured too: a bill marked unpaid again voids the income row
 * instead of deleting it, leaving the correction visible.
 *
 * @param billIds Limit the sync to specific bills; omit to sweep the whole org.
 */
export async function syncBillTransactions(org: Types.ObjectId, billIds?: Types.ObjectId[]) {
  const main = await ensureFinanceSetup(org)
  if (!main) return { created: 0, updated: 0, voided: 0 }

  const scoped = !!billIds?.length
  const filter: Record<string, unknown> = { org }
  if (scoped) filter._id = { $in: billIds }

  const [bills, categories] = await Promise.all([
    Bill.find(filter),
    FinanceCategory.find({ org, kind: 'income' }),
  ])

  const categoryByKey = new Map(categories.map((c) => [c.key, c._id]))
  const existing = await FinanceTransaction.find(
    scoped
      ? { org, referenceType: 'bill', referenceId: { $in: bills.map((b) => b._id.toString()) } }
      : { org, referenceType: 'bill' }
  )
  const byBillId = new Map(existing.map((t) => [t.referenceId as string, t]))

  let created = 0
  let updated = 0
  let voided = 0

  // On a full sweep, income whose bill has since been deleted is voided — the
  // record of it stays, but the house never really had that money.
  if (!scoped) {
    const liveBillIds = new Set(bills.map((b) => b._id.toString()))
    for (const row of existing) {
      if (row.status !== 'active') continue
      if (liveBillIds.has(row.referenceId as string)) continue
      row.status = 'voided'
      row.voidedAt = new Date()
      row.voidReason = 'The bill this came from was removed.'
      row.audit.push({ action: 'voided', at: new Date(), details: 'Source bill deleted' })
      await row.save()
      voided += 1
    }
  }

  for (const bill of bills) {
    const key = bill._id.toString()
    const row = byBillId.get(key)
    const isPaid = effectiveStatus(bill) === 'paid' && !!bill.paidOn

    if (!isPaid) {
      // The payment was reversed on the bill; the income has to go with it.
      if (row && row.status === 'active') {
        row.status = 'voided'
        row.voidedAt = new Date()
        row.voidReason = 'The payment was reversed on the bill.'
        row.audit.push({
          action: 'voided',
          at: new Date(),
          reason: 'Bill marked unpaid',
          details: `${bill.type} · ${bill.period}`,
        })
        await row.save()
        voided += 1
      }
      continue
    }

    const fields = {
      type: 'income' as const,
      amount: bill.amount,
      date: bill.paidOn as Date,
      fromPot: null,
      toPot: main._id,
      category: categoryByKey.get(incomeCategoryKey(bill.type)) ?? null,
      scope: 'tenant' as const,
      tenant: bill.user,
      paymentMethod: (bill.method ?? 'Cash') as 'Cash',
      description: `${bill.type === 'rent' ? 'Rent' : bill.type} · ${bill.period}`,
    }

    if (!row) {
      await FinanceTransaction.create({
        org,
        ...fields,
        referenceType: 'bill',
        referenceId: key,
        audit: [{ action: 'created', at: new Date(), details: 'Synced from a paid bill' }],
      })
      created += 1
      continue
    }

    // The bill changed (amount corrected, payment re-recorded) — follow it,
    // including bringing a previously voided row back to life.
    const changed =
      row.status === 'voided' ||
      row.amount !== fields.amount ||
      row.date.getTime() !== fields.date.getTime() ||
      row.paymentMethod !== fields.paymentMethod

    if (changed) {
      Object.assign(row, fields)
      row.status = 'active'
      row.voidedAt = null
      row.voidReason = ''
      row.audit.push({
        action: 'edited',
        at: new Date(),
        details: 'Updated from the bill it came from',
      })
      await row.save()
      updated += 1
    }
  }

  return { created, updated, voided }
}

/* ---------------------------- the utility bill ----------------------------- */

/**
 * Record what the provider charged the house for a finalized billing run.
 *
 * The distinction that matters: the provider's bill is the house's expense,
 * while what the tenants pay towards it is income (synced above from their
 * bills). Counting the tenant charges as a second electricity expense would
 * double the cost of the same electricity — so only the main-meter amount is
 * recorded here.
 *
 * One row per utility, keyed on the run, so reopening and re-finalizing a run
 * corrects the figure instead of adding another.
 */
export async function syncBillingRunExpense(org: Types.ObjectId, runId: Types.ObjectId) {
  const run = await BillingRun.findOne({ _id: runId, org })
  if (!run) return { created: 0, updated: 0, voided: 0 }

  const main = await ensureFinanceSetup(org)
  if (!main) return { created: 0, updated: 0, voided: 0 }

  const [pots, categories] = await Promise.all([
    Pot.find({ org, status: { $ne: 'archived' } }),
    FinanceCategory.find({ org, kind: 'expense' }),
  ])
  const categoryByKey = new Map(categories.map((c) => [c.key, c._id]))
  /** Charge a utility to its own pot when the owner keeps one, else to Main. */
  const potFor = (name: string) =>
    pots.find((p) => p.name.trim().toLowerCase() === name)?._id ?? main._id

  const electricityAmount = (run.mains ?? [])
    .filter((m) => m.kind === 'electricity')
    .reduce((sum, m) => sum + (m.amount ?? 0), 0)

  const components: {
    utility: 'electricity' | 'water' | 'common'
    amount: number
    categoryKey: string
    potName: string
    label: string
  }[] = [
    {
      utility: 'electricity',
      amount: electricityAmount || (run.electricity?.mainAmount ?? 0),
      categoryKey: 'electricity-bill',
      potName: 'electricity',
      label: 'Electricity bill',
    },
    {
      utility: 'water',
      amount: run.water?.totalAmount ?? 0,
      categoryKey: 'water-bill',
      potName: 'water',
      label: 'Water bill',
    },
    {
      utility: 'common',
      amount: run.common?.totalAmount ?? 0,
      categoryKey: 'common-bill',
      potName: 'maintenance',
      label: 'Common charges',
    },
  ]

  let created = 0
  let updated = 0
  let voided = 0

  for (const component of components) {
    const referenceId = `${run._id.toString()}:${component.utility}`
    const row = await FinanceTransaction.findOne({ org, referenceType: 'billing-run', referenceId })
    const live = run.status === 'finalized' && component.amount > 0

    if (!live) {
      // The run was reopened, or this utility carries no provider bill.
      if (row && row.status === 'active') {
        row.status = 'voided'
        row.voidedAt = new Date()
        row.voidReason =
          run.status === 'finalized' ? 'No provider bill for this utility.' : 'The billing run was reopened.'
        row.audit.push({ action: 'voided', at: new Date(), details: run.periodLabel })
        await row.save()
        voided += 1
      }
      continue
    }

    const fields = {
      type: 'expense' as const,
      amount: component.amount,
      date: run.finalizedAt ?? run.dueDate,
      fromPot: potFor(component.potName),
      toPot: null,
      category: categoryByKey.get(component.categoryKey) ?? null,
      scope: 'property' as const,
      property: run.property,
      description: `${component.label} · ${run.periodLabel} · ${run.propertyName}`,
    }

    if (!row) {
      await FinanceTransaction.create({
        org,
        ...fields,
        referenceType: 'billing-run',
        referenceId,
        audit: [
          { action: 'created', at: new Date(), details: 'Recorded from a finalized billing run' },
        ],
      })
      created += 1
    } else if (row.status === 'voided' || row.amount !== fields.amount) {
      Object.assign(row, fields)
      row.status = 'active'
      row.voidedAt = null
      row.voidReason = ''
      row.audit.push({ action: 'edited', at: new Date(), details: 'Re-finalized billing run' })
      await row.save()
      updated += 1
    }
  }

  return { created, updated, voided }
}

/**
 * Bring everything up to date before Finance is read.
 *
 * Cheap enough to run on a read: it touches only indexed lookups and writes
 * nothing when nothing has changed. It never throws into the request — a
 * sync problem must not take the whole dashboard down.
 */
export async function syncFinance(org: Types.ObjectId, userId?: string) {
  await ensureFinanceSetup(org, userId)
  try {
    await syncBillTransactions(org)
    const runs = await BillingRun.find({ org, status: 'finalized' }).select('_id').limit(200)
    for (const run of runs) await syncBillingRunExpense(org, run._id)
  } catch (err) {
    console.warn('Finance sync skipped:', err)
  }
}
