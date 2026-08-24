import type { Request, Response } from 'express'
import { Types } from 'mongoose'
import { Bill } from '../models/Bill.js'
import { BillingRun, type BillingRunDoc } from '../models/BillingRun.js'
import { Meter, baselineReading, type MeterDoc } from '../models/Meter.js'
import { MeterReading } from '../models/MeterReading.js'
import { Organization } from '../models/Organization.js'
import { Property } from '../models/Property.js'
import { Tenancy } from '../models/Tenancy.js'
import { Unit } from '../models/Unit.js'
import { User } from '../models/User.js'
import { UtilityBill } from '../models/UtilityBill.js'
import { UtilityConfig, type UtilityConfigDoc } from '../models/UtilityConfig.js'
import {
  calculateRun,
  periodLabelFor,
  type ComponentMode,
  type EngineConfig,
  type Issue,
  type RunInput,
  type TenantInput,
  type WaterAllocation,
} from '../services/billing-engine.js'
import { HttpError } from '../utils/http.js'
import { compareNatural } from '../utils/sort.js'
import type { SaveRunInput } from '../validation/utility.js'
import {
  createMeterSchema,
  openRunSchema,
  reopenRunSchema,
  saveRunSchema,
  updateMeterSchema,
  utilityConfigSchema,
} from '../validation/utility.js'

/* ------------------------------- helpers ------------------------------- */

function orgId(req: Request): Types.ObjectId {
  const org = req.auth?.org
  if (!org) throw new HttpError(401, 'No organization on this session. Please sign in again.')
  return new Types.ObjectId(org)
}

/** Name of the acting admin, for the audit trail. */
async function actorName(req: Request) {
  const user = await User.findById(req.auth!.sub).select('name')
  return user?.name ?? ''
}

/**
 * Mongoose types nested objects as optional, so reach for them through these
 * accessors — they create the sub-document on first touch.
 */
type RunElectricity = NonNullable<BillingRunDoc['electricity']>
type RunCharge = NonNullable<BillingRunDoc['water']>

function electricityOf(run: BillingRunDoc): RunElectricity {
  if (!run.electricity) run.electricity = {} as RunElectricity
  return run.electricity
}
function waterOf(run: BillingRunDoc): RunCharge {
  if (!run.water) run.water = {} as RunCharge
  return run.water
}
function commonOf(run: BillingRunDoc): RunCharge {
  if (!run.common) run.common = {} as RunCharge
  return run.common
}

const rand = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min
const receiptNo = (prefix: string) => `${prefix}-${new Date().getFullYear()}-${rand(100000, 999999)}`

/**
 * Anything shaped like a stored configuration — the live document or the
 * snapshot frozen onto a run (which Mongoose hands back as Mixed).
 */
interface ConfigLike {
  electricity?: {
    mode?: ComponentMode
    fixedAmount?: number
    rateSource?: 'derived' | 'manual'
    manualRate?: number
  } | null
  water?: { mode?: ComponentMode; fixedAmount?: number; allocation?: WaterAllocation } | null
  common?: { mode?: ComponentMode; fixedAmount?: number } | null
}

/** The engine only ever sees the three component modes, never the preset name. */
function toEngineConfig(config: ConfigLike): EngineConfig {
  return {
    electricity: {
      mode: config.electricity?.mode ?? 'metered',
      fixedAmount: config.electricity?.fixedAmount ?? 0,
      rateSource: config.electricity?.rateSource ?? 'derived',
      manualRate: config.electricity?.manualRate ?? 0,
    },
    water: {
      mode: config.water?.mode ?? 'none',
      fixedAmount: config.water?.fixedAmount ?? 0,
      allocation: config.water?.allocation ?? 'equal',
    },
    common: {
      mode: config.common?.mode ?? 'none',
      fixedAmount: config.common?.fixedAmount ?? 0,
    },
  }
}

function serializeConfig(config: UtilityConfigDoc) {
  return {
    id: config._id.toString(),
    propertyId: config.property.toString(),
    method: config.method,
    electricity: {
      mode: config.electricity?.mode ?? 'metered',
      fixedAmount: config.electricity?.fixedAmount ?? 0,
      rateSource: config.electricity?.rateSource ?? 'derived',
      manualRate: config.electricity?.manualRate ?? 0,
    },
    water: {
      mode: config.water?.mode ?? 'none',
      fixedAmount: config.water?.fixedAmount ?? 0,
      allocation: config.water?.allocation ?? 'equal',
    },
    common: {
      mode: config.common?.mode ?? 'none',
      fixedAmount: config.common?.fixedAmount ?? 0,
    },
    dueDayOfMonth: config.dueDayOfMonth ?? 10,
    updatedAt: config.updatedAt?.toISOString?.() ?? null,
  }
}

/** Read the property's configuration, creating org-default one on first use. */
async function configForProperty(org: Types.ObjectId, propertyId: Types.ObjectId) {
  let config = await UtilityConfig.findOne({ org, property: propertyId })
  if (!config) {
    const orgDoc = await Organization.findById(org)
    config = await UtilityConfig.create({
      org,
      property: propertyId,
      method: 'submeter',
      electricity: { mode: 'metered', fixedAmount: 0, rateSource: 'derived', manualRate: 0 },
      water: { mode: 'none', fixedAmount: 0, allocation: 'equal' },
      common: { mode: 'none', fixedAmount: 0 },
      dueDayOfMonth: orgDoc?.settings?.dueDayOfMonth ?? 10,
    })
  }
  return config
}

/** The configuration as a plain object, for freezing onto a run. */
function snapshotOf(config: UtilityConfigDoc) {
  return {
    method: config.method,
    electricity: {
      mode: config.electricity?.mode ?? 'metered',
      fixedAmount: config.electricity?.fixedAmount ?? 0,
      rateSource: config.electricity?.rateSource ?? 'derived',
      manualRate: config.electricity?.manualRate ?? 0,
    },
    water: {
      mode: config.water?.mode ?? 'none',
      fixedAmount: config.water?.fixedAmount ?? 0,
      allocation: config.water?.allocation ?? 'equal',
    },
    common: {
      mode: config.common?.mode ?? 'none',
      fixedAmount: config.common?.fixedAmount ?? 0,
    },
    dueDayOfMonth: config.dueDayOfMonth ?? 10,
  }
}

/**
 * A draft follows the property's live configuration: owners routinely open the
 * month and *then* set up water or common charges, and those must show up.
 * Finalizing is what freezes the configuration — from then on the snapshot is
 * left exactly as it was billed.
 *
 * Returns true when the snapshot changed, so the caller can persist it.
 */
async function syncDraftConfig(run: BillingRunDoc, org: Types.ObjectId): Promise<boolean> {
  if (run.status !== 'draft') return false
  const config = await configForProperty(org, run.property as Types.ObjectId)
  const next = snapshotOf(config)
  if (JSON.stringify(next) === JSON.stringify(run.configSnapshot)) return false
  run.configSnapshot = next
  return true
}

async function propertyOrThrow(org: Types.ObjectId, propertyId: string) {
  if (!Types.ObjectId.isValid(propertyId)) throw new HttpError(404, 'Property not found.')
  const property = await Property.findOne({ _id: propertyId, org })
  if (!property) throw new HttpError(404, 'Property not found.')
  return property
}

function serializeMeter(meter: MeterDoc, unitLabel?: string | null, tenantName?: string | null) {
  return {
    id: meter._id.toString(),
    propertyId: meter.property.toString(),
    kind: meter.kind,
    scope: meter.scope,
    label: meter.label,
    unitId: meter.unit ? meter.unit.toString() : null,
    unitLabel: unitLabel ?? null,
    tenantName: tenantName ?? null,
    parentMeterId: meter.parentMeter ? meter.parentMeter.toString() : null,
    initialReading: meter.initialReading ?? 0,
    initialReadingDate: meter.initialReadingDate
      ? new Date(meter.initialReadingDate).toISOString()
      : null,
    lastReading: meter.lastReading ?? null,
    lastReadingDate: meter.lastReadingDate ? new Date(meter.lastReadingDate).toISOString() : null,
    /** What the next period starts from — no previous reading is ever typed. */
    nextPreviousReading: baselineReading(meter),
    status: meter.status,
    notes: meter.notes ?? '',
  }
}

/* --------------------------- configuration ---------------------------- */

export async function getUtilityConfig(req: Request, res: Response) {
  const org = orgId(req)
  const property = await propertyOrThrow(org, req.params.id)
  const config = await configForProperty(org, property._id)
  res.json(serializeConfig(config))
}

export async function updateUtilityConfig(req: Request, res: Response) {
  const org = orgId(req)
  const property = await propertyOrThrow(org, req.params.id)
  const input = utilityConfigSchema.parse(req.body)
  const config = await configForProperty(org, property._id)

  config.method = input.method
  config.electricity = input.electricity
  config.water = input.water
  config.common = input.common
  config.dueDayOfMonth = input.dueDayOfMonth
  config.updatedBy = new Types.ObjectId(req.auth!.sub)
  await config.save()

  res.json(serializeConfig(config))
}

/* ------------------------------- meters -------------------------------- */

export async function listMeters(req: Request, res: Response) {
  const org = orgId(req)
  const filter: Record<string, unknown> = { org }
  if (typeof req.query.propertyId === 'string' && Types.ObjectId.isValid(req.query.propertyId)) {
    filter.property = new Types.ObjectId(req.query.propertyId)
  }

  const meters = (await Meter.find(filter)).sort(
    (a, b) =>
      // Mains first, then by utility, then by the numbering in the serial.
      Number(a.scope === 'sub') - Number(b.scope === 'sub') ||
      a.kind.localeCompare(b.kind) ||
      compareNatural(a.label, b.label)
  )
  const unitIds = meters.map((m) => m.unit).filter(Boolean) as Types.ObjectId[]
  const [units, tenancies] = await Promise.all([
    Unit.find({ _id: { $in: unitIds } }).select('label'),
    Tenancy.find({ unit: { $in: unitIds }, occupancy: { $ne: 'vacated' } }).select('unit user'),
  ])
  const users = await User.find({ _id: { $in: tenancies.map((t) => t.user) } }).select('name')

  const unitLabel = new Map(units.map((u) => [u._id.toString(), u.label]))
  const nameByUser = new Map(users.map((u) => [u._id.toString(), u.name]))
  const tenantByUnit = new Map(
    tenancies.map((t) => [t.unit?.toString() ?? '', nameByUser.get(t.user.toString()) ?? null])
  )

  res.json(
    meters.map((m) =>
      serializeMeter(
        m,
        m.unit ? unitLabel.get(m.unit.toString()) : null,
        m.unit ? tenantByUnit.get(m.unit.toString()) : null
      )
    )
  )
}

export async function createMeter(req: Request, res: Response) {
  const org = orgId(req)
  const input = createMeterSchema.parse(req.body)
  const property = await propertyOrThrow(org, input.propertyId)

  if (input.scope === 'sub') {
    if (!input.unitId) throw new HttpError(400, 'Choose the unit this sub-meter serves.')
    const unit = await Unit.findOne({ _id: input.unitId, org, property: property._id })
    if (!unit) throw new HttpError(404, 'Unit not found in this property.')
    const existing = await Meter.findOne({
      org,
      unit: unit._id,
      kind: input.kind,
      scope: 'sub',
      status: 'active',
    })
    if (existing) {
      throw new HttpError(409, `That unit already has an active ${input.kind} sub-meter.`)
    }
  }
  // A property may be fed by several provider connections, so any number of
  // main meters per utility is allowed — each is billed on its own reading.

  if (input.parentMeterId) {
    const parent = await Meter.findOne({
      _id: input.parentMeterId,
      org,
      property: property._id,
      scope: 'main',
    })
    if (!parent) throw new HttpError(404, 'That main meter was not found in this property.')
  }

  const meter = await Meter.create({
    org,
    property: property._id,
    kind: input.kind,
    scope: input.scope,
    label: input.label,
    unit: input.scope === 'sub' ? input.unitId : null,
    parentMeter: input.scope === 'sub' ? (input.parentMeterId ?? null) : null,
    initialReading: input.initialReading,
    initialReadingDate: input.initialReadingDate ?? new Date(),
    notes: input.notes,
  })

  res.status(201).json(serializeMeter(meter))
}

export async function updateMeter(req: Request, res: Response) {
  const org = orgId(req)
  const input = updateMeterSchema.parse(req.body)
  const meter = await Meter.findOne({ _id: req.params.id, org })
  if (!meter) throw new HttpError(404, 'Meter not found.')

  if (input.label) meter.label = input.label
  if (input.unitId !== undefined && meter.scope === 'sub') {
    if (input.unitId) {
      const unit = await Unit.findOne({ _id: input.unitId, org, property: meter.property })
      if (!unit) throw new HttpError(404, 'Unit not found in this property.')
    }
    meter.unit = input.unitId ? new Types.ObjectId(input.unitId) : null
  }
  if (input.parentMeterId !== undefined && meter.scope === 'sub') {
    if (input.parentMeterId) {
      const parent = await Meter.findOne({
        _id: input.parentMeterId,
        org,
        property: meter.property,
        scope: 'main',
      })
      if (!parent) throw new HttpError(404, 'That main meter was not found in this property.')
    }
    meter.parentMeter = input.parentMeterId ? new Types.ObjectId(input.parentMeterId) : null
  }
  if (input.initialReading !== undefined) {
    // Only meaningful before the first finalized reading — after that the
    // baseline comes from the carried-forward reading.
    if (meter.lastReading !== null && meter.lastReading !== undefined) {
      throw new HttpError(
        409,
        'This meter has already been billed. The baseline now carries forward from the last finalized reading.'
      )
    }
    meter.initialReading = input.initialReading
  }
  if (input.initialReadingDate) meter.initialReadingDate = input.initialReadingDate
  if (input.status) meter.status = input.status
  if (input.notes !== undefined) meter.notes = input.notes
  await meter.save()

  res.json(serializeMeter(meter))
}

export async function deleteMeter(req: Request, res: Response) {
  const org = orgId(req)
  const meter = await Meter.findOne({ _id: req.params.id, org })
  if (!meter) throw new HttpError(404, 'Meter not found.')

  const finalized = await MeterReading.countDocuments({ meter: meter._id, status: 'finalized' })
  if (finalized > 0) {
    throw new HttpError(
      409,
      'This meter has finalized readings and cannot be deleted. Mark it inactive instead.'
    )
  }
  await MeterReading.deleteMany({ meter: meter._id })
  await meter.deleteOne()
  res.status(204).end()
}

/* ----------------------------- billing runs ---------------------------- */

interface RunTenantRow {
  tenancyId: string
  userId: string
  name: string
  roomNumber: string
  meterId: string | null
  meterLabel: string | null
  /** Which main connection feeds this tenant's sub-meter, if it is tied to one. */
  parentMeterId: string | null
  parentMeterLabel: string | null
  previousReading: number | null
  currentReading: number | null
  overrideReason: string
  waterMeterId: string | null
  waterMeterLabel: string | null
  waterPreviousReading: number | null
  waterCurrentReading: number | null
  waterOverrideReason: string
}

/** One main meter's row in the monthly billing screen. */
interface MainMeterRow {
  meterId: string
  label: string
  kind: 'electricity' | 'water' | 'common'
  previousReading: number | null
  currentReading: number | null
  units: number | null
  amount: number | null
}

/**
 * Everything a run needs, gathered once: the property's meters, its active
 * tenancies, and the readings saved for this period. Previous readings come
 * from the carry-forward baseline for drafts, and from the frozen reading rows
 * for finalized runs — so a finalized bill never shifts.
 */
async function loadRunContext(run: BillingRunDoc) {
  const org = run.org as Types.ObjectId
  const [meters, tenancies] = await Promise.all([
    Meter.find({ org, property: run.property, status: 'active' }),
    Tenancy.find({ org, property: run.property, occupancy: { $ne: 'vacated' } }),
  ])
  // Room numbers read as numbers, so 2 comes before 10.
  tenancies.sort((a, b) => compareNatural(a.roomNumber, b.roomNumber))

  const users = await User.find({ _id: { $in: tenancies.map((t) => t.user) } }).select('name')
  const nameByUser = new Map(users.map((u) => [u._id.toString(), u.name]))

  const readings = await MeterReading.find({ period: run.period, property: run.property })
  const readingByMeter = new Map(readings.map((r) => [r.meter.toString(), r]))

  const finalized = run.status === 'finalized'
  const previousFor = (meter: MeterDoc) => {
    const saved = readingByMeter.get(meter._id.toString())
    if (finalized && saved) return saved.previousReading
    return baselineReading(meter)
  }

  // A property can be fed by several connections, so every kind is a list.
  const savedMain = new Map(
    (run.mains ?? []).map((m) => [m.meter.toString(), m] as const)
  )

  const mainsOf = (
    kind: 'electricity' | 'water' | 'common'
  ): { meters: MeterDoc[]; rows: MainMeterRow[] } => {
    const found = meters.filter((m) => m.scope === 'main' && m.kind === kind)
    return {
      meters: found,
      rows: found.map((meter) => {
        const id = meter._id.toString()
        const reading = readingByMeter.get(id)
        const stored = savedMain.get(id)
        return {
          meterId: id,
          label: meter.label,
          kind,
          previousReading: previousFor(meter),
          currentReading: reading?.currentReading ?? stored?.currentReading ?? null,
          units: stored?.units ?? null,
          amount: stored?.amount ?? null,
        }
      }),
    }
  }

  const mainElectricity = mainsOf('electricity')
  const mainWater = mainsOf('water')
  const mainCommon = mainsOf('common')

  const subFor = (unitId: string | undefined, kind: 'electricity' | 'water') =>
    meters.find((m) => m.scope === 'sub' && m.kind === kind && m.unit?.toString() === unitId) ?? null

  const tenants: RunTenantRow[] = tenancies.map((t) => {
    const unitId = t.unit?.toString()
    const eMeter = subFor(unitId, 'electricity')
    const wMeter = subFor(unitId, 'water')
    const eSaved = eMeter ? readingByMeter.get(eMeter._id.toString()) : undefined
    const wSaved = wMeter ? readingByMeter.get(wMeter._id.toString()) : undefined
    return {
      tenancyId: t._id.toString(),
      userId: t.user.toString(),
      name: nameByUser.get(t.user.toString()) ?? 'Tenant',
      roomNumber: t.roomNumber,
      meterId: eMeter?._id.toString() ?? null,
      meterLabel: eMeter?.label ?? null,
      parentMeterId: eMeter?.parentMeter ? eMeter.parentMeter.toString() : null,
      parentMeterLabel: eMeter?.parentMeter
        ? (meters.find((m) => m._id.toString() === eMeter.parentMeter?.toString())?.label ?? null)
        : null,
      previousReading: eMeter ? previousFor(eMeter) : null,
      currentReading: eSaved?.currentReading ?? null,
      overrideReason: eSaved?.overrideReason ?? '',
      waterMeterId: wMeter?._id.toString() ?? null,
      waterMeterLabel: wMeter?.label ?? null,
      waterPreviousReading: wMeter ? previousFor(wMeter) : null,
      waterCurrentReading: wSaved?.currentReading ?? null,
      waterOverrideReason: wSaved?.overrideReason ?? '',
    }
  })

  return { meters, tenancies, tenants, mainElectricity, mainWater, mainCommon, readingByMeter }
}

type RunContext = Awaited<ReturnType<typeof loadRunContext>>

/** One connection's unsaved figures, as sent by the billing screen. */
type DraftMain = NonNullable<NonNullable<SaveRunInput['electricity']>['mains']>[number]

/**
 * Build the engine input for a run and calculate it.
 *
 * `draft` holds figures the owner has typed but not saved yet. Passing it makes
 * this a what-if calculation over unsaved values — the screen can show live
 * numbers while the engine stays the only thing that computes them.
 */
function previewRun(run: BillingRunDoc, ctx: RunContext, draft?: SaveRunInput) {
  const config = toEngineConfig(run.configSnapshot as ConfigLike)

  const draftTenant = (tenancyId: string) =>
    draft?.tenants?.find((t) => t.tenancyId === tenancyId)

  /** Unsaved value if the owner typed one, otherwise what is stored. */
  const pick = <T,>(typed: T | undefined, stored: T): T => (typed === undefined ? stored : typed)

  const tenantInputs: TenantInput[] = ctx.tenants.map((t) => {
    const typed = draftTenant(t.tenancyId)
    const currentReading = pick(typed?.currentReading, t.currentReading)
    const waterCurrentReading = pick(typed?.waterCurrentReading, t.waterCurrentReading)
    return {
      tenancyId: t.tenancyId,
      name: t.name,
      roomNumber: t.roomNumber,
      electricity:
        t.meterId || currentReading !== null
          ? {
              previousReading: t.previousReading,
              currentReading,
              overrideReason: pick(typed?.overrideReason, t.overrideReason),
            }
          : undefined,
      water:
        t.waterMeterId || waterCurrentReading !== null
          ? {
              previousReading: t.waterPreviousReading,
              currentReading: waterCurrentReading,
              overrideReason: pick(typed?.waterOverrideReason, t.waterOverrideReason),
            }
          : undefined,
      parentMeterId: t.parentMeterId,
    }
  })

  // Each main meter is its own connection with its own reading pair and bill.
  const toMainInputs = (rows: MainMeterRow[], typedRows?: { mains?: DraftMain[] }) =>
    rows.map((row) => {
      const typed = typedRows?.mains?.find((m) => m.meterId === row.meterId)
      const currentReading = pick(typed?.currentReading, row.currentReading)
      let units = pick(typed?.units, row.units)
      // Units follow the reading pair unless they were typed in directly.
      if (
        (units === null || units === undefined) &&
        currentReading !== null &&
        currentReading !== undefined
      ) {
        units = Math.max(0, currentReading - (row.previousReading ?? 0))
      }
      return {
        meterId: row.meterId,
        label: row.label,
        previousReading: row.previousReading,
        currentReading,
        units: units ?? null,
        amount: pick(typed?.amount, row.amount),
      }
    })

  const input: RunInput = {
    config,
    electricity: {
      mains: toMainInputs(ctx.mainElectricity.rows, draft?.electricity),
      // Used only when the property has no main electricity meter recorded.
      mainPreviousReading: run.electricity?.mainPreviousReading ?? null,
      mainCurrentReading: pick(
        draft?.electricity?.mainCurrentReading,
        run.electricity?.mainCurrentReading ?? null
      ),
      mainUnits: pick(draft?.electricity?.mainUnits, run.electricity?.mainUnits ?? null),
      mainAmount: pick(draft?.electricity?.mainAmount, run.electricity?.mainAmount ?? null),
    },
    water: {
      mains: toMainInputs(ctx.mainWater.rows, draft?.water),
      previousReading: run.water?.previousReading ?? null,
      currentReading: pick(draft?.water?.currentReading, run.water?.currentReading ?? null),
      totalAmount: pick(draft?.water?.totalAmount, run.water?.totalAmount ?? null),
    },
    common: {
      mains: toMainInputs(ctx.mainCommon.rows, draft?.common),
      previousReading: run.common?.previousReading ?? null,
      currentReading: pick(draft?.common?.currentReading, run.common?.currentReading ?? null),
      totalAmount: pick(draft?.common?.totalAmount, run.common?.totalAmount ?? null),
    },
    tenants: tenantInputs,
  }

  const result = calculateRun(input)

  // Meter-assignment problems the engine cannot see (it only gets readings).
  const extra: Issue[] = []
  if (config.electricity.mode === 'metered') {
    for (const t of ctx.tenants) {
      if (!t.meterId) {
        extra.push({
          level: 'blocking',
          code: 'meter-missing',
          message: `${t.name} (${t.roomNumber}) has no electricity sub-meter assigned.`,
          tenancyId: t.tenancyId,
        })
      }
    }
  }
  if (config.water.mode === 'metered' && config.water.allocation === 'submeter') {
    for (const t of ctx.tenants) {
      if (!t.waterMeterId) {
        extra.push({
          level: 'blocking',
          code: 'water-meter-missing',
          message: `${t.name} (${t.roomNumber}) has no water sub-meter assigned.`,
          tenancyId: t.tenancyId,
        })
      }
    }
  }

  const issues = [...extra, ...result.issues]
  return {
    ...result,
    issues,
    canFinalize: result.tenants.length > 0 && !issues.some((i) => i.level === 'blocking'),
  }
}

function serializeRun(run: BillingRunDoc) {
  return {
    id: run._id.toString(),
    propertyId: run.property.toString(),
    propertyName: run.propertyName,
    period: run.period,
    periodLabel: run.periodLabel,
    status: run.status,
    dueDate: run.dueDate.toISOString(),
    config: toEngineConfig(run.configSnapshot as ConfigLike),
    mains: (run.mains ?? []).map((m) => ({
      meterId: m.meter.toString(),
      kind: m.kind,
      label: m.label ?? '',
      previousReading: m.previousReading ?? null,
      currentReading: m.currentReading ?? null,
      units: m.units ?? null,
      amount: m.amount ?? null,
      rate: m.rate ?? null,
    })),
    electricity: {
      mainPreviousReading: run.electricity?.mainPreviousReading ?? null,
      mainCurrentReading: run.electricity?.mainCurrentReading ?? null,
      mainUnits: run.electricity?.mainUnits ?? null,
      mainAmount: run.electricity?.mainAmount ?? null,
      rate: run.electricity?.rate ?? null,
    },
    water: {
      previousReading: run.water?.previousReading ?? null,
      currentReading: run.water?.currentReading ?? null,
      consumption: run.water?.consumption ?? null,
      totalAmount: run.water?.totalAmount ?? null,
    },
    common: {
      previousReading: run.common?.previousReading ?? null,
      currentReading: run.common?.currentReading ?? null,
      consumption: run.common?.consumption ?? null,
      totalAmount: run.common?.totalAmount ?? null,
    },
    totals: {
      electricity: run.totals?.electricity ?? 0,
      water: run.totals?.water ?? 0,
      common: run.totals?.common ?? 0,
      grand: run.totals?.grand ?? 0,
      tenantCount: run.totals?.tenantCount ?? 0,
    },
    audit: (run.audit ?? []).map((a) => ({
      action: a.action,
      byName: a.byName ?? '',
      at: a.at ? new Date(a.at).toISOString() : null,
      reason: a.reason ?? '',
      details: a.details ?? '',
    })),
    finalizedAt: run.finalizedAt ? run.finalizedAt.toISOString() : null,
    createdAt: run.createdAt?.toISOString?.() ?? null,
  }
}

export async function listBillingRuns(req: Request, res: Response) {
  const org = orgId(req)
  const filter: Record<string, unknown> = { org }
  if (typeof req.query.propertyId === 'string' && Types.ObjectId.isValid(req.query.propertyId)) {
    filter.property = new Types.ObjectId(req.query.propertyId)
  }
  const runs = await BillingRun.find(filter).sort({ period: -1, createdAt: -1 }).limit(200)
  const counts = await UtilityBill.aggregate<{ _id: Types.ObjectId; count: number }>([
    { $match: { run: { $in: runs.map((r) => r._id) } } },
    { $group: { _id: '$run', count: { $sum: 1 } } },
  ])
  const billCount = new Map(counts.map((c) => [c._id.toString(), c.count]))

  res.json(
    runs.map((r) => ({
      ...serializeRun(r),
      billCount: billCount.get(r._id.toString()) ?? 0,
    }))
  )
}

export async function openBillingRun(req: Request, res: Response) {
  const org = orgId(req)
  const input = openRunSchema.parse(req.body)
  const property = await propertyOrThrow(org, input.propertyId)

  const existing = await BillingRun.findOne({ org, property: property._id, period: input.period })
  if (existing) {
    // Opening an existing period simply returns it — draft to continue editing,
    // finalized so the caller can show the history instead.
    const ctx = await loadRunContext(existing)
    return res.json(await runResponse(existing, ctx))
  }

  const config = await configForProperty(org, property._id)
  const [year, month] = input.period.split('-').map(Number)
  const dueDate = input.dueDate ?? new Date(year, month - 1, config.dueDayOfMonth ?? 10)

  const openedBy = await actorName(req)
  const run = await BillingRun.create({
    org,
    property: property._id,
    propertyName: property.name,
    period: input.period,
    periodLabel: periodLabelFor(input.period),
    status: 'draft',
    dueDate,
    configSnapshot: snapshotOf(config),
    createdBy: req.auth!.sub,
    audit: [
      {
        action: 'opened',
        by: req.auth!.sub,
        byName: openedBy,
        at: new Date(),
        details: `Draft opened for ${periodLabelFor(input.period)}`,
      },
    ],
  })

  // Seed each connection's carried-forward previous reading onto the run.
  const ctx = await loadRunContext(run)
  run.mains.splice(0, run.mains.length)
  for (const row of [...ctx.mainElectricity.rows, ...ctx.mainWater.rows, ...ctx.mainCommon.rows]) {
    run.mains.push({
      meter: new Types.ObjectId(row.meterId),
      kind: row.kind,
      label: row.label,
      previousReading: row.previousReading,
      currentReading: null,
      units: null,
      amount: null,
      rate: null,
    })
  }
  await run.save()

  res.status(201).json(await runResponse(run, ctx))
}

async function runResponse(run: BillingRunDoc, ctx: RunContext) {
  const preview = previewRun(run, ctx)
  const bills =
    run.status === 'finalized'
      ? (await UtilityBill.find({ run: run._id })).sort((a, b) =>
          compareNatural(a.roomNumber, b.roomNumber)
        )
      : []
  return {
    run: serializeRun(run),
    mains: {
      electricity: ctx.mainElectricity.rows,
      water: ctx.mainWater.rows,
      common: ctx.mainCommon.rows,
    },
    tenants: ctx.tenants,
    preview,
    bills: bills.map(serializeUtilityBill),
  }
}

async function runOrThrow(org: Types.ObjectId, id: string) {
  if (!Types.ObjectId.isValid(id)) throw new HttpError(404, 'Billing run not found.')
  const run = await BillingRun.findOne({ _id: id, org })
  if (!run) throw new HttpError(404, 'Billing run not found.')
  return run
}

export async function getBillingRun(req: Request, res: Response) {
  const org = orgId(req)
  const run = await runOrThrow(org, req.params.id)
  if (await syncDraftConfig(run, org)) await run.save()
  const ctx = await loadRunContext(run)
  res.json(await runResponse(run, ctx))
}

/**
 * What-if calculation over values the owner is still typing. Writes nothing —
 * it exists so the screen can show live figures without the frontend ever
 * computing a charge itself.
 */
export async function previewBillingRun(req: Request, res: Response) {
  const org = orgId(req)
  const draft = saveRunSchema.parse(req.body)
  const run = await runOrThrow(org, req.params.id)
  // In-memory only: a what-if calculation must not write anything.
  await syncDraftConfig(run, org)
  const ctx = await loadRunContext(run)

  // A finalized run shows what was issued, never a what-if.
  const preview = previewRun(run, ctx, run.status === 'finalized' ? undefined : draft)
  res.json({ preview })
}

/** Save draft inputs: main bill figures and each tenant's current reading. */
export async function saveBillingRun(req: Request, res: Response) {
  const org = orgId(req)
  const input = saveRunSchema.parse(req.body)
  const run = await runOrThrow(org, req.params.id)
  if (run.status === 'finalized') {
    throw new HttpError(409, 'This bill is finalized. Reopen it before making changes.')
  }
  await syncDraftConfig(run, org)

  const ctx = await loadRunContext(run)
  const userId = new Types.ObjectId(req.auth!.sub)

  if (input.dueDate) run.dueDate = input.dueDate

  /**
   * Save each main meter's figures. A property may have several connections per
   * utility, so every entry is matched to its meter, its reading is stored, and
   * the property totals are re-summed from the parts.
   */
  const saveMains = async (
    kind: 'electricity' | 'water' | 'common',
    entries: { meterId: string; currentReading?: number | null; units?: number | null; amount?: number | null }[]
  ) => {
    const rows = kind === 'electricity' ? ctx.mainElectricity : kind === 'water' ? ctx.mainWater : ctx.mainCommon
    for (const entry of entries) {
      const row = rows.rows.find((r) => r.meterId === entry.meterId)
      const meter = rows.meters.find((m) => m._id.toString() === entry.meterId)
      if (!row || !meter) continue

      const previous = row.previousReading ?? 0
      let current = row.currentReading
      if (entry.currentReading !== undefined) {
        current = entry.currentReading
        if (entry.currentReading === null) {
          await MeterReading.deleteOne({ meter: meter._id, period: run.period, status: 'draft' })
        } else {
          await upsertReading(run, meter, {
            previousReading: previous,
            currentReading: entry.currentReading,
            recordedBy: userId,
          })
        }
      }

      let units = entry.units !== undefined ? entry.units : row.units
      // Derive units from the reading pair whenever they were not typed in.
      if ((units === null || units === undefined) && current !== null && current !== undefined) {
        units = Math.max(0, current - previous)
      }
      const amount = entry.amount !== undefined ? entry.amount : row.amount

      const existing = (run.mains ?? []).find((m) => m.meter.toString() === entry.meterId)
      if (existing) {
        existing.previousReading = previous
        existing.currentReading = current ?? null
        existing.units = units ?? null
        existing.amount = amount ?? null
        existing.label = meter.label
      } else {
        run.mains.push({
          meter: meter._id,
          kind,
          label: meter.label,
          previousReading: previous,
          currentReading: current ?? null,
          units: units ?? null,
          amount: amount ?? null,
          rate: null,
        })
      }
    }
  }

  const sumOf = (kind: 'electricity' | 'water' | 'common', field: 'units' | 'amount') => {
    const rows = (run.mains ?? []).filter((m) => m.kind === kind)
    if (rows.length === 0) return null
    const values = rows.map((m) => m[field]).filter((v): v is number => v !== null && v !== undefined)
    return values.length ? values.reduce((sum, v) => sum + v, 0) : null
  }

  /* main electricity */
  if (input.electricity) {
    if (input.electricity.mains?.length) await saveMains('electricity', input.electricity.mains)

    if (ctx.mainElectricity.meters.length > 0) {
      electricityOf(run).mainUnits = sumOf('electricity', 'units')
      electricityOf(run).mainAmount = sumOf('electricity', 'amount')
      electricityOf(run).mainPreviousReading = ctx.mainElectricity.rows[0]?.previousReading ?? null
      electricityOf(run).mainCurrentReading = ctx.mainElectricity.rows[0]?.currentReading ?? null
    } else {
      // No main meter recorded — the owner types the property total directly.
      if (input.electricity.mainCurrentReading !== undefined) {
        electricityOf(run).mainCurrentReading = input.electricity.mainCurrentReading
      }
      if (input.electricity.mainUnits !== undefined) {
        electricityOf(run).mainUnits = input.electricity.mainUnits
      }
      if (input.electricity.mainAmount !== undefined) {
        electricityOf(run).mainAmount = input.electricity.mainAmount
      }
    }
  }

  /* water */
  if (input.water) {
    if (input.water.mains?.length) await saveMains('water', input.water.mains)

    if (ctx.mainWater.meters.length > 0) {
      waterOf(run).totalAmount = sumOf('water', 'amount')
      waterOf(run).consumption = sumOf('water', 'units')
      waterOf(run).previousReading = ctx.mainWater.rows[0]?.previousReading ?? null
      waterOf(run).currentReading = ctx.mainWater.rows[0]?.currentReading ?? null
    } else {
      if (input.water.currentReading !== undefined) {
        waterOf(run).currentReading = input.water.currentReading
      }
      if (input.water.totalAmount !== undefined) waterOf(run).totalAmount = input.water.totalAmount
    }
  }

  /* common */
  if (input.common) {
    if (input.common.mains?.length) await saveMains('common', input.common.mains)

    if (ctx.mainCommon.meters.length > 0) {
      commonOf(run).totalAmount = sumOf('common', 'amount')
      commonOf(run).consumption = sumOf('common', 'units')
      commonOf(run).previousReading = ctx.mainCommon.rows[0]?.previousReading ?? null
      commonOf(run).currentReading = ctx.mainCommon.rows[0]?.currentReading ?? null
    } else {
      if (input.common.currentReading !== undefined) {
        commonOf(run).currentReading = input.common.currentReading
      }
      if (input.common.totalAmount !== undefined) commonOf(run).totalAmount = input.common.totalAmount
    }
  }

  /* tenant sub-meter readings */
  for (const entry of input.tenants ?? []) {
    const row = ctx.tenants.find((t) => t.tenancyId === entry.tenancyId)
    if (!row) continue

    if (entry.currentReading !== undefined && row.meterId) {
      const meter = ctx.meters.find((m) => m._id.toString() === row.meterId)
      if (meter) {
        if (entry.currentReading === null) {
          await MeterReading.deleteOne({ meter: meter._id, period: run.period, status: 'draft' })
        } else {
          await upsertReading(run, meter, {
            previousReading: row.previousReading ?? 0,
            currentReading: entry.currentReading,
            overrideReason: entry.overrideReason ?? '',
            tenancy: new Types.ObjectId(entry.tenancyId),
            recordedBy: userId,
          })
        }
      }
    }

    if (entry.waterCurrentReading !== undefined && row.waterMeterId) {
      const meter = ctx.meters.find((m) => m._id.toString() === row.waterMeterId)
      if (meter) {
        if (entry.waterCurrentReading === null) {
          await MeterReading.deleteOne({ meter: meter._id, period: run.period, status: 'draft' })
        } else {
          await upsertReading(run, meter, {
            previousReading: row.waterPreviousReading ?? 0,
            currentReading: entry.waterCurrentReading,
            overrideReason: entry.waterOverrideReason ?? '',
            tenancy: new Types.ObjectId(entry.tenancyId),
            recordedBy: userId,
          })
        }
      }
    }
  }

  run.audit.push({
    action: 'saved',
    by: userId,
    byName: await actorName(req),
    at: new Date(),
    reason: '',
    details: 'Draft readings/amounts updated',
  })
  await run.save()

  const fresh = await loadRunContext(run)
  res.json(await runResponse(run, fresh))
}

async function upsertReading(
  run: BillingRunDoc,
  meter: MeterDoc,
  data: {
    previousReading: number
    currentReading: number
    overrideReason?: string
    tenancy?: Types.ObjectId | null
    recordedBy: Types.ObjectId
  }
) {
  const consumption =
    data.currentReading < data.previousReading
      ? data.currentReading // accepted meter reset — the new meter starts from 0
      : data.currentReading - data.previousReading

  await MeterReading.findOneAndUpdate(
    { meter: meter._id, period: run.period },
    {
      $set: {
        org: run.org,
        property: run.property,
        tenancy: data.tenancy ?? null,
        billingRun: run._id,
        periodLabel: run.periodLabel,
        previousReading: data.previousReading,
        currentReading: data.currentReading,
        consumption,
        overrideReason: data.overrideReason ?? '',
        recordedBy: data.recordedBy,
        status: 'draft',
      },
      $setOnInsert: { readingDate: new Date() },
    },
    { upsert: true, new: true }
  )
}

/* ------------------------------ finalize ------------------------------- */

function serializeUtilityBill(bill: {
  _id: Types.ObjectId
  run: Types.ObjectId
  tenancy: Types.ObjectId
  user: Types.ObjectId
  period: string
  periodLabel: string
  billNo: string
  dueDate: Date
  tenantName: string
  roomNumber: string
  propertyName: string
  propertyAddress: string
  electricity: unknown
  water: unknown
  common: unknown
  total: number
  propertyContext?: unknown
  status: string
  generatedByName: string
  generatedAt: Date
}) {
  return {
    id: bill._id.toString(),
    runId: bill.run.toString(),
    tenancyId: bill.tenancy.toString(),
    userId: bill.user.toString(),
    period: bill.period,
    periodLabel: bill.periodLabel,
    billNo: bill.billNo,
    dueDate: bill.dueDate.toISOString(),
    tenantName: bill.tenantName,
    roomNumber: bill.roomNumber,
    propertyName: bill.propertyName,
    propertyAddress: bill.propertyAddress,
    electricity: bill.electricity,
    water: bill.water,
    common: bill.common,
    total: bill.total,
    propertyContext: bill.propertyContext ?? null,
    status: bill.status,
    generatedByName: bill.generatedByName,
    generatedAt: bill.generatedAt ? new Date(bill.generatedAt).toISOString() : null,
  }
}

export async function finalizeBillingRun(req: Request, res: Response) {
  const org = orgId(req)
  const run = await runOrThrow(org, req.params.id)
  if (run.status === 'finalized') throw new HttpError(409, 'This bill has already been finalized.')
  // Bill the configuration as it stands now; finalizing is what freezes it.
  await syncDraftConfig(run, org)

  const ctx = await loadRunContext(run)
  const preview = previewRun(run, ctx)
  if (!preview.canFinalize) {
    const first = preview.issues.find((i) => i.level === 'blocking')
    throw new HttpError(400, first?.message ?? 'This bill is not ready to finalize.')
  }

  // Nobody may be billed twice for the same period.
  const clash = await UtilityBill.findOne({
    tenancy: { $in: ctx.tenants.map((t) => new Types.ObjectId(t.tenancyId)) },
    period: run.period,
  })
  if (clash) {
    throw new HttpError(
      409,
      `A utility bill already exists for ${clash.tenantName} in ${run.periodLabel}.`
    )
  }

  const [property, adminUser] = await Promise.all([
    Property.findById(run.property),
    User.findById(req.auth!.sub).select('name'),
  ])
  const address = property
    ? [property.addressLine, property.city, property.state, property.pincode]
        .filter(Boolean)
        .join(', ')
    : ''
  const generatedByName = adminUser?.name ?? ''
  const tenantById = new Map(ctx.tenants.map((t) => [t.tenancyId, t]))
  const yearMonth = run.period.replace('-', '')

  // The property-wide picture behind every bill in this run: what the main
  // meters recorded, what the provider charged, and how it divided.
  const connectionsOf = (rows: typeof preview.mains) =>
    rows.map((m) => ({
      label: m.label,
      previousReading: m.previousReading,
      currentReading: m.currentReading,
      units: m.units,
      amount: m.amount,
      rate: m.rate,
    }))

  const propertyContext = {
    electricity: {
      mainUnits: preview.mainUnits,
      mainAmount: preview.mains.reduce<number | null>(
        (sum, m) => (m.amount === null ? sum : (sum ?? 0) + m.amount),
        null
      ),
      rate: preview.rate,
      allocatedUnits: preview.electricityAllocation.allocatedUnits,
      remainingUnits: preview.electricityAllocation.remainingUnits,
      connections: connectionsOf(preview.mains),
    },
    water: {
      totalAmount: preview.waterTotal,
      consumption: preview.waterAllocation?.totalUnits ?? null,
      allocatedUnits: preview.waterAllocation?.allocatedUnits ?? null,
      remainingUnits: preview.waterAllocation?.remainingUnits ?? null,
      connections: connectionsOf(preview.waterMains),
    },
    common: {
      totalAmount: preview.commonTotal,
      consumption: preview.commonMains.reduce<number | null>(
        (sum, m) => (m.units === null ? sum : (sum ?? 0) + m.units),
        null
      ),
      connections: connectionsOf(preview.commonMains),
    },
    tenantCount: preview.totals.tenantCount,
  }

  let createdCount = 0

  for (const [index, result] of preview.tenants.entries()) {
    const row = tenantById.get(result.tenancyId)
    if (!row) continue

    const utilityBill = await UtilityBill.create({
      org,
      property: run.property,
      run: run._id,
      tenancy: new Types.ObjectId(result.tenancyId),
      user: new Types.ObjectId(row.userId),
      period: run.period,
      periodLabel: run.periodLabel,
      billNo: `UB-${yearMonth}-${String(index + 1).padStart(3, '0')}`,
      dueDate: run.dueDate,
      tenantName: result.name,
      roomNumber: result.roomNumber,
      propertyName: run.propertyName,
      propertyAddress: address,
      electricity: result.electricity,
      water: result.water,
      common: result.common,
      total: result.total,
      propertyContext,
      status: 'finalized',
      generatedBy: req.auth!.sub,
      generatedByName,
      generatedAt: new Date(),
    })

    // One ledger row per charged component, so dues, payments and the tenant's
    // existing bill screens keep working unchanged.
    const components: Array<['electricity' | 'water' | 'common', number]> = [
      ['electricity', result.electricity.amount],
      ['water', result.water.amount],
      ['common', result.common.amount],
    ]
    const billIds: Types.ObjectId[] = []
    for (const [type, amount] of components) {
      if (amount <= 0) continue
      const bill = await Bill.create({
        user: row.userId,
        org,
        type,
        period: run.periodLabel,
        amount,
        dueDate: run.dueDate,
        status: 'pending',
        receiptNo: receiptNo(type.slice(0, 4).toUpperCase()),
        source: 'utility',
        utilityBill: utilityBill._id,
      })
      billIds.push(bill._id)
    }
    utilityBill.bills = billIds
    await utilityBill.save()
    createdCount += 1
  }

  // Freeze the readings and carry each meter forward to the next period.
  const readings = await MeterReading.find({ period: run.period, property: run.property })
  for (const reading of readings) {
    reading.status = 'finalized'
    reading.billingRun = run._id
    await reading.save()
    await Meter.updateOne(
      { _id: reading.meter },
      { $set: { lastReading: reading.currentReading, lastReadingDate: reading.readingDate } }
    )
  }

  run.status = 'finalized'
  // Freeze each connection's own rate alongside the blended one.
  for (const resolved of preview.mains) {
    const stored = (run.mains ?? []).find((m) => m.meter.toString() === resolved.meterId)
    if (stored) {
      stored.units = resolved.units ?? stored.units
      stored.amount = resolved.amount ?? stored.amount
      stored.rate = resolved.rate ?? null
    }
  }
  electricityOf(run).rate = preview.rate
  electricityOf(run).mainUnits = preview.mainUnits ?? electricityOf(run).mainUnits
  run.totals = {
    electricity: preview.totals.electricity,
    water: preview.totals.water,
    common: preview.totals.common,
    grand: preview.totals.grand,
    tenantCount: preview.totals.tenantCount,
  }
  run.finalizedBy = new Types.ObjectId(req.auth!.sub)
  run.finalizedAt = new Date()
  run.audit.push({
    action: 'finalized',
    by: run.finalizedBy,
    byName: generatedByName,
    at: run.finalizedAt,
    reason: '',
    details: `${createdCount} bills generated · total ₹${preview.totals.grand}`,
  })
  await run.save()

  const fresh = await loadRunContext(run)
  res.json(await runResponse(run, fresh))
}

/** Undo a finalization — only while none of its bills have been paid. */
export async function reopenBillingRun(req: Request, res: Response) {
  const org = orgId(req)
  const { reason } = reopenRunSchema.parse(req.body)
  const run = await runOrThrow(org, req.params.id)
  if (run.status !== 'finalized') throw new HttpError(409, 'This bill is already a draft.')

  const utilityBills = await UtilityBill.find({ run: run._id })
  const billIds = utilityBills.flatMap((b) => b.bills)
  const paid = await Bill.countDocuments({ _id: { $in: billIds }, paidOn: { $ne: null } })
  if (paid > 0) {
    throw new HttpError(
      409,
      'Some of these bills are already paid. Reversing a paid bill is not supported — raise an adjustment instead.'
    )
  }

  await Bill.deleteMany({ _id: { $in: billIds } })
  await UtilityBill.deleteMany({ run: run._id })

  // Roll the carry-forward back so the next draft starts where this one did.
  const readings = await MeterReading.find({ period: run.period, property: run.property })
  for (const reading of readings) {
    reading.status = 'draft'
    await reading.save()
    await Meter.updateOne(
      { _id: reading.meter },
      { $set: { lastReading: reading.previousReading, lastReadingDate: null } }
    )
  }

  const adminUser = await User.findById(req.auth!.sub).select('name')
  run.status = 'draft'
  run.finalizedBy = null
  run.finalizedAt = null
  run.audit.push({
    action: 'reopened',
    by: new Types.ObjectId(req.auth!.sub),
    byName: adminUser?.name ?? '',
    at: new Date(),
    reason,
    details: `${utilityBills.length} bills withdrawn`,
  })
  await run.save()

  const ctx = await loadRunContext(run)
  res.json(await runResponse(run, ctx))
}

/* --------------------------- bills + history --------------------------- */

export async function listUtilityBills(req: Request, res: Response) {
  const org = orgId(req)
  const filter: Record<string, unknown> = { org }
  if (typeof req.query.period === 'string' && req.query.period) filter.period = req.query.period
  const bills = (await UtilityBill.find(filter).sort({ period: -1 }).limit(500)).sort(
    (a, b) => b.period.localeCompare(a.period) || compareNatural(a.roomNumber, b.roomNumber)
  )
  res.json(bills.map(serializeUtilityBill))
}

export async function getUtilityBill(req: Request, res: Response) {
  const org = orgId(req)
  if (!Types.ObjectId.isValid(req.params.id)) throw new HttpError(404, 'Bill not found.')
  const bill = await UtilityBill.findOne({ _id: req.params.id, org })
  if (!bill) throw new HttpError(404, 'Bill not found.')
  const ledger = await Bill.find({ _id: { $in: bill.bills } })
  res.json({
    ...serializeUtilityBill(bill),
    payment: {
      paid: ledger.length > 0 && ledger.every((b) => !!b.paidOn),
      rows: ledger.map((b) => ({
        id: b._id.toString(),
        type: b.type,
        amount: b.amount,
        paidOn: b.paidOn ? b.paidOn.toISOString() : null,
        receiptNo: b.receiptNo,
      })),
    },
  })
}

/* ------------------------------- tenant -------------------------------- */

export async function listMyUtilityBills(req: Request, res: Response) {
  const userId = req.auth!.sub
  const bills = await UtilityBill.find({ user: userId, status: 'finalized' }).sort({ period: -1 })
  const ledger = await Bill.find({ utilityBill: { $in: bills.map((b) => b._id) } })
  const paidByBill = new Map<string, boolean>()
  for (const bill of bills) {
    const rows = ledger.filter((l) => l.utilityBill?.toString() === bill._id.toString())
    paidByBill.set(bill._id.toString(), rows.length > 0 && rows.every((r) => !!r.paidOn))
  }
  res.json(
    bills.map((b) => ({
      ...serializeUtilityBill(b),
      paid: paidByBill.get(b._id.toString()) ?? false,
    }))
  )
}

export async function getMyUtilityBill(req: Request, res: Response) {
  const userId = req.auth!.sub
  if (!Types.ObjectId.isValid(req.params.id)) throw new HttpError(404, 'Bill not found.')
  const bill = await UtilityBill.findOne({ _id: req.params.id, user: userId })
  if (!bill) throw new HttpError(404, 'Bill not found.')
  const ledger = await Bill.find({ _id: { $in: bill.bills } })
  res.json({
    ...serializeUtilityBill(bill),
    payment: {
      paid: ledger.length > 0 && ledger.every((b) => !!b.paidOn),
      rows: ledger.map((b) => ({
        id: b._id.toString(),
        type: b.type,
        amount: b.amount,
        paidOn: b.paidOn ? b.paidOn.toISOString() : null,
        receiptNo: b.receiptNo,
      })),
    },
  })
}
