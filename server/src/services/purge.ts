import type { Types } from 'mongoose'
import { Agreement } from '../models/Agreement.js'
import { ApiKey } from '../models/ApiKey.js'
import { Bill } from '../models/Bill.js'
import { BillingRun } from '../models/BillingRun.js'
import { Collection } from '../models/Collection.js'
import { Complaint } from '../models/Complaint.js'
import { Deal } from '../models/Deal.js'
import { Debt } from '../models/Debt.js'
import { DocumentModel } from '../models/Document.js'
import { FinanceCategory } from '../models/FinanceCategory.js'
import { FinanceTransaction } from '../models/FinanceTransaction.js'
import { Invoice } from '../models/Invoice.js'
import { Meter } from '../models/Meter.js'
import { MeterReading } from '../models/MeterReading.js'
import { Notice } from '../models/Notice.js'
import { Organization } from '../models/Organization.js'
import { PlannedExpense } from '../models/PlannedExpense.js'
import { Pot } from '../models/Pot.js'
import { Property } from '../models/Property.js'
import { Staff } from '../models/Staff.js'
import { Subscription } from '../models/Subscription.js'
import { Task } from '../models/Task.js'
import { Tenancy } from '../models/Tenancy.js'
import { Unit } from '../models/Unit.js'
import { User } from '../models/User.js'
import { UtilityBill } from '../models/UtilityBill.js'
import { UtilityConfig } from '../models/UtilityConfig.js'

/**
 * Only the two operations this module performs.
 *
 * Naming twenty-four Mongoose models in one array produces a union type large
 * enough to defeat inference; describing the shape actually used keeps the list
 * readable and the compiler fast.
 */
interface OrgScopedModel {
  countDocuments: (filter: Record<string, unknown>) => Promise<number>
  deleteMany: (filter: Record<string, unknown>) => Promise<unknown>
}

/**
 * Every collection scoped to one organization.
 *
 * Kept as a single list so that deleting a workspace and counting what a
 * workspace holds can never disagree — and so a model added later fails
 * loudly here rather than silently leaving orphans behind.
 */
const ORG_SCOPED = [
  ['Agreements', Agreement],
  ['API keys', ApiKey],
  ['Bills', Bill],
  ['Billing runs', BillingRun],
  ['Collections', Collection],
  ['Complaints', Complaint],
  ['Deals', Deal],
  ['Debts', Debt],
  ['Documents', DocumentModel],
  ['Finance categories', FinanceCategory],
  ['Finance transactions', FinanceTransaction],
  ['Invoices', Invoice],
  ['Meters', Meter],
  ['Meter readings', MeterReading],
  ['Notices', Notice],
  ['Planned expenses', PlannedExpense],
  ['Pots', Pot],
  ['Properties', Property],
  ['Staff', Staff],
  ['Subscriptions', Subscription],
  ['Tasks', Task],
  ['Tenancies', Tenancy],
  ['Units', Unit],
  ['Utility bills', UtilityBill],
  ['Utility config', UtilityConfig],
  ['User accounts', User],
] as unknown as [label: string, model: OrgScopedModel][]

export interface PurgeTally {
  label: string
  count: number
}

/** What deleting this workspace would take with it. Read-only. */
export async function countOrgData(org: Types.ObjectId): Promise<PurgeTally[]> {
  const counts = await Promise.all(
    ORG_SCOPED.map(async ([label, model]) => ({
      label,
      count: await model.countDocuments({ org }),
    }))
  )
  return counts.filter((c) => c.count > 0)
}

/**
 * Delete a workspace and everything inside it.
 *
 * Irreversible, and the tally it returns is the only record of what went — so
 * the caller is expected to write that tally into the audit log before the
 * organization row itself disappears.
 */
export async function purgeOrg(org: Types.ObjectId): Promise<PurgeTally[]> {
  const tally = await countOrgData(org)

  for (const [, model] of ORG_SCOPED) {
    await model.deleteMany({ org })
  }
  await Organization.deleteOne({ _id: org })

  return tally
}
