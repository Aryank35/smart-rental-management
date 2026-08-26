import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  calculateRun,
  isValidPeriod,
  periodKey,
  periodLabelFor,
  readMeter,
  splitEqually,
  type EngineConfig,
  type RunInput,
} from './billing-engine.js'

const meteredElectricity: EngineConfig['electricity'] = {
  mode: 'metered',
  fixedAmount: 0,
  rateSource: 'derived',
  manualRate: 0,
}

function config(overrides: Partial<EngineConfig> = {}): EngineConfig {
  return {
    electricity: meteredElectricity,
    water: { mode: 'none', fixedAmount: 0, allocation: 'equal' },
    common: { mode: 'none', fixedAmount: 0 },
    ...overrides,
  }
}

function run(overrides: Partial<RunInput> = {}): RunInput {
  return {
    config: config(),
    electricity: { mainUnits: 1000, mainAmount: 8000 },
    water: {},
    common: {},
    tenants: [
      {
        tenancyId: 't1',
        name: 'Rahul',
        roomNumber: '101',
        electricity: { previousReading: 1250, currentReading: 1340 },
      },
    ],
    ...overrides,
  }
}

describe('meter reading', () => {
  it('computes consumption from previous and current readings', () => {
    const { consumption, issues } = readMeter(
      { previousReading: 1000, currentReading: 1100 },
      { label: 'Meter', required: true }
    )
    assert.equal(consumption, 100)
    assert.equal(issues.length, 0)
  })

  it('allows zero consumption', () => {
    const { consumption, issues } = readMeter(
      { previousReading: 1000, currentReading: 1000 },
      { label: 'Meter', required: true }
    )
    assert.equal(consumption, 0)
    assert.equal(issues.length, 0)
  })

  it('blocks a current reading below the previous one', () => {
    const { consumption, issues } = readMeter(
      { previousReading: 1100, currentReading: 1000 },
      { label: 'Meter', required: true }
    )
    assert.equal(consumption, null)
    assert.equal(issues[0]?.code, 'reading-decreased')
    assert.equal(issues[0]?.level, 'blocking')
  })

  it('accepts a lower reading once a meter-reset reason is given', () => {
    const { consumption, issues } = readMeter(
      { previousReading: 1100, currentReading: 40, overrideReason: 'Meter replaced' },
      { label: 'Meter', required: true }
    )
    assert.equal(consumption, 40)
    assert.equal(issues[0]?.level, 'warning')
  })

  it('blocks a missing required reading', () => {
    const { consumption, issues } = readMeter(undefined, { label: 'Meter', required: true })
    assert.equal(consumption, null)
    assert.equal(issues[0]?.code, 'reading-missing')
  })
})

describe('electricity', () => {
  it('derives the rate from the main bill and charges consumption', () => {
    const result = calculateRun(run())
    assert.equal(result.rate, 8)
    const tenant = result.tenants[0]
    assert.equal(tenant.electricity.consumption, 90)
    assert.equal(tenant.electricity.amount, 720)
    assert.equal(tenant.total, 720)
    assert.equal(result.canFinalize, true)
  })

  it('uses a manual rate when configured', () => {
    const result = calculateRun(
      run({
        config: config({
          electricity: { mode: 'metered', fixedAmount: 0, rateSource: 'manual', manualRate: 9.5 },
        }),
        electricity: {},
      })
    )
    assert.equal(result.rate, 9.5)
    assert.equal(result.tenants[0].electricity.amount, 855)
  })

  it('charges a fixed amount without needing a rate', () => {
    const result = calculateRun(
      run({
        config: config({
          electricity: { mode: 'fixed', fixedAmount: 1500, rateSource: 'derived', manualRate: 0 },
        }),
        electricity: {},
      })
    )
    assert.equal(result.tenants[0].electricity.amount, 1500)
    assert.equal(result.canFinalize, true)
  })

  it('keeps recording readings even on fixed electricity', () => {
    const result = calculateRun(
      run({
        config: config({
          electricity: { mode: 'fixed', fixedAmount: 1500, rateSource: 'derived', manualRate: 0 },
        }),
        electricity: {},
      })
    )
    assert.equal(result.tenants[0].electricity.consumption, 90)
  })

  it('refuses to finalize a metered run with no main bill amount', () => {
    const result = calculateRun(run({ electricity: { mainUnits: 1000, mainAmount: null } }))
    assert.equal(result.canFinalize, false)
    assert.ok(result.issues.some((i) => i.code === 'main-bill-missing'))
  })

  it('refuses to finalize when a tenant has no sub-meter assigned', () => {
    const result = calculateRun(
      run({ tenants: [{ tenancyId: 't1', name: 'Rahul', roomNumber: '101' }] })
    )
    assert.equal(result.canFinalize, false)
    assert.ok(result.issues.some((i) => i.code === 'meter-missing'))
  })

  it('refuses to finalize when an assigned meter has no reading', () => {
    const result = calculateRun(
      run({
        tenants: [
          {
            tenancyId: 't1',
            name: 'Rahul',
            roomNumber: '101',
            electricity: { previousReading: 1250, currentReading: null },
          },
        ],
      })
    )
    assert.equal(result.canFinalize, false)
    assert.ok(result.issues.some((i) => i.code === 'reading-missing'))
    assert.equal(result.tenants[0].incomplete, true)
  })

  it('derives main units from main meter readings when units are not typed', () => {
    const result = calculateRun(
      run({
        electricity: { mainPreviousReading: 5000, mainCurrentReading: 6000, mainAmount: 8000 },
      })
    )
    assert.equal(result.mainUnits, 1000)
    assert.equal(result.rate, 8)
  })
})

describe('water and common charges', () => {
  it('applies fixed water and fixed common per tenant', () => {
    const result = calculateRun(
      run({
        config: config({
          water: { mode: 'fixed', fixedAmount: 300, allocation: 'equal' },
          common: { mode: 'fixed', fixedAmount: 200 },
        }),
        electricity: { mainUnits: 1000, mainAmount: 8000 },
        tenants: [
          {
            tenancyId: 't1',
            name: 'Rahul',
            roomNumber: '101',
            electricity: { previousReading: 1000, currentReading: 1100 },
          },
        ],
      })
    )
    const tenant = result.tenants[0]
    assert.equal(tenant.electricity.amount, 800)
    assert.equal(tenant.water.amount, 300)
    assert.equal(tenant.common.amount, 200)
    assert.equal(tenant.total, 1300)
  })

  it('splits a metered water bill equally with no rounding drift', () => {
    const tenants = ['a', 'b', 'c'].map((id, i) => ({
      tenancyId: id,
      name: `T${i}`,
      roomNumber: `10${i}`,
      electricity: { previousReading: 0, currentReading: 100 },
    }))
    const result = calculateRun(
      run({
        config: config({ water: { mode: 'metered', fixedAmount: 0, allocation: 'equal' } }),
        water: { previousReading: 500, currentReading: 650, totalAmount: 1000 },
        tenants,
      })
    )
    assert.equal(result.totals.water, 1000)
    assert.deepEqual(
      result.tenants.map((t) => t.water.amount),
      [333.33, 333.33, 333.34]
    )
  })

  it('splits metered water by sub-meter consumption', () => {
    const result = calculateRun(
      run({
        config: config({ water: { mode: 'metered', fixedAmount: 0, allocation: 'submeter' } }),
        water: { totalAmount: 900 },
        tenants: [
          {
            tenancyId: 'a',
            name: 'A',
            roomNumber: '1',
            electricity: { previousReading: 0, currentReading: 10 },
            water: { previousReading: 0, currentReading: 20 },
          },
          {
            tenancyId: 'b',
            name: 'B',
            roomNumber: '2',
            electricity: { previousReading: 0, currentReading: 10 },
            water: { previousReading: 0, currentReading: 10 },
          },
        ],
      })
    )
    assert.equal(result.tenants[0].water.amount, 600)
    assert.equal(result.tenants[1].water.amount, 300)
  })

  it('marks water and common as not applicable when switched off', () => {
    const result = calculateRun(run())
    assert.equal(result.tenants[0].water.method, 'none')
    assert.equal(result.tenants[0].water.amount, 0)
    assert.equal(result.tenants[0].common.method, 'none')
  })

  it('blocks finalization when a metered water amount is missing', () => {
    const result = calculateRun(
      run({ config: config({ water: { mode: 'metered', fixedAmount: 0, allocation: 'equal' } }) })
    )
    assert.equal(result.canFinalize, false)
    assert.ok(result.issues.some((i) => i.code === 'water-amount-missing'))
  })
})

describe('run level rules', () => {
  it('blocks a run with no tenants', () => {
    const result = calculateRun(run({ tenants: [] }))
    assert.equal(result.canFinalize, false)
    assert.ok(result.issues.some((i) => i.code === 'no-tenants'))
  })

  it('totals every component across tenants', () => {
    const result = calculateRun(
      run({
        config: config({
          water: { mode: 'fixed', fixedAmount: 300, allocation: 'equal' },
          common: { mode: 'fixed', fixedAmount: 200 },
        }),
        tenants: [
          {
            tenancyId: 'a',
            name: 'A',
            roomNumber: '1',
            electricity: { previousReading: 0, currentReading: 100 },
          },
          {
            tenancyId: 'b',
            name: 'B',
            roomNumber: '2',
            electricity: { previousReading: 0, currentReading: 50 },
          },
        ],
      })
    )
    assert.equal(result.totals.electricity, 1200)
    assert.equal(result.totals.water, 600)
    assert.equal(result.totals.common, 400)
    assert.equal(result.totals.grand, 2200)
    assert.equal(result.totals.tenantCount, 2)
  })

  it('splits evenly divisible amounts exactly', () => {
    assert.deepEqual(splitEqually(1200, 4), [300, 300, 300, 300])
    assert.equal(splitEqually(100, 3).reduce((s, n) => s + n, 0), 100)
  })
})

describe('billing periods', () => {
  it('formats and parses period keys', () => {
    assert.equal(periodLabelFor('2026-08'), 'August 2026')
    assert.equal(periodKey(new Date(2026, 7, 15)), '2026-08')
    assert.equal(isValidPeriod('2026-08'), true)
    assert.equal(isValidPeriod('2026-13'), false)
    assert.equal(isValidPeriod('August 2026'), false)
  })
})

describe('multiple main meters', () => {
  const twoTenants = [
    {
      tenancyId: 'a',
      name: 'Rahul',
      roomNumber: '101',
      electricity: { previousReading: 1000, currentReading: 1100 },
      parentMeterId: 'main-1',
    },
    {
      tenancyId: 'b',
      name: 'Priya',
      roomNumber: '102',
      electricity: { previousReading: 2000, currentReading: 2050 },
      parentMeterId: 'main-2',
    },
  ]

  it('prices each tenant at their own connection’s rate', () => {
    const result = calculateRun(
      run({
        electricity: {
          mains: [
            { meterId: 'main-1', label: 'Connection A', units: 1000, amount: 8000 },
            { meterId: 'main-2', label: 'Connection B', units: 500, amount: 5000 },
          ],
        },
        tenants: twoTenants,
      })
    )
    // A: ₹8/unit × 100 units. B: ₹10/unit × 50 units.
    assert.equal(result.mains[0].rate, 8)
    assert.equal(result.mains[1].rate, 10)
    assert.equal(result.tenants[0].electricity.amount, 800)
    assert.equal(result.tenants[1].electricity.amount, 500)
    assert.equal(result.canFinalize, true)
  })

  it('refuses to bill a sub-meter that is not tied to a connection', () => {
    const result = calculateRun(
      run({
        electricity: {
          mains: [
            { meterId: 'main-1', label: 'Connection A', units: 1000, amount: 8000 },
            { meterId: 'main-2', label: 'Connection B', units: 500, amount: 5000 },
          ],
        },
        tenants: [
          {
            tenancyId: 'c',
            name: 'Unlinked',
            roomNumber: '103',
            electricity: { previousReading: 0, currentReading: 100 },
          },
        ],
      })
    )
    // The blended figure is still reported for display…
    assert.equal(result.rate, 8.67)
    assert.equal(result.mainUnits, 1500)
    // …but a sub-meter bills from its own connection, so an untied one blocks.
    assert.equal(result.canFinalize, false)
    assert.ok(result.issues.some((i) => i.code === 'meter-unassigned'))
    assert.equal(result.tenants[0].electricity.amount, 0)
  })

  it('derives each connection’s units from its own reading pair', () => {
    const result = calculateRun(
      run({
        electricity: {
          mains: [
            { meterId: 'main-1', label: 'A', previousReading: 5000, currentReading: 6000, amount: 8000 },
            { meterId: 'main-2', label: 'B', previousReading: 300, currentReading: 800, amount: 5000 },
          ],
        },
        tenants: twoTenants,
      })
    )
    assert.equal(result.mains[0].units, 1000)
    assert.equal(result.mains[1].units, 500)
    assert.equal(result.mainUnits, 1500)
  })

  it('names the connection that is missing its bill amount', () => {
    const result = calculateRun(
      run({
        electricity: {
          mains: [
            { meterId: 'main-1', label: 'Connection A', units: 1000, amount: 8000 },
            { meterId: 'main-2', label: 'Connection B', units: 500, amount: null },
          ],
        },
        tenants: twoTenants,
      })
    )
    assert.equal(result.canFinalize, false)
    const issue = result.issues.find((i) => i.code === 'main-bill-missing')
    assert.ok(issue)
    assert.match(issue.message, /Connection B/)
  })

  it('applies a manual rate across every connection', () => {
    const result = calculateRun(
      run({
        config: config({
          electricity: { mode: 'metered', fixedAmount: 0, rateSource: 'manual', manualRate: 9 },
        }),
        electricity: {
          mains: [
            { meterId: 'main-1', label: 'A', units: 1000 },
            { meterId: 'main-2', label: 'B', units: 500 },
          ],
        },
        tenants: twoTenants,
      })
    )
    assert.equal(result.tenants[0].electricity.amount, 900) // 100 × 9
    assert.equal(result.tenants[1].electricity.amount, 450) // 50 × 9
  })

  it('adds up water bills from several connections before splitting', () => {
    const result = calculateRun(
      run({
        config: config({ water: { mode: 'metered', fixedAmount: 0, allocation: 'equal' } }),
        water: {
          mains: [
            { meterId: 'w-1', label: 'Borewell', units: 100, amount: 600 },
            { meterId: 'w-2', label: 'Corporation', units: 50, amount: 400 },
          ],
        },
        tenants: twoTenants,
      })
    )
    assert.equal(result.totals.water, 1000)
    assert.equal(result.tenants[0].water.amount, 500)
    assert.equal(result.tenants[1].water.amount, 500)
  })

  it('still works with a single untracked connection', () => {
    const result = calculateRun(run())
    assert.equal(result.rate, 8)
    assert.equal(result.mains.length, 1)
    assert.equal(result.tenants[0].electricity.amount, 720)
  })
})

describe('units the sub-meters do not account for', () => {
  it('reports what is left on the connection after every tenant', () => {
    const result = calculateRun(
      run({
        electricity: { mainUnits: 1000, mainAmount: 8000 },
        tenants: [
          {
            tenancyId: 'a',
            name: 'A',
            roomNumber: '101',
            electricity: { previousReading: 0, currentReading: 300 },
          },
          {
            tenancyId: 'b',
            name: 'B',
            roomNumber: '102',
            electricity: { previousReading: 0, currentReading: 250 },
          },
        ],
      })
    )
    // 550 of 1,000 units metered to tenants; 450 is common area and loss.
    assert.equal(result.electricityAllocation.allocatedUnits, 550)
    assert.equal(result.electricityAllocation.remainingUnits, 450)
    assert.equal(result.mains[0].allocatedUnits, 550)
    assert.equal(result.mains[0].remainingUnits, 450)
  })

  it('splits the remainder per connection when tenants are tied to one', () => {
    const result = calculateRun(
      run({
        electricity: {
          mains: [
            { meterId: 'main-1', label: 'A', units: 1000, amount: 8000 },
            { meterId: 'main-2', label: 'B', units: 500, amount: 5000 },
          ],
        },
        tenants: [
          {
            tenancyId: 'a',
            name: 'A',
            roomNumber: '101',
            electricity: { previousReading: 0, currentReading: 300 },
            parentMeterId: 'main-1',
          },
          {
            tenancyId: 'b',
            name: 'B',
            roomNumber: '102',
            electricity: { previousReading: 0, currentReading: 400 },
            parentMeterId: 'main-2',
          },
        ],
      })
    )
    assert.equal(result.mains[0].remainingUnits, 700)
    assert.equal(result.mains[1].remainingUnits, 100)
    assert.equal(result.electricityAllocation.remainingUnits, 800)
    assert.equal(result.electricityAllocation.unattributedUnits, 0)
  })

  it('flags consumption that belongs to no connection', () => {
    const result = calculateRun(
      run({
        electricity: {
          mains: [
            { meterId: 'main-1', label: 'A', units: 1000, amount: 8000 },
            { meterId: 'main-2', label: 'B', units: 500, amount: 5000 },
          ],
        },
        tenants: [
          {
            tenancyId: 'a',
            name: 'A',
            roomNumber: '101',
            electricity: { previousReading: 0, currentReading: 300 },
          },
        ],
      })
    )
    assert.equal(result.electricityAllocation.unattributedUnits, 300)
    assert.equal(result.mains[0].allocatedUnits, 0)
  })

  it('warns when the sub-meters read higher than the main', () => {
    const result = calculateRun(
      run({
        electricity: { mainUnits: 100, mainAmount: 800 },
        tenants: [
          {
            tenancyId: 'a',
            name: 'A',
            roomNumber: '101',
            electricity: { previousReading: 0, currentReading: 150 },
          },
        ],
      })
    )
    assert.equal(result.mains[0].remainingUnits, -50)
    const warning = result.issues.find((i) => i.code === 'submeters-exceed-main')
    assert.ok(warning)
    assert.equal(warning.level, 'warning')
    // Suspicious, but not something that stops the owner billing.
    assert.equal(result.canFinalize, true)
  })

  it('tracks the same for water when it is split by sub-meter', () => {
    const result = calculateRun(
      run({
        config: config({ water: { mode: 'metered', fixedAmount: 0, allocation: 'submeter' } }),
        water: { mains: [{ meterId: 'w-1', label: 'Borewell', units: 200, amount: 900 }] },
        tenants: [
          {
            tenancyId: 'a',
            name: 'A',
            roomNumber: '101',
            electricity: { previousReading: 0, currentReading: 100 },
            water: { previousReading: 0, currentReading: 80 },
          },
        ],
      })
    )
    assert.equal(result.waterAllocation?.allocatedUnits, 80)
    assert.equal(result.waterAllocation?.remainingUnits, 120)
  })
})

describe('a tenant with several meters', () => {
  const twoConnections = {
    mains: [
      { meterId: 'main-1', label: 'Connection A', units: 1000, amount: 8000 },
      { meterId: 'main-2', label: 'Connection B', units: 500, amount: 5000 },
    ],
  }

  it('bills every meter assigned to them, each at its own connection rate', () => {
    const result = calculateRun(
      run({
        electricity: twoConnections,
        tenants: [
          {
            tenancyId: 't1',
            name: 'Rahul',
            roomNumber: '101',
            electricityMeters: [
              {
                meterId: 'sm-1',
                label: 'SM-101 (room)',
                parentMeterId: 'main-1',
                previousReading: 1000,
                currentReading: 1100,
              },
              {
                meterId: 'sm-2',
                label: 'SM-101B (shop)',
                parentMeterId: 'main-2',
                previousReading: 200,
                currentReading: 250,
              },
            ],
          },
        ],
      })
    )
    const line = result.tenants[0].electricity
    // 100 units at ₹8 (A) + 50 units at ₹10 (B).
    assert.equal(line.amount, 1300)
    assert.equal(line.consumption, 150)
    assert.equal(line.meters?.length, 2)
    assert.equal(line.meters?.[0].amount, 800)
    assert.equal(line.meters?.[0].rate, 8)
    assert.equal(line.meters?.[0].connection, 'Connection A')
    assert.equal(line.meters?.[1].amount, 500)
    assert.equal(line.meters?.[1].rate, 10)
    assert.equal(result.canFinalize, true)
  })

  it('counts every one of their meters against the right connection', () => {
    const result = calculateRun(
      run({
        electricity: twoConnections,
        tenants: [
          {
            tenancyId: 't1',
            name: 'Rahul',
            roomNumber: '101',
            electricityMeters: [
              { meterId: 'sm-1', label: 'A1', parentMeterId: 'main-1', previousReading: 0, currentReading: 300 },
              { meterId: 'sm-2', label: 'B1', parentMeterId: 'main-2', previousReading: 0, currentReading: 200 },
            ],
          },
        ],
      })
    )
    assert.equal(result.mains[0].allocatedUnits, 300)
    assert.equal(result.mains[0].remainingUnits, 700)
    assert.equal(result.mains[1].allocatedUnits, 200)
    assert.equal(result.mains[1].remainingUnits, 300)
  })

  it('blocks the run when one of their meters is missing a reading', () => {
    const result = calculateRun(
      run({
        electricity: twoConnections,
        tenants: [
          {
            tenancyId: 't1',
            name: 'Rahul',
            roomNumber: '101',
            electricityMeters: [
              { meterId: 'sm-1', label: 'A1', parentMeterId: 'main-1', previousReading: 0, currentReading: 100 },
              { meterId: 'sm-2', label: 'B1', parentMeterId: 'main-2', previousReading: 0, currentReading: null },
            ],
          },
        ],
      })
    )
    assert.equal(result.canFinalize, false)
    const issue = result.issues.find((i) => i.code === 'reading-missing')
    assert.ok(issue)
    assert.match(issue.message, /B1/)
  })

  it('implies the connection when the property has only one', () => {
    const result = calculateRun(
      run({
        tenants: [
          {
            tenancyId: 't1',
            name: 'Rahul',
            roomNumber: '101',
            electricityMeters: [
              { meterId: 'sm-1', label: 'SM-101', previousReading: 1000, currentReading: 1100 },
            ],
          },
        ],
      })
    )
    assert.equal(result.tenants[0].electricity.amount, 800)
    assert.equal(result.canFinalize, true)
  })

  it('divides common charges across every tenant regardless of their meters', () => {
    const result = calculateRun(
      run({
        config: config({ common: { mode: 'metered', fixedAmount: 0 } }),
        common: {
          mains: [
            { meterId: 'c-1', label: 'Lift', units: 100, amount: 900 },
            { meterId: 'c-2', label: 'Borewell pump', units: 60, amount: 600 },
          ],
        },
        electricity: twoConnections,
        tenants: [
          {
            tenancyId: 't1',
            name: 'A',
            roomNumber: '101',
            electricityMeters: [
              { meterId: 'sm-1', label: 'A1', parentMeterId: 'main-1', previousReading: 0, currentReading: 100 },
              { meterId: 'sm-2', label: 'A2', parentMeterId: 'main-2', previousReading: 0, currentReading: 50 },
            ],
          },
          {
            tenancyId: 't2',
            name: 'B',
            roomNumber: '102',
            electricityMeters: [
              { meterId: 'sm-3', label: 'B1', parentMeterId: 'main-1', previousReading: 0, currentReading: 20 },
            ],
          },
        ],
      })
    )
    // ₹1,500 across both common meters, split equally: ₹750 each.
    assert.equal(result.totals.common, 1500)
    assert.equal(result.tenants[0].common.amount, 750)
    assert.equal(result.tenants[1].common.amount, 750)
    // Electricity stays per-meter: A pays 100×8 + 50×10, B pays 20×8.
    assert.equal(result.tenants[0].electricity.amount, 1300)
    assert.equal(result.tenants[1].electricity.amount, 160)
  })
})
