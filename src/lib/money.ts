// All the money math lives here, separate from the UI, so it is easy to test
// and easy to reason about. Every function is "pure": same input, same output.

import type {
  Account,
  BalanceCheck,
  Cents,
  Expense,
  Gig,
  ISODate,
  Payment,
  Shift,
  Transfer,
} from "../types"

// ---------- formatting ----------

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" })

/** 123456 -> "$1,234.56" */
export const formatCents = (c: Cents): string => usd.format(c / 100)

/** Like formatCents but puts the minus sign first: -$5.00 */
export const signed = (c: Cents): string => (c < 0 ? `-${formatCents(-c)}` : formatCents(c))

export const CATEGORY_LABEL: Record<string, string> = {
  gas: "Gas", food: "Food", car: "Car", work_gear: "Work gear", fun: "Fun", bills: "Bills", other: "Other",
}

/** "12.34" -> 1234. Returns null for junk input so forms can show an error. */
export function parseDollars(input: string): Cents | null {
  const n = Number(input.replace(/[$,\s]/g, ""))
  return Number.isFinite(n) ? Math.round(n * 100) : null
}

// ---------- pay and overtime ----------

const OVERTIME_AFTER_HOURS = 40
const OVERTIME_MULTIPLIER = 1.5

/** Sunday that starts the week containing `date` (DSP pay weeks run Sun-Sat). */
export function weekStart(date: ISODate): ISODate {
  const d = new Date(date + "T00:00:00")
  d.setDate(d.getDate() - d.getDay())
  // Build the string from local date parts. toISOString() converts to UTC,
  // which can shift the day near midnight.
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/**
 * Gross pay for each shift, keyed by shift id. Overtime is per gig, per week:
 * the hours that push a week past 40 are paid at 1.5x.
 */
export function payByShift(shifts: Shift[], gigs: Gig[]): Map<string, Cents> {
  const gigById = new Map(gigs.map((g) => [g.id, g]))
  const hoursSoFar = new Map<string, number>() // key: gig_id + week
  const result = new Map<string, Cents>()

  const sorted = [...shifts].sort((a, b) => a.date.localeCompare(b.date))
  for (const s of sorted) {
    const gig = gigById.get(s.gig_id)
    if (s.bonus || !gig || gig.pay_type === "per_job" || gig.hourly_rate === null) {
      result.set(s.id, s.manual_pay ?? 0)
      continue
    }
    const key = `${gig.id}|${weekStart(s.date)}`
    const before = hoursSoFar.get(key) ?? 0
    const hours = Number(s.hours ?? 0)
    const after = before + hours
    hoursSoFar.set(key, after)

    const otHours = gig.overtime_eligible
      ? Math.max(0, after - Math.max(before, OVERTIME_AFTER_HOURS))
      : 0
    const regHours = hours - otHours
    const pay = gig.hourly_rate * (regHours + otHours * OVERTIME_MULTIPLIER)
    result.set(s.id, Math.round(pay))
  }
  return result
}

// ---------- balances ----------

/**
 * Every account is treated as "value to me". Cash and debit are positive.
 * Credit is negative, because what you owe takes away from what you have.
 * That way, total capital is just the sum of all accounts.
 */
export function accountValue(
  account: Account,
  data: { payments: Payment[]; expenses: Expense[]; transfers: Transfer[] },
  asOf?: ISODate,
): Cents {
  const inRange = (d: ISODate) => d >= account.opening_date && (!asOf || d <= asOf)

  let value = account.kind === "credit" ? -account.opening_balance : account.opening_balance

  for (const p of data.payments) {
    if (p.status === "received" && p.account_id === account.id && p.received_date && inRange(p.received_date)) {
      value += p.amount
    }
  }
  for (const e of data.expenses) {
    if (e.account_id === account.id && inRange(e.date)) value -= e.amount
  }
  for (const t of data.transfers) {
    if (!inRange(t.date)) continue
    if (t.to_account_id === account.id) value += t.amount
    if (t.from_account_id === account.id) value -= t.amount
  }
  return value
}

/** What the screen shows: credit as a positive "owed" number. */
export const displayBalance = (account: Account, value: Cents): Cents =>
  account.kind === "credit" ? -value : value

/** Cash + debit (+ brokerage) minus credit owed. */
export function totalCapital(
  accounts: Account[],
  data: Parameters<typeof accountValue>[1],
  opts: { includeBrokerage: boolean } = { includeBrokerage: false },
): Cents {
  return accounts
    .filter((a) => opts.includeBrokerage || a.kind !== "brokerage")
    .reduce((sum, a) => sum + accountValue(a, data), 0)
}

/** Positive = the bank shows more than the app (unlogged income). Negative = unlogged spending. */
export function checkDifference(
  check: BalanceCheck,
  account: Account,
  data: Parameters<typeof accountValue>[1],
): Cents {
  const appSays = displayBalance(account, accountValue(account, data, check.date))
  return check.actual_balance - appSays
}

// ---------- gas ----------

/** Miles per gallon between consecutive fill-ups that have odometer readings. */
export function mpgHistory(expenses: Expense[]): { date: ISODate; mpg: number; costPerMile: number }[] {
  const fills = expenses
    .filter((e) => e.category === "gas" && e.odometer !== null && e.gallons)
    .sort((a, b) => a.odometer! - b.odometer!)
  const out = []
  for (let i = 1; i < fills.length; i++) {
    const miles = fills[i].odometer! - fills[i - 1].odometer!
    if (miles <= 0) continue
    // Fill-to-fill method: the gas you just bought replaced what the last miles burned.
    out.push({
      date: fills[i].date,
      mpg: miles / fills[i].gallons!,
      costPerMile: fills[i].amount / 100 / miles,
    })
  }
  return out
}

// ---------- summaries (formulas from the original tracker) ----------
//
//   pay before tax      = hours * rate   (+ overtime)
//   profit so far       = total pay * (1 - tax rate) - total gas
//   left to goal        = max(0, goal - profit so far)
//   profit after spend  = profit so far - total other spending

export type Range = { from: ISODate; to: ISODate }

export type Summary = {
  earned: Cents // shift pay (before tax) + salary and one-time income received
  fromPaychecks: Cents // the salary / one-time part of earned (already take-home)
  takeHome: Cents // earned minus the tax estimate
  taxEstimate: Cents // tax rate * pay from jobs that withhold taxes (W-2) only
  gas: Cents
  otherSpending: Cents
  spent: Cents // gas + other
  profit: Cents // goal formula: takeHome - gas
  profitAfterSpend: Cents // profit - other spending
  hours: number
  batches: number // per_job gigs (Instacart, Shipt)
  stops: number
  shiftDays: number
}

export function summarize(
  shifts: Shift[],
  gigs: Gig[],
  expenses: Expense[],
  taxRate: number,
  range: Range,
  payments: Payment[] = [],
): Summary {
  const inRange = (d: ISODate) => d >= range.from && d <= range.to
  const pay = payByShift(shifts, gigs) // computed over ALL shifts so weekly overtime is right
  const rangeShifts = shifts.filter((s) => inRange(s.date))
  // Salary and one-time sources have no shifts: their income is the payments received.
  // (Hourly and per-job paychecks are left out, since their shifts already count.)
  const paycheckSources = new Set(gigs.filter((g) => g.pay_type === "salary" || g.pay_type === "one_time").map((g) => g.id))
  const fromPaychecks = payments
    .filter((p) => p.status === "received" && p.gig_id && paycheckSources.has(p.gig_id) && inRange(p.received_date ?? p.expected_date))
    .reduce((sum, p) => sum + p.amount, 0)
  const earned = rangeShifts.reduce((sum, s) => sum + (pay.get(s.id) ?? 0), 0) + fromPaychecks
  // Only W-2 jobs take taxes out. 1099 pay (Instacart) is counted in full;
  // taxes on it are settled at tax time, outside the app.
  const withheld = new Set(gigs.filter((g) => g.taxes_withheld).map((g) => g.id))
  const withheldEarned = rangeShifts.filter((s) => withheld.has(s.gig_id)).reduce((sum, s) => sum + (pay.get(s.id) ?? 0), 0)
  const taxEstimate = Math.round(withheldEarned * taxRate)
  const takeHome = earned - taxEstimate
  const rangeExpenses = expenses.filter((e) => inRange(e.date))
  const gas = rangeExpenses.filter((e) => e.category === "gas").reduce((s, e) => s + e.amount, 0)
  const spent = rangeExpenses.reduce((s, e) => s + e.amount, 0)
  const profit = takeHome - gas
  return {
    earned,
    fromPaychecks,
    takeHome,
    taxEstimate,
    gas,
    otherSpending: spent - gas,
    spent,
    profit,
    profitAfterSpend: profit - (spent - gas),
    hours: rangeShifts.reduce((s, x) => s + Number(x.hours ?? 0), 0),
    batches: rangeShifts.reduce((n, x) => n + (x.batches ?? 0), 0),
    stops: rangeShifts.reduce((n, x) => n + (x.batches ? stopsOf(x) : 0), 0),
    shiftDays: new Set(rangeShifts.filter((s) => !s.bonus).map((s) => s.date)).size,
  }
}

// ---------- batches (per_job gigs: Instacart, Shipt) ----------

export type BatchStats = {
  batches: number
  stops: number
  pay: Cents
  perBatch: Cents | null
  perStop: Cents | null
  /** Door-to-door time, only from shifts that logged start/end times. */
  hours: number
  perHour: Cents | null
  /** Per hour minus gas, only from shifts with times AND miles. */
  perHourAfterGas: Cents | null
  miles: number
}

/** Stops on a shift. Old rows have no stops, which means one stop per batch. */
export const stopsOf = (s: Shift): number => s.stops ?? s.batches ?? 0

/**
 * Totals and averages for per_job shifts. Only shifts that logged batches count.
 * costPerMile is in dollars (from gasCostPerMile) and is used for "after gas".
 */
export function batchStats(shifts: Shift[], costPerMile: number): BatchStats {
  let batches = 0, stops = 0, pay = 0, miles = 0
  let timedHours = 0, timedPay = 0
  let gasHours = 0, gasPay = 0, gasCost = 0
  for (const s of shifts) {
    if (!s.batches) continue
    const p = s.manual_pay ?? 0
    batches += s.batches
    stops += stopsOf(s)
    pay += p
    miles += Number(s.miles ?? 0)
    if (s.start_time && s.hours) {
      const h = Number(s.hours)
      timedHours += h
      timedPay += p
      if (s.miles !== null) {
        gasHours += h
        gasPay += p
        gasCost += Number(s.miles) * costPerMile * 100
      }
    }
  }
  return {
    batches,
    stops,
    pay,
    perBatch: batches > 0 ? Math.round(pay / batches) : null,
    perStop: stops > 0 ? Math.round(pay / stops) : null,
    hours: timedHours,
    perHour: timedHours > 0 ? Math.round(timedPay / timedHours) : null,
    perHourAfterGas: gasHours > 0 ? Math.round((gasPay - gasCost) / gasHours) : null,
    miles,
  }
}

/** One row per day that had batches, newest first. */
export function batchesByDay(shifts: Shift[], costPerMile: number): ({ date: ISODate } & BatchStats)[] {
  const days = new Map<ISODate, Shift[]>()
  for (const s of shifts) {
    if (!s.batches) continue
    days.set(s.date, [...(days.get(s.date) ?? []), s])
  }
  return [...days]
    .map(([date, list]) => ({ date, ...batchStats(list, costPerMile) }))
    .sort((a, b) => b.date.localeCompare(a.date))
}

// ---------- gas cost per mile ----------

export const ASSUMED_MPG = 25
export const ASSUMED_PRICE = 3.0 // $/gal until you log a fill-up with gallons

/**
 * Dollars per mile: your real fill-to-fill numbers once you have two fill-ups
 * with odometer readings, otherwise a guess from $/gal and an assumed MPG.
 */
export function gasCostPerMile(expenses: Expense[]): {
  costPerMile: number
  real: boolean
  avgMpg: number | null
  pricePerGal: number | null
} {
  const fills = expenses.filter((e) => e.category === "gas")
  const withGallons = fills.filter((e) => e.gallons)
  const gallons = withGallons.reduce((s, e) => s + Number(e.gallons), 0)
  const pricePerGal = gallons > 0 ? withGallons.reduce((s, e) => s + e.amount, 0) / 100 / gallons : null
  const history = mpgHistory(fills)
  const avgMpg = history.length ? history.reduce((s, h) => s + h.mpg, 0) / history.length : null
  const real = history.length ? history.reduce((s, h) => s + h.costPerMile, 0) / history.length : null
  return {
    costPerMile: real ?? (pricePerGal ?? ASSUMED_PRICE) / (avgMpg ?? ASSUMED_MPG),
    real: real !== null,
    avgMpg,
    pricePerGal,
  }
}

/** Every date from `from` to `to`, inclusive. */
export function eachDay(range: Range): ISODate[] {
  const out: ISODate[] = []
  const d = new Date(range.from + "T00:00:00")
  const end = new Date(range.to + "T00:00:00")
  const pad = (n: number) => String(n).padStart(2, "0")
  while (d <= end) {
    out.push(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`)
    d.setDate(d.getDate() + 1)
  }
  return out
}

/** Whole days from a to b (b - a). */
export const daysBetween = (a: ISODate, b: ISODate): number =>
  Math.round((new Date(b + "T00:00:00").getTime() - new Date(a + "T00:00:00").getTime()) / 86_400_000)

/** "2026-12-23" -> "Dec 23" */
export const shortDate = (d: ISODate): string =>
  new Date(d + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })

/** "2026-12-20" + 6 -> "2026-12-26" */
export function addDays(date: ISODate, n: number): ISODate {
  const d = new Date(date + "T00:00:00")
  d.setDate(d.getDate() + n)
  const pad = (x: number) => String(x).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
