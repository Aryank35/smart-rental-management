import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { baselineReading } from '../models/Meter.js'
import { calculateRun, type EngineConfig, type RunInput } from './billing-engine.js'

/**
 * Cycle-level rules: what carries forward between periods, and what must stay
 * frozen once a bill is finalized.
 */

const meteredConfig = (overrides: Partial<EngineConfig> = {}): EngineConfig => ({
  electricity: { mode: 'metered', fixedAmount: 0, rateSource: 'derived', manualRate: 0 },
  water: { mode: 'fixed', fixedAmount: 300, allocation: 'equal' },
  common: { mode: 'fixed', fixedAmount: 200 },
  ...overrides,
})

const runFor = (
  config: EngineConfig,
  previousReading: number,
  currentReading: number,
  main: { units: number; amount: number }
): RunInput => ({
  config,
  electricity: { mainUnits: main.units, mainAmount: main.amount },
  water: {},
  common: {},
  tenants: [
    {
      tenancyId: 't1',
      name: 'Rahul',
      roomNumber: '101',
      electricity: { previousReading, currentReading },
    },
  ],
})

describe('meter baseline', () => {
  it('starts from the registration reading before any bill exists', () => {
    assert.equal(baselineReading({ initialReading: 1250, lastReading: null }), 1250)
  })

  it('starts from the last finalized reading once billing has begun', () => {
    assert.equal(baselineReading({ initialReading: 1250, lastReading: 1340 }), 1340)
  })

  it('treats a missing baseline as zero rather than NaN', () => {
    assert.equal(baselineReading({ initialReading: 0, lastReading: null }), 0)
  })
})

describe('period to period', () => {
  it("carries August's current reading into September as the previous reading", () => {
    const config = meteredConfig()

    // August: registration baseline 1250, meter now reads 1340.
    const august = calculateRun(runFor(config, 1250, 1340, { units: 1000, amount: 8000 }))
    assert.equal(august.tenants[0].electricity.consumption, 90)
    assert.equal(august.tenants[0].electricity.amount, 720)
    assert.equal(august.tenants[0].total, 1220) // 720 + 300 water + 200 common

    // The finalized August reading becomes September's baseline.
    const septemberPrevious = baselineReading({
      initialReading: 1250,
      lastReading: august.tenants[0].electricity.currentReading,
    })
    assert.equal(septemberPrevious, 1340)

    const september = calculateRun(runFor(config, septemberPrevious, 1425, { units: 900, amount: 8100 }))
    assert.equal(september.tenants[0].electricity.consumption, 85)
    assert.equal(september.rate, 9)
    assert.equal(september.tenants[0].electricity.amount, 765)
  })

  it('never bills the registration reading itself as consumption', () => {
    const config = meteredConfig()
    // First-ever bill: the meter has not moved since the tenant moved in.
    const first = calculateRun(runFor(config, 1250, 1250, { units: 1000, amount: 8000 }))
    assert.equal(first.tenants[0].electricity.consumption, 0)
    assert.equal(first.tenants[0].electricity.amount, 0)
    // Water and common still apply.
    assert.equal(first.tenants[0].total, 500)
  })
})

describe('historical immutability', () => {
  it('re-pricing September leaves the stored August result untouched', () => {
    const augustConfig = meteredConfig()
    const august = calculateRun(runFor(augustConfig, 1250, 1340, { units: 1000, amount: 8000 }))

    // A finalized bill is a stored snapshot, not a recomputation.
    const storedAugust = structuredClone(august.tenants[0])

    const septemberConfig = meteredConfig({
      water: { mode: 'fixed', fixedAmount: 400, allocation: 'equal' },
      common: { mode: 'fixed', fixedAmount: 250 },
    })
    const september = calculateRun(runFor(septemberConfig, 1340, 1425, { units: 900, amount: 8100 }))

    assert.equal(september.tenants[0].water.amount, 400)
    assert.equal(september.tenants[0].common.amount, 250)

    // August, as issued: ₹8 rate, ₹300 water, ₹200 common.
    assert.equal(storedAugust.electricity.rate, 8)
    assert.equal(storedAugust.water.amount, 300)
    assert.equal(storedAugust.common.amount, 200)
    assert.equal(storedAugust.total, 1220)
    assert.deepEqual(august.tenants[0], storedAugust)
  })
})

describe('tenant lifecycle', () => {
  it('bills a leaving tenant from their final reading', () => {
    const config = meteredConfig()
    const final = calculateRun(runFor(config, 1425, 1460, { units: 500, amount: 4000 }))
    assert.equal(final.tenants[0].electricity.consumption, 35)
    assert.equal(final.tenants[0].electricity.amount, 280)
    assert.equal(final.canFinalize, true)
  })

  it('cannot finalize a period where a tenant reading is still pending', () => {
    const config = meteredConfig()
    const result = calculateRun({
      ...runFor(config, 1250, 1340, { units: 1000, amount: 8000 }),
      tenants: [
        {
          tenancyId: 't1',
          name: 'Rahul',
          roomNumber: '101',
          electricity: { previousReading: 1250, currentReading: 1340 },
        },
        {
          tenancyId: 't2',
          name: 'Priya',
          roomNumber: '102',
          electricity: { previousReading: 900, currentReading: null },
        },
      ],
    })
    assert.equal(result.canFinalize, false)
    assert.equal(result.tenants[1].incomplete, true)
    assert.ok(result.issues.some((i) => i.code === 'reading-missing' && i.tenancyId === 't2'))
  })
})
