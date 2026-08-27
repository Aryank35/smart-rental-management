/**
 * House money calculation engine.
 *
 * Pure functions: no database, no Express, no React. Everything arrives in
 * plain rows and everything the caller needs — pot balances, the house summary,
 * monthly statements, category breakdowns, alerts — comes back.
 *
 * This is the only place a money figure is worked out. The API returns its
 * output and the frontend renders it; no balance is ever computed in a
 * component, and none is cached on a document.
 *
 * The one idea the whole file rests on: a transaction names a pot on the side
 * money left (`fromPot`) and the side it landed (`toPot`), with null meaning
 * outside the house. Cash therefore only changes when exactly one side is
 * null — which is why moving money between pots cannot change the total, and
 * why nothing has to remember not to count an allocation as an expense.
 */

export type TransactionType =
  | 'income'
  | 'expense'
  | 'transfer'
  | 'owner_withdrawal'
  | 'debt'
  | 'debt_settlement'

export type PotType = 'main' | 'expense' | 'savings' | 'owner' | 'emergency'
export type PotStatus = 'active' | 'paused' | 'completed' | 'archived'
export type Scope = 'common' | 'property' | 'tenant' | 'owner'

/** A transaction reduced to just what the arithmetic needs. */
export interface LedgerRow {
  id: string
  type: TransactionType
  amount: number
  date: Date
  /** Pot the money left, or null if it came from outside the house. */
  fromPot: string | null
  /** Pot the money landed in, or null if it left the house. */
  toPot: string | null
  categoryId?: string | null
  scope?: Scope
  tenantId?: string | null
  status?: 'active' | 'voided'
}

export interface PotRow {
  id: string
  name: string
  type: PotType
  status: PotStatus
  targetAmount?: number
}

/** What one pot holds, and what has happened to the money put into it. */
export interface PotBalance {
  potId: string
  /** Money moved into this pot from another pot, less what moved on again. */
  allocated: number
  /** Money that has actually left the house from this pot. */
  spent: number
  /** What the pot still holds. Negative means it was overspent. */
  available: number
  /** Money received straight into this pot from outside (income, settlements). */
  received: number
  /** True when more has been spent than was ever put in. */
  overspent: boolean
}

/* ------------------------- the two primitive rules ------------------------ */

/** Voided rows stay on file but count for nothing. */
export const isLive = (row: Pick<LedgerRow, 'status'>) => (row.status ?? 'active') !== 'voided'

/**
 * How much this row changes the total money in the house.
 *
 * +amount when money came in from outside, -amount when it left, and exactly
 * zero when both ends are pots — which is the whole guarantee behind
 * "an internal transfer is not income and not an expense".
 */
export function cashEffect(row: LedgerRow): number {
  if (!isLive(row)) return 0
  const inbound = row.toPot !== null
  const outbound = row.fromPot !== null
  if (inbound && !outbound) return row.amount
  if (outbound && !inbound) return -row.amount
  return 0 // pot to pot, or a memo touching neither side
}

/* ------------------------------ pot balances ------------------------------ */

/**
 * Balance every pot from the ledger.
 *
 * `allocated` counts money moved in from another pot, `received` money that
 * arrived from outside, and `spent` money that left the house. Money moved on
 * to a different pot is taken back out of `allocated`, so a pot only ever
 * claims what it still holds.
 */
export function potBalances(pots: PotRow[], rows: LedgerRow[]): Map<string, PotBalance> {
  const balances = new Map<string, PotBalance>(
    pots.map((p) => [
      p.id,
      { potId: p.id, allocated: 0, spent: 0, available: 0, received: 0, overspent: false },
    ])
  )

  /** A pot that no longer exists is ignored rather than invented. */
  const at = (id: string | null) => (id === null ? undefined : balances.get(id))

  for (const row of rows) {
    if (!isLive(row)) continue
    const from = at(row.fromPot)
    const to = at(row.toPot)

    if (from && to) {
      // Internal transfer: allocation moves, cash does not.
      from.allocated -= row.amount
      to.allocated += row.amount
    } else if (to) {
      to.received += row.amount
    } else if (from) {
      from.spent += row.amount
    }
  }

  for (const balance of balances.values()) {
    balance.allocated = round2(balance.allocated)
    balance.received = round2(balance.received)
    balance.spent = round2(balance.spent)
    balance.available = round2(balance.allocated + balance.received - balance.spent)
    balance.overspent = balance.available < 0
  }
  return balances
}

/* ----------------------------- house summary ------------------------------ */

export interface HouseSummary {
  /** Every rupee the house holds, wherever it sits. */
  totalCash: number
  /** Sitting in the Main Pot, reserved for nothing yet. */
  unallocated: number
  /** Held in the other pots. */
  allocated: number
  /** Income received, all time. */
  totalIncome: number
  /** Money actually spent, all time — allocations are not spending. */
  totalExpenses: number
  /** Taken by the owner, all time. Not an operating expense. */
  totalOwnerWithdrawals: number
}

/**
 * The headline figures.
 *
 * `totalCash` is summed from the ledger and `unallocated + allocated` from the
 * pots; the two are worked out independently and must agree. `reconcile()` is
 * what checks that they do.
 */
export function houseSummary(pots: PotRow[], rows: LedgerRow[]): HouseSummary {
  const balances = potBalances(pots, rows)
  const mainIds = new Set(pots.filter((p) => p.type === 'main').map((p) => p.id))

  let unallocated = 0
  let allocated = 0
  for (const pot of pots) {
    const available = balances.get(pot.id)?.available ?? 0
    if (mainIds.has(pot.id)) unallocated += available
    else allocated += available
  }

  let totalCash = 0
  let totalIncome = 0
  let totalExpenses = 0
  let totalOwnerWithdrawals = 0

  for (const row of rows) {
    if (!isLive(row)) continue
    const effect = cashEffect(row)
    totalCash += effect
    if (effect > 0) totalIncome += row.amount
    else if (effect < 0) {
      if (row.type === 'owner_withdrawal') totalOwnerWithdrawals += row.amount
      else totalExpenses += row.amount
    }
  }

  return {
    totalCash: round2(totalCash),
    unallocated: round2(unallocated),
    allocated: round2(allocated),
    totalIncome: round2(totalIncome),
    totalExpenses: round2(totalExpenses),
    totalOwnerWithdrawals: round2(totalOwnerWithdrawals),
  }
}

/**
 * The invariant the whole feature stands on:
 *
 *     total cash  =  main available  +  every other pot's available
 *
 * Rounded to the paisa before comparing, so floating-point dust in a rate-based
 * amount never reports a false break.
 */
export function reconcile(pots: PotRow[], rows: LedgerRow[]) {
  const summary = houseSummary(pots, rows)
  const fromPots = round2(summary.unallocated + summary.allocated)
  const fromLedger = round2(summary.totalCash)
  return {
    balanced: fromPots === fromLedger,
    totalCash: fromLedger,
    potTotal: fromPots,
    difference: round2(fromLedger - fromPots),
  }
}

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

/* ---------------------------- monthly statement --------------------------- */

/** Canonical month key for a date, e.g. "2026-08". Local time, like the app. */
export function monthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export interface MonthlyStatement {
  month: string
  openingBalance: number
  income: number
  expenses: number
  ownerWithdrawals: number
  /** income - expenses. Excludes owner withdrawals, which are not costs. */
  operatingProfit: number
  /** What actually happened to the cash, withdrawals included. */
  netCashFlow: number
  closingBalance: number
}

/**
 * One month's statement, with the opening balance carried in from every
 * movement before the month started — so a month read on its own still shows
 * where the house began.
 */
export function monthlyStatement(rows: LedgerRow[], month: string): MonthlyStatement {
  let opening = 0
  let income = 0
  let expenses = 0
  let ownerWithdrawals = 0

  for (const row of rows) {
    if (!isLive(row)) continue
    const effect = cashEffect(row)
    if (effect === 0) continue
    const key = monthKey(row.date)
    if (key < month) {
      opening += effect
      continue
    }
    if (key !== month) continue
    if (effect > 0) income += row.amount
    else if (row.type === 'owner_withdrawal') ownerWithdrawals += row.amount
    else expenses += row.amount
  }

  const netCashFlow = income - expenses - ownerWithdrawals
  return {
    month,
    openingBalance: round2(opening),
    income: round2(income),
    expenses: round2(expenses),
    ownerWithdrawals: round2(ownerWithdrawals),
    operatingProfit: round2(income - expenses),
    netCashFlow: round2(netCashFlow),
    closingBalance: round2(opening + netCashFlow),
  }
}

/** Statements for a run of months, oldest first — the cash-flow chart. */
export function monthlySeries(rows: LedgerRow[], months: string[]): MonthlyStatement[] {
  return months.map((month) => monthlyStatement(rows, month))
}

/** The `count` months ending at `end` (inclusive), oldest first. */
export function recentMonths(end: Date, count: number): string[] {
  return Array.from({ length: count }, (_, i) =>
    monthKey(new Date(end.getFullYear(), end.getMonth() - (count - 1 - i), 1))
  )
}

/* --------------------------- running balances ----------------------------- */

/**
 * The house balance as at each row of one page of the ledger — the last column
 * of a bank statement.
 *
 * The caller supplies `openingBalance`: the balance as at the *earliest* row on
 * the page, inclusive of that row, which the database can work out in a single
 * aggregation. Everything after it is a forward walk, so a page of 25 rows
 * costs one query rather than 25.
 *
 * `rows` arrive in the order they are displayed; `order` says which end is the
 * earliest. Rows that move no cash (an allocation) carry the balance forward
 * unchanged, which is exactly right — they did not change what the house holds.
 */
export function runningBalances(
  rows: LedgerRow[],
  openingBalance: number,
  order: 'asc' | 'desc' = 'desc'
): Map<string, number> {
  const balances = new Map<string, number>()
  if (!rows.length) return balances

  const chronological = order === 'desc' ? [...rows].reverse() : rows
  let running = round2(openingBalance)
  balances.set(chronological[0].id, running)

  for (let i = 1; i < chronological.length; i++) {
    running = round2(running + cashEffect(chronological[i]))
    balances.set(chronological[i].id, running)
  }
  return balances
}

/* ------------------------------- breakdowns ------------------------------- */

export interface CategoryTotal {
  categoryId: string | null
  amount: number
  share: number
}

function groupByCategory(rows: LedgerRow[], keep: (row: LedgerRow) => boolean, months?: string[]) {
  const within = months ? new Set(months) : null
  const totals = new Map<string | null, number>()
  let grand = 0

  for (const row of rows) {
    if (!isLive(row)) continue
    if (!keep(row)) continue
    if (within && !within.has(monthKey(row.date))) continue
    const key = row.categoryId ?? null
    totals.set(key, (totals.get(key) ?? 0) + row.amount)
    grand += row.amount
  }

  return [...totals.entries()]
    .map(([categoryId, amount]) => ({
      categoryId,
      amount: round2(amount),
      share: grand ? round2((amount / grand) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount)
}

/**
 * Spending grouped by category over the given months (all time when omitted).
 * Owner withdrawals are left out — they are not a cost of running the house.
 */
export function expensesByCategory(rows: LedgerRow[], months?: string[]): CategoryTotal[] {
  return groupByCategory(
    rows,
    (row) => row.type !== 'owner_withdrawal' && cashEffect(row) < 0,
    months
  )
}

/** Income grouped by category over the given months (all time when omitted). */
export function incomeByCategory(rows: LedgerRow[], months?: string[]): CategoryTotal[] {
  return groupByCategory(rows, (row) => cashEffect(row) > 0, months)
}

/** How the house's money is currently divided across its pots, as percentages. */
export function allocationBreakdown(pots: PotRow[], rows: LedgerRow[]) {
  const balances = potBalances(pots, rows)
  const total = pots.reduce((sum, p) => sum + Math.max(balances.get(p.id)?.available ?? 0, 0), 0)
  return pots
    .map((pot) => {
      const available = Math.max(balances.get(pot.id)?.available ?? 0, 0)
      return {
        potId: pot.id,
        name: pot.name,
        type: pot.type,
        amount: round2(available),
        share: total ? round2((available / total) * 100) : 0,
      }
    })
    .filter((slice) => slice.amount > 0)
    .sort((a, b) => b.amount - a.amount)
}

/* --------------------------------- alerts --------------------------------- */

export interface FinanceAlert {
  level: 'info' | 'warning' | 'danger'
  code: string
  message: string
  potId?: string
}

export interface AlertInput {
  pots: PotRow[]
  rows: LedgerRow[]
  receivable: number
  payable: number
  /** Plans still ahead, for the "money is spoken for" notice. */
  upcomingPlanned: { name: string; expectedAmount: number; dueMonth: string }[]
  /** A pot reads as "running low" below this share of what was put into it. */
  lowBalanceRatio?: number
}

/**
 * The handful of things worth telling the owner, most serious first.
 *
 * These warn; they never block. Spending past an allocation is the owner's
 * call — the app's job is to say so plainly, not to refuse.
 */
export function financeAlerts(input: AlertInput): FinanceAlert[] {
  const { pots, rows, receivable, payable, upcomingPlanned, lowBalanceRatio = 0.2 } = input
  const balances = potBalances(pots, rows)
  const alerts: FinanceAlert[] = []

  for (const pot of pots) {
    if (pot.status === 'archived') continue
    const balance = balances.get(pot.id)
    if (!balance) continue
    const putIn = balance.allocated + balance.received

    if (balance.available < 0) {
      alerts.push({
        level: 'danger',
        code: 'pot-overspent',
        potId: pot.id,
        message: `${pot.name} is overspent by ${Math.abs(balance.available)}.`,
      })
    } else if (pot.type !== 'main' && putIn > 0 && balance.available < putIn * lowBalanceRatio) {
      alerts.push({
        level: 'warning',
        code: 'pot-low',
        potId: pot.id,
        message: `${pot.name} has only ${balance.available} left.`,
      })
    }
  }

  const main = pots.find((p) => p.type === 'main')
  const unallocated = main ? (balances.get(main.id)?.available ?? 0) : 0
  if (unallocated > 0) {
    alerts.push({
      level: 'info',
      code: 'unallocated',
      potId: main?.id,
      message: `${round2(unallocated)} is not set aside for anything yet.`,
    })
  }

  if (payable > 0) {
    alerts.push({ level: 'warning', code: 'payable', message: `${round2(payable)} still to pay out.` })
  }
  if (receivable > 0) {
    alerts.push({ level: 'info', code: 'receivable', message: `${round2(receivable)} owed to you.` })
  }

  for (const plan of upcomingPlanned.slice(0, 3)) {
    alerts.push({
      level: 'info',
      code: 'planned',
      message: `${round2(plan.expectedAmount)} planned for ${plan.name}.`,
    })
  }

  const order = { danger: 0, warning: 1, info: 2 } as const
  return alerts.sort((a, b) => order[a.level] - order[b.level])
}

/* ------------------------------- guard rules ------------------------------ */

/**
 * Whether a proposed movement is allowed, and why not when it isn't.
 *
 * Only genuinely broken movements are refused: a non-positive amount, one that
 * goes nowhere, or a pot-to-pot move that would set aside money the source pot
 * never had. Spending past an allocation is not refused — that is the owner's
 * money and their decision; `financeAlerts` flags it instead.
 */
export function validateMovement(input: {
  amount: number
  fromPot: string | null
  toPot: string | null
  /** What the source pot currently holds; omit when it should not be checked. */
  fromAvailable?: number
}): { ok: true } | { ok: false; reason: string } {
  const { amount, fromPot, toPot, fromAvailable } = input

  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, reason: 'Enter an amount greater than zero.' }
  }
  if (fromPot === null && toPot === null) {
    return { ok: false, reason: 'This movement has no source and no destination.' }
  }
  if (fromPot !== null && fromPot === toPot) {
    return { ok: false, reason: 'Choose two different pots.' }
  }
  // Only a pot-to-pot move is capped: you cannot set aside money that is not
  // there. Paying a real bill out of a thin pot is allowed, and warned about.
  if (fromPot !== null && toPot !== null && fromAvailable !== undefined && amount > fromAvailable) {
    return { ok: false, reason: `That pot only holds ${round2(fromAvailable)}.` }
  }
  return { ok: true }
}

/** The Main Pot is the house itself — it cannot be archived or deleted. */
export function canRemovePot(
  pot: PotRow,
  hasHistory: boolean
): { ok: true } | { ok: false; reason: string } {
  if (pot.type === 'main') {
    return { ok: false, reason: 'The Main Pot is where house money lands — it cannot be removed.' }
  }
  if (hasHistory) {
    return {
      ok: false,
      reason: 'This pot has financial history. Archive it instead so its records stay intact.',
    }
  }
  return { ok: true }
}
