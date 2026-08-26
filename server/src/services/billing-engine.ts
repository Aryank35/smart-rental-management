/**
 * Utility billing calculation engine.
 *
 * Pure functions: no database, no Express, no React. Everything the engine
 * needs arrives in `RunInput`, and everything the caller needs — per-tenant
 * amounts, the explanation strings shown to tenants, and the validation issues
 * blocking finalization — comes back in `RunResult`.
 *
 * This is the single source of truth for what a tenant owes. The API returns
 * its output verbatim and the frontend renders it; no charge is ever computed
 * in a component.
 */

export type ComponentMode = 'fixed' | 'metered' | 'none'
export type WaterAllocation = 'equal' | 'submeter'

export interface EngineConfig {
  electricity: {
    mode: ComponentMode
    fixedAmount: number
    rateSource: 'derived' | 'manual'
    manualRate: number
  }
  water: { mode: ComponentMode; fixedAmount: number; allocation: WaterAllocation }
  common: { mode: ComponentMode; fixedAmount: number }
}

export interface MeterInput {
  /** Null means "not entered yet" — that is a blocking issue, not a zero. */
  previousReading: number | null
  currentReading: number | null
  /** Set when the owner accepts a lower current reading (meter reset/replaced). */
  overrideReason?: string
}

/**
 * One of the property's main meters — a single provider connection. A property
 * may have several; each carries its own reading pair and its own bill amount,
 * so each can price at its own rate.
 */
export interface MainMeterInput {
  meterId: string
  label?: string
  previousReading?: number | null
  currentReading?: number | null
  /** Units billed. Derived from the reading pair when not given. */
  units?: number | null
  /** The amount on this connection's bill. */
  amount?: number | null
}

/** One sub-meter assigned to a tenant, and the connection that feeds it. */
export interface TenantMeterInput extends MeterInput {
  meterId: string
  label: string
  /**
   * The main meter this sub-meter hangs off. Its consumption is priced at that
   * connection's rate — never a property average.
   */
  parentMeterId?: string | null
}

export interface TenantInput {
  tenancyId: string
  name: string
  roomNumber: string
  /**
   * Every electricity sub-meter assigned to this tenant. A tenant is
   * responsible for all of them — a shop and a room on separate meters are two
   * entries here, each billed at its own connection's rate.
   */
  electricityMeters?: TenantMeterInput[]
  /** Every water sub-meter assigned to this tenant. */
  waterMeters?: TenantMeterInput[]
  /** Convenience for a single unnamed meter (used by tests and legacy callers). */
  electricity?: MeterInput
  water?: MeterInput
  parentMeterId?: string | null
}

export interface RunInput {
  config: EngineConfig
  electricity: {
    /** Every main electricity connection billed this period. */
    mains?: MainMeterInput[]
    /** Fallback when the property has no main meter recorded. */
    mainPreviousReading?: number | null
    mainCurrentReading?: number | null
    mainUnits?: number | null
    /** The final amount on the provider's bill. */
    mainAmount?: number | null
  }
  water: {
    mains?: MainMeterInput[]
    previousReading?: number | null
    currentReading?: number | null
    totalAmount?: number | null
  }
  common: {
    mains?: MainMeterInput[]
    previousReading?: number | null
    currentReading?: number | null
    totalAmount?: number | null
  }
  tenants: TenantInput[]
}

export interface Issue {
  /** 'blocking' stops finalization; 'warning' is shown but may be accepted. */
  level: 'blocking' | 'warning'
  code: string
  message: string
  tenancyId?: string
}

/** One sub-meter's contribution to a tenant's charge. */
export interface MeterLine {
  meterId: string
  label: string
  /** The connection that priced it. */
  connection: string | null
  connectionId: string | null
  previousReading: number | null
  currentReading: number | null
  consumption: number | null
  rate: number | null
  amount: number
}

export interface LineResult {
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

export interface TenantResult {
  tenancyId: string
  name: string
  roomNumber: string
  electricity: LineResult
  water: LineResult
  common: LineResult
  total: number
  /** True when this tenant is missing something required to bill them. */
  incomplete: boolean
}

export interface ResolvedMain {
  meterId: string
  label: string
  previousReading: number | null
  currentReading: number | null
  units: number | null
  amount: number | null
  /** This connection's own rate per unit (electricity, derived mode). */
  rate: number | null
  /** Units the sub-meters on this connection account for. */
  allocatedUnits: number | null
  /**
   * Units this connection recorded that no sub-meter accounts for — common-area
   * use and line loss. Negative means the sub-meters read higher than the main.
   */
  remainingUnits: number | null
}

/** How a utility's metered units divide between tenants and the property. */
export interface AllocationSummary {
  /** Every connection's units added up. */
  totalUnits: number | null
  /** Units accounted for by tenant sub-meters. */
  allocatedUnits: number
  /** Whatever the sub-meters do not account for. */
  remainingUnits: number | null
  /**
   * Consumption from sub-meters that are not tied to any connection, which is
   * only ambiguous when the property has more than one.
   */
  unattributedUnits: number
}

export interface RunResult {
  /**
   * The blended electricity rate: every connection's amount over every
   * connection's units. Tenants tied to a specific main use that main's rate.
   */
  rate: number | null
  rateSource: 'derived' | 'manual' | null
  mainUnits: number | null
  /** Electricity connections: per-connection units, amounts and rates. */
  mains: ResolvedMain[]
  /** Water connections billed this period. */
  waterMains: ResolvedMain[]
  /** Common-utility connections billed this period. */
  commonMains: ResolvedMain[]
  /** Total to distribute for water and common, whatever their source. */
  waterTotal: number | null
  commonTotal: number | null
  /** Electricity units: how much the sub-meters account for, and what is left. */
  electricityAllocation: AllocationSummary
  /** The same for water, when it is split by sub-meter. */
  waterAllocation: AllocationSummary | null
  tenants: TenantResult[]
  totals: { electricity: number; water: number; common: number; grand: number; tenantCount: number }
  issues: Issue[]
  /** Convenience: no blocking issues and at least one tenant. */
  canFinalize: boolean
}

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

export const money = (n: number) =>
  `₹${round2(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

const noLine = (): LineResult => ({
  method: 'none',
  previousReading: null,
  currentReading: null,
  consumption: null,
  amount: 0,
  details: 'Not applicable',
})

/**
 * Split `total` across `count` shares, rounded to paise, with the rounding
 * remainder going to the last share so the parts always sum to the total.
 */
export function splitEqually(total: number, count: number): number[] {
  if (count <= 0) return []
  const base = round2(total / count)
  const shares = Array.from({ length: count }, () => base)
  const drift = round2(total - base * count)
  shares[count - 1] = round2(shares[count - 1] + drift)
  return shares
}

/** Consumption for one meter, plus any issue the reading pair raises. */
export function readMeter(
  reading: MeterInput | undefined,
  context: { label: string; tenancyId?: string; required: boolean }
): { consumption: number | null; issues: Issue[] } {
  const issues: Issue[] = []
  if (!reading || reading.currentReading === null || reading.currentReading === undefined) {
    if (context.required) {
      issues.push({
        level: 'blocking',
        code: 'reading-missing',
        message: `${context.label}: reading required.`,
        tenancyId: context.tenancyId,
      })
    }
    return { consumption: null, issues }
  }

  const previous = reading.previousReading ?? 0
  const current = reading.currentReading

  if (current < previous) {
    if (!reading.overrideReason?.trim()) {
      issues.push({
        level: 'blocking',
        code: 'reading-decreased',
        message:
          `${context.label}: current reading (${current}) is lower than the previous ` +
          `reading (${previous}). Verify the reading, or record a meter reset/replacement reason.`,
        tenancyId: context.tenancyId,
      })
      return { consumption: null, issues }
    }
    // Accepted reset/replacement: the new meter starts from its own reading.
    issues.push({
      level: 'warning',
      code: 'reading-override',
      message: `${context.label}: meter reset accepted — ${reading.overrideReason.trim()}`,
      tenancyId: context.tenancyId,
    })
    return { consumption: round2(current), issues }
  }

  return { consumption: round2(current - previous), issues }
}

/**
 * Resolve one main meter's units and amount, deriving units from its reading
 * pair when they were not typed in.
 */
export function resolveMain(
  main: MainMeterInput,
  context: { kindLabel: string; requireAmount: boolean }
): { resolved: ResolvedMain; issues: Issue[] } {
  const issues: Issue[] = []
  const label = main.label || 'Main meter'

  let units = main.units ?? null
  if (units === null && main.currentReading !== null && main.currentReading !== undefined) {
    const read = readMeter(
      { previousReading: main.previousReading ?? 0, currentReading: main.currentReading },
      { label: `${context.kindLabel} ${label}`, required: true }
    )
    issues.push(...read.issues)
    units = read.consumption
  }

  const amount = main.amount ?? null
  if (context.requireAmount && (amount === null || amount <= 0)) {
    issues.push({
      level: 'blocking',
      code: 'main-bill-missing',
      message: `${context.kindLabel} ${label}: enter the amount on the provider’s bill.`,
    })
  }

  return {
    resolved: {
      meterId: main.meterId,
      label,
      previousReading: main.previousReading ?? null,
      currentReading: main.currentReading ?? null,
      units,
      amount,
      rate: null,
      allocatedUnits: null,
      remainingUnits: null,
    },
    issues,
  }
}

/**
 * Electricity rates for a metered run.
 *
 * A property may be fed by several provider connections. Each main meter is
 * priced on its own bill (`amount ÷ units`), and the blended rate — every
 * amount over every unit — covers tenants whose sub-meter is not tied to a
 * particular connection.
 */
export function resolveRates(
  config: EngineConfig,
  electricity: RunInput['electricity']
): {
  rate: number | null
  mainUnits: number | null
  mains: ResolvedMain[]
  ratesByMeter: Record<string, number>
  issues: Issue[]
} {
  const issues: Issue[] = []
  const ratesByMeter: Record<string, number> = {}

  // Fall back to the single untracked connection when no meters are recorded.
  const declared: MainMeterInput[] =
    electricity.mains && electricity.mains.length > 0
      ? electricity.mains
      : [
          {
            meterId: '',
            label: 'Main meter',
            previousReading: electricity.mainPreviousReading ?? null,
            currentReading: electricity.mainCurrentReading ?? null,
            units: electricity.mainUnits ?? null,
            amount: electricity.mainAmount ?? null,
          },
        ]

  const manual = config.electricity.rateSource === 'manual'

  const mains: ResolvedMain[] = []
  for (const main of declared) {
    const { resolved, issues: mainIssues } = resolveMain(main, {
      kindLabel: 'Electricity',
      requireAmount: !manual,
    })
    issues.push(...mainIssues)
    mains.push(resolved)
  }

  const totalUnits = mains.reduce<number | null>(
    (sum, m) => (m.units === null ? sum : (sum ?? 0) + m.units),
    null
  )

  if (manual) {
    const rate = config.electricity.manualRate
    if (!rate || rate <= 0) {
      issues.push({
        level: 'blocking',
        code: 'rate-missing',
        message: 'Electricity: enter the rate per unit.',
      })
      return { rate: null, mainUnits: totalUnits, mains, ratesByMeter, issues }
    }
    const flat = round2(rate)
    for (const m of mains) {
      m.rate = flat
      if (m.meterId) ratesByMeter[m.meterId] = flat
    }
    return { rate: flat, mainUnits: totalUnits, mains, ratesByMeter, issues }
  }

  // Derived: each connection prices on its own bill.
  for (const m of mains) {
    if (m.units === null || m.units <= 0) {
      issues.push({
        level: 'blocking',
        code: 'main-units-missing',
        message: `Electricity ${m.label}: enter the units for this period.`,
      })
      continue
    }
    if (m.amount === null || m.amount <= 0) continue // already reported above
    m.rate = round2(m.amount / m.units)
    if (m.meterId) ratesByMeter[m.meterId] = m.rate
  }

  const totalAmount = mains.reduce<number | null>(
    (sum, m) => (m.amount === null ? sum : (sum ?? 0) + m.amount),
    null
  )

  const blended =
    totalAmount !== null && totalAmount > 0 && totalUnits !== null && totalUnits > 0
      ? round2(totalAmount / totalUnits)
      : null

  return { rate: blended, mainUnits: totalUnits, mains, ratesByMeter, issues }
}

/** Total to distribute for water or common: every connection's bill added up. */
export function totalForCharge(
  charge: { mains?: MainMeterInput[]; totalAmount?: number | null },
  kindLabel: string
): { total: number | null; mains: ResolvedMain[]; consumption: number | null; issues: Issue[] } {
  const issues: Issue[] = []
  if (!charge.mains || charge.mains.length === 0) {
    return { total: charge.totalAmount ?? null, mains: [], consumption: null, issues }
  }

  const mains: ResolvedMain[] = []
  for (const main of charge.mains) {
    const { resolved, issues: mainIssues } = resolveMain(main, {
      kindLabel,
      requireAmount: false,
    })
    issues.push(...mainIssues)
    mains.push(resolved)
  }

  const summed = mains.reduce<number | null>(
    (sum, m) => (m.amount === null ? sum : (sum ?? 0) + m.amount),
    null
  )
  const consumption = mains.reduce<number | null>(
    (sum, m) => (m.units === null ? sum : (sum ?? 0) + m.units),
    null
  )
  // A typed total still wins when no per-connection amounts were entered.
  return { total: summed ?? charge.totalAmount ?? null, mains, consumption, issues }
}

/** Calculate every tenant's utility bill for one billing period. */
export function calculateRun(input: RunInput): RunResult {
  const { config, tenants } = input
  const issues: Issue[] = []

  if (tenants.length === 0) {
    issues.push({
      level: 'blocking',
      code: 'no-tenants',
      message: 'No active tenants in this property for this period.',
    })
  }

  /* ---------------- electricity ---------------- */

  let rate: number | null = null
  let rateSource: RunResult['rateSource'] = null
  let mainUnits: number | null = input.electricity.mainUnits ?? null
  let mains: ResolvedMain[] = []
  let ratesByMeter: Record<string, number> = {}

  if (config.electricity.mode === 'metered') {
    const resolved = resolveRates(config, input.electricity)
    rate = resolved.rate
    mainUnits = resolved.mainUnits
    mains = resolved.mains
    ratesByMeter = resolved.ratesByMeter
    rateSource = config.electricity.rateSource
    issues.push(...resolved.issues)
  } else if (config.electricity.mode === 'fixed' && config.electricity.fixedAmount <= 0) {
    issues.push({
      level: 'blocking',
      code: 'fixed-electricity-missing',
      message: 'Electricity: enter the fixed amount.',
    })
  }

  /* ---------------- water / common property totals ---------------- */

  const waterCharge =
    config.water.mode === 'metered'
      ? totalForCharge(input.water, 'Water')
      : { total: null, mains: [] as ResolvedMain[], consumption: null, issues: [] as Issue[] }
  issues.push(...waterCharge.issues)

  const waterMeter =
    config.water.mode === 'metered' && waterCharge.mains.length === 0
      ? readMeter(
          {
            previousReading: input.water.previousReading ?? 0,
            currentReading: input.water.currentReading ?? null,
          },
          { label: 'Water meter', required: false }
        )
      : { consumption: waterCharge.consumption, issues: [] as Issue[] }
  issues.push(...waterMeter.issues)

  const waterTotal = waterCharge.total
  if (config.water.mode === 'metered' && !(waterTotal && waterTotal > 0)) {
    issues.push({
      level: 'blocking',
      code: 'water-amount-missing',
      message: 'Water: enter the water bill amount to distribute.',
    })
  }
  if (config.water.mode === 'fixed' && config.water.fixedAmount <= 0) {
    issues.push({
      level: 'blocking',
      code: 'fixed-water-missing',
      message: 'Water: enter the fixed amount.',
    })
  }

  const commonCharge =
    config.common.mode === 'metered'
      ? totalForCharge(input.common, 'Common')
      : { total: null, mains: [] as ResolvedMain[], consumption: null, issues: [] as Issue[] }
  issues.push(...commonCharge.issues)

  const commonMeter =
    config.common.mode === 'metered' && commonCharge.mains.length === 0
      ? readMeter(
          {
            previousReading: input.common.previousReading ?? 0,
            currentReading: input.common.currentReading ?? null,
          },
          { label: 'Common meter', required: false }
        )
      : { consumption: commonCharge.consumption, issues: [] as Issue[] }
  issues.push(...commonMeter.issues)

  const commonTotal = commonCharge.total
  if (config.common.mode === 'metered' && !(commonTotal && commonTotal > 0)) {
    issues.push({
      level: 'blocking',
      code: 'common-amount-missing',
      message: 'Common charges: enter the amount to distribute.',
    })
  }
  if (config.common.mode === 'fixed' && config.common.fixedAmount <= 0) {
    issues.push({
      level: 'blocking',
      code: 'fixed-common-missing',
      message: 'Common charges: enter the fixed amount.',
    })
  }

  /* ---------------- per-tenant sub-meters ---------------- */

  /** Every sub-meter of one kind assigned to a tenant, in a single shape. */
  const metersOf = (t: TenantInput, kind: 'electricity' | 'water'): TenantMeterInput[] => {
    const listed = kind === 'electricity' ? t.electricityMeters : t.waterMeters
    if (listed && listed.length > 0) return listed
    const single = kind === 'electricity' ? t.electricity : t.water
    if (!single) return []
    // A single unnamed meter still bills the same way.
    return [{ meterId: '', label: '', parentMeterId: t.parentMeterId ?? null, ...single }]
  }

  /**
   * Charge one tenant for the meters assigned to them. Each meter's units are
   * priced at the rate of the connection feeding it — a sub-meter is always
   * billed against its own main meter, never a property average. A tenant with
   * several meters is responsible for all of them.
   */
  const chargeMeters = (
    t: TenantInput,
    meters: TenantMeterInput[],
    resolvedMains: ResolvedMain[],
    ratesFor: Record<string, number>,
    fallbackRate: number | null,
    kindLabel: string
  ): { lines: MeterLine[]; consumption: number | null; amount: number; details: string } => {
    const onlyMain = resolvedMains.length === 1 ? resolvedMains[0] : null
    const lines: MeterLine[] = []
    let total = 0
    let consumed: number | null = null

    for (const meter of meters) {
      const who = `${t.name} (${t.roomNumber})`
      const label = meter.label ? `${who} · ${meter.label}` : who
      const read = readMeter(meter, { label: `${kindLabel} ${label}`, tenancyId: t.tenancyId, required: true })
      issues.push(...read.issues)

      // Resolve the connection this meter hangs off. With a single connection
      // the link is implied; with several it must be stated, or the units
      // cannot be priced.
      const parentId = meter.parentMeterId ?? onlyMain?.meterId ?? null
      const parent = parentId !== null ? resolvedMains.find((m) => m.meterId === parentId) : undefined

      let meterRate: number | null = null
      if (parentId !== null && ratesFor[parentId] !== undefined) {
        meterRate = ratesFor[parentId]
      } else if (onlyMain && resolvedMains.length === 1) {
        meterRate = onlyMain.rate ?? fallbackRate
      } else if (parentId === null) {
        issues.push({
          level: 'blocking',
          code: 'meter-unassigned',
          message:
            `${kindLabel} ${label}: assign this sub-meter to a main connection — ` +
            `its units are billed at that connection's rate.`,
          tenancyId: t.tenancyId,
        })
      }

      const consumption = read.consumption
      if (consumption !== null) consumed = (consumed ?? 0) + consumption
      const amount = consumption !== null && meterRate !== null ? round2(consumption * meterRate) : 0
      total += amount

      lines.push({
        meterId: meter.meterId,
        label: meter.label || 'Sub-meter',
        connection: parent?.label ?? null,
        connectionId: parentId,
        previousReading: meter.previousReading,
        currentReading: meter.currentReading,
        consumption,
        rate: meterRate,
        amount,
      })
    }

    const details =
      lines.length === 0
        ? 'No meter assigned'
        : lines.length === 1
          ? lines[0].consumption !== null && lines[0].rate !== null
            ? `${lines[0].consumption} units × ${money(lines[0].rate)}${
                lines[0].connection ? ` (${lines[0].connection})` : ''
              } = ${money(lines[0].amount)}`
            : 'Awaiting reading'
          : `${lines.length} meters · ${consumed ?? 0} units = ${money(round2(total))}`

    return { lines, consumption: consumed, amount: round2(total), details }
  }

  /* ---------------- per-tenant electricity ---------------- */

  const electricityLines: LineResult[] = tenants.map((t) => {
    if (config.electricity.mode === 'none') return noLine()

    const meters = metersOf(t, 'electricity')

    if (config.electricity.mode === 'fixed') {
      const amount = round2(config.electricity.fixedAmount)
      // Readings are still tracked when they are being recorded.
      const consumption = meters.reduce<number | null>((sum, m) => {
        if (m.currentReading === null || m.currentReading === undefined) return sum
        return (sum ?? 0) + round2(m.currentReading - (m.previousReading ?? 0))
      }, null)
      return {
        method: 'fixed',
        previousReading: meters.length === 1 ? meters[0].previousReading : null,
        currentReading: meters.length === 1 ? meters[0].currentReading : null,
        consumption,
        rate: null,
        amount,
        details: `Fixed monthly charge ${money(amount)}`,
      }
    }

    if (meters.length === 0) {
      issues.push({
        level: 'blocking',
        code: 'meter-missing',
        message: `${t.name} (${t.roomNumber}) has no electricity sub-meter assigned.`,
        tenancyId: t.tenancyId,
      })
    }

    const charged = chargeMeters(t, meters, mains, ratesByMeter, rate, 'Electricity')
    return {
      method: 'metered',
      previousReading: charged.lines.length === 1 ? charged.lines[0].previousReading : null,
      currentReading: charged.lines.length === 1 ? charged.lines[0].currentReading : null,
      consumption: charged.consumption,
      rate: charged.lines.length === 1 ? charged.lines[0].rate : null,
      amount: charged.amount,
      details: charged.details,
      meters: charged.lines,
    }
  })

  /* ---------------- per-tenant water ---------------- */

  let waterLines: LineResult[]
  if (config.water.mode === 'none') {
    waterLines = tenants.map(() => noLine())
  } else if (config.water.mode === 'fixed') {
    const amount = round2(config.water.fixedAmount)
    waterLines = tenants.map(() => ({
      method: 'fixed' as const,
      previousReading: null,
      currentReading: null,
      consumption: null,
      amount,
      details: `Fixed monthly charge ${money(amount)}`,
    }))
  } else {
    const total = waterTotal ?? 0
    if (config.water.allocation === 'submeter') {
      // Each tenant's water meters are read the same way as electricity: their
      // own consumption, from the connection feeding them.
      const perTenant = tenants.map((t) => {
        const meters = metersOf(t, 'water')
        const read = meters.map((meter) => {
          const who = `${t.name} (${t.roomNumber})`
          const label = meter.label ? `${who} · ${meter.label}` : who
          const result = readMeter(meter, {
            label: `Water ${label}`,
            tenancyId: t.tenancyId,
            required: true,
          })
          issues.push(...result.issues)
          return { meter, consumption: result.consumption }
        })
        const consumption = read.reduce<number | null>(
          (sum, r) => (r.consumption === null ? sum : (sum ?? 0) + r.consumption),
          null
        )
        return { meters: read, consumption }
      })

      const measured = perTenant.reduce<number>((s, r) => s + (r.consumption ?? 0), 0)
      waterLines = tenants.map((_t, i) => {
        const { meters, consumption } = perTenant[i]
        const share = measured > 0 && consumption !== null ? consumption / measured : 0
        const amount = round2(total * share)
        const single = meters.length === 1 ? meters[0] : null
        return {
          method: 'metered' as const,
          previousReading: single?.meter.previousReading ?? null,
          currentReading: single?.meter.currentReading ?? null,
          consumption,
          share: round2(share * 100),
          amount,
          details:
            consumption !== null && measured > 0
              ? `${consumption} of ${round2(measured)} units — ${round2(share * 100)}% of ${money(total)}`
              : 'Awaiting reading',
          meters: meters.map((m) => ({
            meterId: m.meter.meterId,
            label: m.meter.label || 'Water sub-meter',
            connection: null,
            connectionId: m.meter.parentMeterId ?? null,
            previousReading: m.meter.previousReading,
            currentReading: m.meter.currentReading,
            consumption: m.consumption,
            rate: null,
            amount: 0,
          })),
        }
      })
      if (measured <= 0 && tenants.length > 0) {
        issues.push({
          level: 'warning',
          code: 'water-no-consumption',
          message: 'Water: no sub-meter consumption recorded — nothing to distribute.',
        })
      }
    } else {
      const shares = splitEqually(total, tenants.length)
      waterLines = tenants.map((_, i) => ({
        method: 'metered' as const,
        previousReading: input.water.previousReading ?? null,
        currentReading: input.water.currentReading ?? null,
        consumption: waterMeter.consumption,
        share: tenants.length ? round2(100 / tenants.length) : null,
        amount: shares[i] ?? 0,
        details: `${money(total)} split equally between ${tenants.length} tenants = ${money(shares[i] ?? 0)}`,
      }))
    }
  }

  /* ---------------- per-tenant common ---------------- */

  let commonLines: LineResult[]
  if (config.common.mode === 'none') {
    commonLines = tenants.map(() => noLine())
  } else if (config.common.mode === 'fixed') {
    const amount = round2(config.common.fixedAmount)
    commonLines = tenants.map(() => ({
      method: 'fixed' as const,
      previousReading: null,
      currentReading: null,
      consumption: null,
      amount,
      details: `Fixed monthly charge ${money(amount)}`,
    }))
  } else {
    const total = commonTotal ?? 0
    const shares = splitEqually(total, tenants.length)
    commonLines = tenants.map((_, i) => ({
      method: 'metered' as const,
      previousReading: input.common.previousReading ?? null,
      currentReading: input.common.currentReading ?? null,
      consumption: commonMeter.consumption,
      share: tenants.length ? round2(100 / tenants.length) : null,
      amount: shares[i] ?? 0,
      details: `${money(total)} split equally between ${tenants.length} tenants = ${money(shares[i] ?? 0)}`,
    }))
  }

  /* ---------------- what the sub-meters account for ---------------- */

  /**
   * Attribute each tenant's consumption to the connection feeding them, then
   * work out what is left on that connection: common-area use and line loss.
   * With a single connection every tenant belongs to it, tied or not.
   */
  const allocate = (
    resolvedMains: ResolvedMain[],
    lines: LineResult[],
    label: string
  ): AllocationSummary => {
    const single = resolvedMains.length === 1
    const soleMeterId = single ? resolvedMains[0]?.meterId : undefined
    let allocated = 0
    let unattributed = 0

    const perMain = new Map<string, number>(resolvedMains.map((m) => [m.meterId, 0]))

    // Each sub-meter counts against the connection feeding it, so a tenant with
    // meters on two connections is split across both.
    const contributions = lines.flatMap((line, i) =>
      line.meters && line.meters.length > 0
        ? line.meters.map((m) => ({
            consumption: m.consumption,
            target: m.connectionId ?? soleMeterId,
          }))
        : [{ consumption: line.consumption, target: tenants[i]?.parentMeterId ?? soleMeterId }]
    )

    for (const { consumption, target } of contributions) {
      if (consumption === null || consumption === undefined) continue
      allocated += consumption
      // The untracked single connection carries an empty id, so test for
      // presence rather than truthiness.
      if (target !== undefined && target !== null && perMain.has(target)) {
        perMain.set(target, (perMain.get(target) ?? 0) + consumption)
      } else {
        unattributed += consumption
      }
    }

    for (const main of resolvedMains) {
      main.allocatedUnits = round2(perMain.get(main.meterId) ?? 0)
      main.remainingUnits =
        main.units === null ? null : round2(main.units - (main.allocatedUnits ?? 0))
      if (main.remainingUnits !== null && main.remainingUnits < 0) {
        issues.push({
          level: 'warning',
          code: 'submeters-exceed-main',
          message:
            `${label} ${main.label}: sub-meters account for ${Math.abs(main.remainingUnits)} ` +
            `more units than the connection itself recorded. Check the readings.`,
        })
      }
    }

    const totalUnits = resolvedMains.reduce<number | null>(
      (sum, m) => (m.units === null ? sum : (sum ?? 0) + m.units),
      null
    )
    return {
      totalUnits,
      allocatedUnits: round2(allocated),
      remainingUnits: totalUnits === null ? null : round2(totalUnits - allocated),
      unattributedUnits: round2(unattributed),
    }
  }

  const electricityAllocation =
    config.electricity.mode === 'metered'
      ? allocate(mains, electricityLines, 'Electricity')
      : { totalUnits: null, allocatedUnits: 0, remainingUnits: null, unattributedUnits: 0 }

  const waterAllocation =
    config.water.mode === 'metered' && config.water.allocation === 'submeter'
      ? allocate(waterCharge.mains, waterLines, 'Water')
      : null

  /* ---------------- assemble ---------------- */

  const results: TenantResult[] = tenants.map((t, i) => {
    const electricity = electricityLines[i]
    const water = waterLines[i]
    const common = commonLines[i]
    const incomplete =
      (electricity.method === 'metered' && electricity.consumption === null) ||
      (water.method === 'metered' &&
        config.water.allocation === 'submeter' &&
        water.consumption === null)
    return {
      tenancyId: t.tenancyId,
      name: t.name,
      roomNumber: t.roomNumber,
      electricity,
      water,
      common,
      total: round2(electricity.amount + water.amount + common.amount),
      incomplete,
    }
  })

  const totals = {
    electricity: round2(results.reduce((s, r) => s + r.electricity.amount, 0)),
    water: round2(results.reduce((s, r) => s + r.water.amount, 0)),
    common: round2(results.reduce((s, r) => s + r.common.amount, 0)),
    grand: round2(results.reduce((s, r) => s + r.total, 0)),
    tenantCount: results.length,
  }

  return {
    rate,
    rateSource,
    mainUnits,
    mains,
    waterMains: waterCharge.mains,
    commonMains: commonCharge.mains,
    waterTotal,
    commonTotal,
    electricityAllocation,
    waterAllocation,
    tenants: results,
    totals,
    issues,
    canFinalize: tenants.length > 0 && !issues.some((i) => i.level === 'blocking'),
  }
}

/* --------------------------- billing periods --------------------------- */

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

/** "2026-08" → "August 2026". */
export function periodLabelFor(period: string): string {
  const [year, month] = period.split('-').map(Number)
  const name = MONTHS[(month ?? 1) - 1] ?? ''
  return `${name} ${year}`.trim()
}

/** Date → "2026-08". */
export function periodKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

/** True for a well-formed "YYYY-MM" key. */
export function isValidPeriod(period: string): boolean {
  if (!/^\d{4}-\d{2}$/.test(period)) return false
  const month = Number(period.slice(5))
  return month >= 1 && month <= 12
}
