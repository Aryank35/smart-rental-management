import { pathToFileURL } from 'node:url'
import mongoose from 'mongoose'
import { connectDB } from './config/db.js'
import { Bill } from './models/Bill.js'
import { BillingRun } from './models/BillingRun.js'
import { Collection } from './models/Collection.js'
import { Complaint } from './models/Complaint.js'
import { DocumentModel } from './models/Document.js'
import { Meter } from './models/Meter.js'
import { MeterReading } from './models/MeterReading.js'
import { Notice } from './models/Notice.js'
import { Organization } from './models/Organization.js'
import { Property } from './models/Property.js'
import { Staff } from './models/Staff.js'
import { Tenancy } from './models/Tenancy.js'
import { Unit } from './models/Unit.js'
import { User } from './models/User.js'
import { UtilityBill } from './models/UtilityBill.js'
import { UtilityConfig } from './models/UtilityConfig.js'

/**
 * Empty the database so real data can be entered from scratch.
 *
 * Two modes:
 *   --keep-admin   wipe every record but keep admin logins and their
 *                  organizations, so you can sign straight back in.
 *   --all          wipe everything, including logins. You then register again
 *                  from the app, which creates a fresh admin + organization.
 *
 * Nothing runs without --confirm. This is not reversible.
 *
 *   npm run reset -- --keep-admin --confirm
 *   npm run reset -- --all --confirm
 */

/**
 * Collections holding operational data — always cleared. Each model has its own
 * document shape and only `deleteMany` is called, so the shape is erased here.
 */
type Clearable = { deleteMany(filter: Record<string, never>): Promise<{ deletedCount: number }> }

const DATA_MODELS: [string, Clearable][] = [
  ['Bills', Bill],
  ['Billing runs', BillingRun],
  ['Collections', Collection],
  ['Complaints', Complaint],
  ['Documents', DocumentModel],
  ['Meters', Meter],
  ['Meter readings', MeterReading],
  ['Notices', Notice],
  ['Properties', Property],
  ['Staff', Staff],
  ['Tenancies', Tenancy],
  ['Units', Unit],
  ['Utility bills', UtilityBill],
  ['Utility configs', UtilityConfig],
]

export async function resetDatabase(keepAdmin: boolean) {
  const cleared: string[] = []

  for (const [label, model] of DATA_MODELS) {
    const { deletedCount } = await model.deleteMany({})
    cleared.push(`${label}: ${deletedCount}`)
  }

  if (keepAdmin) {
    // Tenant logins belong to the data being cleared; admin logins stay so the
    // owner can sign in and start entering their own records.
    const tenants = await User.deleteMany({ role: 'tenant' })
    const admins = await User.countDocuments({ role: 'admin' })
    const orgs = await Organization.countDocuments({})
    cleared.push(`Tenant logins: ${tenants.deletedCount}`)
    cleared.push(`Kept: ${admins} admin login(s), ${orgs} organization(s)`)
  } else {
    const users = await User.deleteMany({})
    const orgs = await Organization.deleteMany({})
    cleared.push(`Users: ${users.deletedCount}`)
    cleared.push(`Organizations: ${orgs.deletedCount}`)
  }

  return cleared
}

async function main() {
  const args = process.argv.slice(2)
  const confirmed = args.includes('--confirm')
  const keepAdmin = args.includes('--keep-admin')
  const all = args.includes('--all')

  if (!keepAdmin && !all) {
    console.error('Choose a mode: --keep-admin (keep logins) or --all (wipe everything).')
    process.exit(1)
  }
  if (keepAdmin && all) {
    console.error('Choose one mode, not both.')
    process.exit(1)
  }

  await connectDB()
  const { host, name } = mongoose.connection

  if (!confirmed) {
    console.log(`Would clear database "${name}" on ${host}`)
    console.log(`Mode: ${keepAdmin ? 'keep admin logins' : 'wipe everything'}`)
    console.log('Nothing was deleted. Re-run with --confirm to go ahead.')
    await mongoose.disconnect()
    return
  }

  console.log(`🧹 Clearing "${name}" on ${host} …`)
  const cleared = await resetDatabase(keepAdmin)
  for (const line of cleared) console.log(`   ${line}`)

  console.log('✅ Done.')
  console.log(
    keepAdmin
      ? '   Sign in with your existing admin account and start adding properties.'
      : '   Register a new account from the app to create a fresh workspace.'
  )
  await mongoose.disconnect()
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch(async (err) => {
    console.error('❌ Reset failed:', err)
    await mongoose.disconnect()
    process.exit(1)
  })
}
