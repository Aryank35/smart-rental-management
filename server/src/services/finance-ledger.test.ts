import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { debtStatusFor } from '../models/Debt.js'
import {
  allocationBreakdown,
  canRemovePot,
  cashEffect,
  expensesByCategory,
  financeAlerts,
  houseSummary,
  monthlyStatement,
  potBalances,
  recentMonths,
  reconcile,
  runningBalances,
  validateMovement,
  type LedgerRow,
  type PotRow,
} from './finance-ledger.js'

/**
 * The financial rules of the house, stated as tests.
 *
 * Every figure the owner sees comes out of this engine, so what is asserted
 * here is not implementation detail — it is the promise that the money adds up.
 */

const MAIN: PotRow = { id: 'main', name: 'Main House Pot', type: 'main', status: 'active' }
const MAINTENANCE: PotRow = { id: 'maint', name: 'Maintenance', type: 'expense', status: 'active' }
const ELECTRICITY: PotRow = { id: 'elec', name: 'Electricity', type: 'expense', status: 'active' }
const EMERGENCY: PotRow = { id: 'emer', name: 'Emergency', type: 'emergency', status: 'active' }
const OWNER: PotRow = { id: 'owner', name: 'Owner', type: 'owner', status: 'active' }
const POTS = [MAIN, MAINTENANCE, ELECTRICITY, EMERGENCY, OWNER]

let seq = 0
const on = (day: number, month = 8, year = 2026) => new Date(year, month - 1, day)

/** Money arriving from outside the house, into the Main Pot. */
const income = (amount: number, extra: Partial<LedgerRow> = {}): LedgerRow => ({
  id: `t${++seq}`,
  type: 'income',
  amount,
  date: on(1),
  fromPot: null,
  toPot: MAIN.id,
  ...extra,
})

/** Money leaving the house out of a pot. */
const expense = (amount: number, fromPot: string, extra: Partial<LedgerRow> = {}): LedgerRow => ({
  id: `t${++seq}`,
  type: 'expense',
  amount,
  date: on(10),
  fromPot,
  toPot: null,
  ...extra,
})

/** Money set aside — one pot to another. */
const transfer = (amount: number, fromPot: string, toPot: string): LedgerRow => ({
  id: `t${++seq}`,
  type: 'transfer',
  amount,
  date: on(5),
  fromPot,
  toPot,
})

const withdrawal = (amount: number, fromPot: string): LedgerRow => ({
  id: `t${++seq}`,
  type: 'owner_withdrawal',
  amount,
  date: on(20),
  fromPot,
  toPot: null,
})

const available = (rows: LedgerRow[], potId: string) =>
  potBalances(POTS, rows).get(potId)!.available

/* ============================== income ================================== */

describe('income', () => {
  it('increases the Main Pot and the total cash together', () => {
    const rows = [income(8000)]
    assert.equal(available(rows, MAIN.id), 8000)
    assert.equal(houseSummary(POTS, rows).totalCash, 8000)
    assert.equal(houseSummary(POTS, rows).totalIncome, 8000)
  })

  it('counts as income, not as a reduction of anything', () => {
    const summary = houseSummary(POTS, [income(8000), income(12000)])
    assert.equal(summary.totalIncome, 20000)
    assert.equal(summary.totalExpenses, 0)
    assert.equal(summary.unallocated, 20000)
    assert.equal(summary.allocated, 0)
  })
})

/* ============================== expenses ================================ */

describe('actual spending', () => {
  it('reduces total cash and the pot it was paid from', () => {
    const rows = [income(50000), transfer(8000, MAIN.id, MAINTENANCE.id), expense(2500, MAINTENANCE.id)]
    assert.equal(available(rows, MAINTENANCE.id), 5500)
    assert.equal(houseSummary(POTS, rows).totalCash, 47500)
    assert.equal(houseSummary(POTS, rows).totalExpenses, 2500)
  })

  it('separates what a pot was given from what it has spent', () => {
    const rows = [income(50000), transfer(8000, MAIN.id, MAINTENANCE.id), expense(3000, MAINTENANCE.id)]
    const balance = potBalances(POTS, rows).get(MAINTENANCE.id)!
    assert.equal(balance.allocated, 8000)
    assert.equal(balance.spent, 3000)
    assert.equal(balance.available, 5000)
  })
})

/* ============================= allocation =============================== */

describe('allocation and reallocation', () => {
  it('moving money into a pot does not change total cash', () => {
    const before = houseSummary(POTS, [income(50000)]).totalCash
    const after = houseSummary(POTS, [income(50000), transfer(5000, MAIN.id, MAINTENANCE.id)]).totalCash
    assert.equal(before, after)
  })

  it('an allocation is never counted as an expense', () => {
    const summary = houseSummary(POTS, [income(50000), transfer(5000, MAIN.id, MAINTENANCE.id)])
    assert.equal(summary.totalExpenses, 0)
    assert.equal(summary.unallocated, 45000)
    assert.equal(summary.allocated, 5000)
  })

  it('moving money between two pots leaves the total untouched', () => {
    const rows = [
      income(50000),
      transfer(5000, MAIN.id, EMERGENCY.id),
      transfer(2000, EMERGENCY.id, MAINTENANCE.id),
    ]
    assert.equal(houseSummary(POTS, rows).totalCash, 50000)
    assert.equal(available(rows, EMERGENCY.id), 3000)
    assert.equal(available(rows, MAINTENANCE.id), 2000)
  })

  it('refuses to set aside money a pot does not hold', () => {
    const result = validateMovement({
      amount: 6000,
      fromPot: EMERGENCY.id,
      toPot: MAINTENANCE.id,
      fromAvailable: 5000,
    })
    assert.equal(result.ok, false)
  })

  it('refuses a zero or negative allocation', () => {
    assert.equal(validateMovement({ amount: 0, fromPot: MAIN.id, toPot: MAINTENANCE.id }).ok, false)
    assert.equal(validateMovement({ amount: -500, fromPot: MAIN.id, toPot: MAINTENANCE.id }).ok, false)
  })

  it('refuses a transfer into the pot it came from', () => {
    assert.equal(validateMovement({ amount: 500, fromPot: MAIN.id, toPot: MAIN.id }).ok, false)
  })

  it('allows paying a real bill from a pot that is short — and warns instead', () => {
    // Spending past an allocation is the owner's call, not the app's.
    assert.equal(
      validateMovement({ amount: 9000, fromPot: MAINTENANCE.id, toPot: null, fromAvailable: 5000 }).ok,
      true
    )
    const rows = [income(50000), transfer(5000, MAIN.id, MAINTENANCE.id), expense(6200, MAINTENANCE.id)]
    assert.equal(available(rows, MAINTENANCE.id), -1200)
    const alerts = financeAlerts({ pots: POTS, rows, receivable: 0, payable: 0, upcomingPlanned: [] })
    assert.ok(alerts.some((a) => a.code === 'pot-overspent' && a.potId === MAINTENANCE.id))
  })
})

/* ========================== owner withdrawals =========================== */

describe('owner withdrawals', () => {
  const rows = [
    income(50000),
    transfer(5000, MAIN.id, OWNER.id),
    expense(8000, MAIN.id),
    withdrawal(2000, OWNER.id),
  ]

  it('reduce available cash', () => {
    assert.equal(houseSummary(POTS, rows).totalCash, 40000)
    assert.equal(available(rows, OWNER.id), 3000)
  })

  it('are kept apart from operating expenses', () => {
    const summary = houseSummary(POTS, rows)
    assert.equal(summary.totalOwnerWithdrawals, 2000)
    assert.equal(summary.totalExpenses, 8000)
  })

  it('do not dent the operating profit, only the cash', () => {
    const statement = monthlyStatement(rows, '2026-08')
    assert.equal(statement.operatingProfit, 42000)
    assert.equal(statement.netCashFlow, 40000)
  })

  it('are left out of the expense-by-category breakdown', () => {
    const byCategory = expensesByCategory(rows)
    assert.equal(byCategory.reduce((s, c) => s + c.amount, 0), 8000)
  })
})

/* ============================ reconciliation ============================ */

describe('reconciliation', () => {
  it('total cash equals main available plus every pot balance', () => {
    // The worked example from the product brief, step by step.
    const rows = [
      income(40000),
      transfer(5000, MAIN.id, MAINTENANCE.id),
      transfer(3000, MAIN.id, ELECTRICITY.id),
      transfer(5000, MAIN.id, EMERGENCY.id),
      transfer(4000, MAIN.id, OWNER.id),
      expense(1658, ELECTRICITY.id),
      expense(2000, MAINTENANCE.id),
      withdrawal(2000, OWNER.id),
    ]

    assert.equal(available(rows, MAIN.id), 23000)
    assert.equal(available(rows, MAINTENANCE.id), 3000)
    assert.equal(available(rows, ELECTRICITY.id), 1342)
    assert.equal(available(rows, EMERGENCY.id), 5000)
    assert.equal(available(rows, OWNER.id), 2000)

    const check = reconcile(POTS, rows)
    assert.equal(check.balanced, true)
    assert.equal(check.totalCash, 34342)
    assert.equal(check.difference, 0)
  })

  it('holds after an edit changes an amount', () => {
    const rows = [income(50000), transfer(8000, MAIN.id, MAINTENANCE.id), expense(1500, MAINTENANCE.id)]
    assert.equal(available(rows, MAINTENANCE.id), 6500)

    // Editing is a change to the row itself — nothing else needs touching,
    // because no balance was ever stored anywhere.
    rows[2] = { ...rows[2], amount: 1800 }
    assert.equal(available(rows, MAINTENANCE.id), 6200)
    assert.equal(reconcile(POTS, rows).balanced, true)
    assert.equal(houseSummary(POTS, rows).totalCash, 48200)
  })

  it('holds after a row is voided, and leaves the history in place', () => {
    const rows = [income(50000), transfer(8000, MAIN.id, MAINTENANCE.id), expense(2000, MAINTENANCE.id)]
    rows[2] = { ...rows[2], status: 'voided' }

    assert.equal(available(rows, MAINTENANCE.id), 8000)
    assert.equal(houseSummary(POTS, rows).totalCash, 50000)
    assert.equal(reconcile(POTS, rows).balanced, true)
    assert.equal(rows.length, 3, 'the voided row is still on file')
  })

  it('holds when several months of activity are stacked up', () => {
    const rows = [
      income(40000, { date: on(1, 6) }),
      transfer(10000, MAIN.id, MAINTENANCE.id),
      expense(4000, MAINTENANCE.id, { date: on(12, 6) }),
      income(38000, { date: on(1, 7) }),
      withdrawal(5000, MAIN.id),
      income(45000, { date: on(1, 8) }),
      expense(1658, MAIN.id, { date: on(9, 8) }),
    ]
    assert.equal(reconcile(POTS, rows).balanced, true)
  })

  it('ignores a pot that no longer exists rather than inventing a balance', () => {
    const rows = [income(5000), transfer(1000, MAIN.id, 'deleted-pot')]
    // The money left Main; nothing claims it, so the check reports the break
    // instead of quietly hiding it.
    assert.equal(available(rows, MAIN.id), 4000)
    assert.equal(reconcile(POTS, rows).balanced, false)
  })
})

/* ============================ monthly figures =========================== */

describe('monthly statement', () => {
  const rows = [
    income(30000, { date: on(28, 7) }),
    expense(5000, MAIN.id, { date: on(29, 7) }),
    income(40000, { date: on(3, 8) }),
    income(6000, { date: on(5, 8) }),
    expense(1658, MAIN.id, { date: on(9, 8) }),
    expense(4500, MAIN.id, { date: on(15, 8) }),
    withdrawal(3000, MAIN.id),
    transfer(9000, MAIN.id, MAINTENANCE.id),
    income(1000, { date: on(2, 9) }),
  ]

  const august = monthlyStatement(rows, '2026-08')

  it('carries in everything that happened before the month', () => {
    assert.equal(august.openingBalance, 25000)
  })

  it('totals only that month, and closes on opening plus net flow', () => {
    assert.equal(august.income, 46000)
    assert.equal(august.expenses, 6158)
    assert.equal(august.ownerWithdrawals, 3000)
    assert.equal(august.netCashFlow, 36842)
    assert.equal(august.closingBalance, 61842)
  })

  it('leaves internal transfers out of both sides', () => {
    // The 9,000 set aside for maintenance is in neither income nor expenses.
    assert.equal(august.income + august.openingBalance - august.expenses - august.ownerWithdrawals, 61842)
  })

  it("one month's closing balance is the next month's opening", () => {
    assert.equal(monthlyStatement(rows, '2026-09').openingBalance, august.closingBalance)
  })

  it('lists months oldest first', () => {
    const months = recentMonths(new Date(2026, 7, 27), 3)
    assert.deepEqual(months, ['2026-06', '2026-07', '2026-08'])
  })
})

/* ========================= tenant recoverables ========================== */

describe('tenant recoverable expense', () => {
  it('is a house expense and a receivable at the same time', () => {
    const rows = [
      income(50000),
      expense(500, MAIN.id, { scope: 'tenant', tenantId: 'rajashree', categoryId: 'repair' }),
    ]
    // The house really paid the 500 — that is an expense, not a transfer.
    assert.equal(houseSummary(POTS, rows).totalExpenses, 500)
    assert.equal(houseSummary(POTS, rows).totalCash, 49500)
    // And the tenant now owes it, tracked as a debt rather than as cash.
    assert.equal(debtStatusFor(500, 0), 'pending')
  })

  it('settling it brings cash back in and clears the debt', () => {
    const rows = [
      income(50000),
      expense(500, MAIN.id, { scope: 'tenant', tenantId: 'rajashree' }),
      {
        id: 'settle',
        type: 'debt_settlement' as const,
        amount: 500,
        date: on(20),
        fromPot: null,
        toPot: MAIN.id,
      },
    ]
    assert.equal(houseSummary(POTS, rows).totalCash, 50000)
    assert.equal(debtStatusFor(500, 500), 'settled')
  })

  it('tracks a part payment as partly settled', () => {
    assert.equal(debtStatusFor(500, 200), 'partial')
  })

  it('paying a vendor we owe reduces cash', () => {
    const rows = [
      income(50000),
      { id: 'pay', type: 'debt_settlement' as const, amount: 3000, date: on(20), fromPot: MAIN.id, toPot: null },
    ]
    assert.equal(houseSummary(POTS, rows).totalCash, 47000)
  })
})

/* ============================== memo rows =============================== */

describe('debt memos', () => {
  it('raising a debt moves no money at all', () => {
    const memo: LedgerRow = {
      id: 'memo',
      type: 'debt',
      amount: 3000,
      date: on(2),
      fromPot: null,
      toPot: null,
    }
    assert.equal(cashEffect(memo), 0)
    assert.equal(houseSummary(POTS, [income(10000), memo]).totalCash, 10000)
  })
})

/* ============================== pot rules =============================== */

describe('pot rules', () => {
  it('the Main Pot can never be removed', () => {
    assert.equal(canRemovePot(MAIN, false).ok, false)
  })

  it('a pot holding history is archived, not deleted', () => {
    assert.equal(canRemovePot(MAINTENANCE, true).ok, false)
  })

  it('an unused pot may be deleted outright', () => {
    assert.equal(canRemovePot(MAINTENANCE, false).ok, true)
  })

  it('allocation shares add up to the whole', () => {
    const rows = [income(40000), transfer(10000, MAIN.id, MAINTENANCE.id), transfer(5000, MAIN.id, EMERGENCY.id)]
    const slices = allocationBreakdown(POTS, rows)
    assert.equal(Math.round(slices.reduce((s, x) => s + x.share, 0)), 100)
    assert.equal(slices.reduce((s, x) => s + x.amount, 0), 40000)
  })

  it('warns when a pot is nearly empty', () => {
    const rows = [income(20000), transfer(5000, MAIN.id, EMERGENCY.id), expense(4200, EMERGENCY.id)]
    const alerts = financeAlerts({ pots: POTS, rows, receivable: 0, payable: 0, upcomingPlanned: [] })
    assert.ok(alerts.some((a) => a.code === 'pot-low' && a.potId === EMERGENCY.id))
  })

  it('says plainly when money is sitting unallocated', () => {
    const alerts = financeAlerts({
      pots: POTS,
      rows: [income(25000)],
      receivable: 0,
      payable: 0,
      upcomingPlanned: [],
    })
    assert.ok(alerts.some((a) => a.code === 'unallocated'))
  })

  it('puts the most serious warning first', () => {
    const rows = [income(10000), transfer(1000, MAIN.id, MAINTENANCE.id), expense(4000, MAINTENANCE.id)]
    const alerts = financeAlerts({
      pots: POTS,
      rows,
      receivable: 500,
      payable: 3500,
      upcomingPlanned: [{ name: 'House painting', expectedAmount: 20000, dueMonth: '2026-10' }],
    })
    assert.equal(alerts[0].level, 'danger')
  })
})

/* ========================= the whole thing, end to end ==================== */

describe('a full month of house money', () => {
  /**
   * The scenario the feature was specified around, played out in order:
   * rent comes in, the owner sets money aside, real bills are paid out of the
   * pots they were set aside in, and the owner takes some for themselves.
   *
   * This is the acceptance test — if the figures below hold, the promise the
   * whole feature makes ("I have ₹X, ₹Y is reserved, ₹Z is spent, ₹A is free")
   * holds too.
   */
  const rows: LedgerRow[] = [
    // Step 1–2: rent collected from four tenants — ₹40,000 into the Main Pot.
    income(8000),
    income(12000),
    income(12000),
    income(8000),

    // Step 3: the owner sets money aside.
    transfer(5000, MAIN.id, MAINTENANCE.id),
    transfer(3000, MAIN.id, ELECTRICITY.id),
    transfer(5000, MAIN.id, EMERGENCY.id),
    transfer(5000, MAIN.id, OWNER.id),

    // Steps 4–5: real bills, each paid out of the pot it was set aside in.
    expense(1658, ELECTRICITY.id),
    expense(2000, MAINTENANCE.id),

    // Step 6: the owner takes ₹2,000 of the ₹5,000 reserved for them.
    withdrawal(2000, OWNER.id),
  ]

  it('leaves each pot holding exactly what it should', () => {
    assert.equal(available(rows, MAINTENANCE.id), 3000)
    assert.equal(available(rows, ELECTRICITY.id), 1342)
    assert.equal(available(rows, EMERGENCY.id), 5000)
    assert.equal(available(rows, OWNER.id), 3000)
  })

  it('leaves the Main Pot holding what was never set aside', () => {
    // 40,000 in, less 18,000 moved out to the four pots.
    assert.equal(available(rows, MAIN.id), 22000)
  })

  it('adds up: total cash is what the pots hold, to the paisa', () => {
    const summary = houseSummary(POTS, rows)
    // 40,000 received, less 3,658 spent and 2,000 withdrawn.
    assert.equal(summary.totalCash, 34342)
    assert.equal(summary.unallocated + summary.allocated, 34342)
    assert.equal(reconcile(POTS, rows).balanced, true)
  })

  it('counts the ₹18,000 of allocations as neither income nor expense', () => {
    const summary = houseSummary(POTS, rows)
    assert.equal(summary.totalIncome, 40000)
    assert.equal(summary.totalExpenses, 3658)
    assert.equal(summary.totalOwnerWithdrawals, 2000)
  })

  it('keeps the owner’s withdrawal out of the running costs', () => {
    const august = monthlyStatement(rows, '2026-08')
    assert.equal(august.income, 40000)
    assert.equal(august.expenses, 3658)
    assert.equal(august.ownerWithdrawals, 2000)
    // Profit is income less running costs; taking money out is not a cost.
    assert.equal(august.operatingProfit, 36342)
    assert.equal(august.netCashFlow, 34342)
    assert.equal(august.closingBalance, 34342)
  })
})

/* ============================ running balances ============================ */

describe('the running balance column', () => {
  // Three cash movements and one allocation, in the order they happened.
  const first = income(10000)
  const setAside = transfer(4000, MAIN.id, MAINTENANCE.id)
  const paid = expense(1500, MAINTENANCE.id)
  const later = income(2000)
  const chronological = [first, setAside, paid, later]

  // The balance as at the earliest row, inclusive — what the database returns.
  const openingAtFirst = 10000

  it('walks forward from the earliest row when read oldest first', () => {
    const balances = runningBalances(chronological, openingAtFirst, 'asc')
    assert.equal(balances.get(first.id), 10000)
    assert.equal(balances.get(setAside.id), 10000) // an allocation moves no cash
    assert.equal(balances.get(paid.id), 8500)
    assert.equal(balances.get(later.id), 10500)
  })

  it('gives the same answer when the page is read newest first', () => {
    const balances = runningBalances([...chronological].reverse(), openingAtFirst, 'desc')
    assert.equal(balances.get(first.id), 10000)
    assert.equal(balances.get(setAside.id), 10000)
    assert.equal(balances.get(paid.id), 8500)
    assert.equal(balances.get(later.id), 10500)
  })

  it('ends on the same figure the house summary reports', () => {
    const balances = runningBalances(chronological, openingAtFirst, 'asc')
    assert.equal(balances.get(later.id), houseSummary(POTS, chronological).totalCash)
  })

  it('carries a voided row forward without changing the balance', () => {
    const rows = [first, { ...paid, status: 'voided' as const }]
    const balances = runningBalances(rows, openingAtFirst, 'asc')
    assert.equal(balances.get(paid.id), 10000)
  })

  it('returns nothing for an empty page rather than guessing', () => {
    assert.equal(runningBalances([], 5000, 'desc').size, 0)
  })
})
