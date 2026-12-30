// The shape of every piece of data in the app.
//
// TypeScript notes:
// - `type X = { ... }` describes an object's fields. Nothing here runs; it is
//   only checked by the editor and the compiler.
// - `"a" | "b"` is a union: the value must be exactly one of those strings.
// - `field?: T` means optional (may be missing).
// - `T | null` means present but possibly empty, which is how a nullable
//   database column comes back from Supabase.
//
// MONEY IS STORED IN CENTS (whole numbers). 0.1 + 0.2 !== 0.3 in JavaScript,
// so $12.34 is stored as 1234 and only turned into dollars for display.

export type Cents = number
export type ISODate = string // "2026-12-23"
export type Id = string

/** Where money sits. Credit balance means "how much I owe". */
export type AccountKind = "cash" | "debit" | "credit" | "brokerage"

export type Account = {
  id: Id
  name: string // "Wallet", "Checking", "Visa"
  kind: AccountKind
  opening_balance: Cents // what you had (or owed) on opening_date
  opening_date: ISODate
}

export type PayType = "salary" | "hourly" | "per_job" | "one_time"
export type PaySchedule = "weekly" | "biweekly" | "semimonthly" | "monthly"

/**
 * An income source (the table is still called `gigs`).
 * - salary: fixed take-home paycheck on a schedule, recorded automatically on payday
 * - hourly: rate x hours from logged shifts
 * - per_job: what each logged outing paid (Instacart, Shipt)
 * - one_time: irregular amounts, logged as income when they come in
 */
export type Gig = {
  id: Id
  name: string // "Amazon DSP", "Instacart", "Accounting job"
  pay_type: PayType
  hourly_rate: Cents | null // only for hourly
  overtime_eligible: boolean // W-2 jobs (Amazon DSP) get 1.5x over 40 hrs/week
  taxes_withheld: boolean // W-2: tax estimate is subtracted. 1099/gig (Instacart): shown in full
  // salary only:
  paycheck_amount: Cents | null // take-home per check
  pay_schedule: PaySchedule | null
  next_payday: ISODate | null
  deposit_account_id: Id | null
  archived: boolean // hidden from forms, history kept
}

/** Work you did. Pay is calculated for hourly gigs, typed in for per_job. */
export type Shift = {
  id: Id
  gig_id: Id
  date: ISODate
  hours: number | null // hourly gigs; for per_job, filled in from the start/end times
  batches: number | null // per_job gigs: batches accepted (one batch can have several stops)
  stops: number | null // per_job gigs: customers delivered to; null on old rows = same as batches
  start_time: string | null // per_job gigs: "14:30:00", left home for the first batch
  end_time: string | null // per_job gigs: got back home after the last batch
  miles: number | null // per_job gigs: miles driven for the whole outing
  manual_pay: Cents | null // per_job gigs: what the app said you earned
  commute_from: "waterbury" | "hartford" | null // hourly gigs (Amazon) only
  paid: boolean // has the money for this shift arrived? Set together with payment_id
  payment_id: Id | null // the payout (a received payment) that paid this shift; deleting it makes the shift unpaid
  bonus: boolean // a promo bonus (e.g. $75 for 8/8 batches): manual_pay only, no hours/batches
  notes: string
}

/**
 * A paycheck or payout. "expected" means it's on the way; once it hits an
 * account it becomes "received" and starts counting toward your balances.
 * Keeping these apart means the app never counts money you don't have yet.
 */
export type Payment = {
  id: Id
  gig_id: Id | null // null for things like birthday cash or a school refund
  label: string
  amount: Cents // what actually lands (after taxes for W-2 jobs)
  status: "expected" | "received"
  expected_date: ISODate
  received_date: ISODate | null
  account_id: Id // where it lands
}

export type ExpenseCategory =
  | "gas"
  | "food"
  | "car"
  | "work_gear"
  | "fun"
  | "bills"
  | "other"

/** Money going out. Paying with credit raises what you owe instead of lowering cash. */
export type Expense = {
  id: Id
  date: ISODate
  amount: Cents
  category: ExpenseCategory
  account_id: Id // cash, debit or credit: how you paid
  place: string // "Shell on Wolcott St"
  notes: string
  // Only filled in for gas fill-ups:
  gallons: number | null
  odometer: number | null
}

/**
 * Money moving between your own accounts. It is NOT spending:
 * - credit card payoff: debit -> credit
 * - ATM withdrawal: debit -> cash
 * - depositing cash: cash -> debit
 */
export type Transfer = {
  id: Id
  date: ISODate
  amount: Cents
  from_account_id: Id
  to_account_id: Id
  notes: string
}

export type Bill = {
  id: Id
  name: string
  amount: Cents
  due_date: ISODate
  paid: boolean
}

/**
 * "I checked my bank app and it says X." The app compares that to its own
 * math, so you can spot spending you forgot to log.
 */
export type BalanceCheck = {
  id: Id
  account_id: Id
  date: ISODate
  actual_balance: Cents
}

export type Settings = {
  goal: Cents // 200000 = $2,000
  tax_rate: number // 0.15 = 15%, used to estimate take-home from gross pay
  break_start: ISODate
  break_end: ISODate
}

/** Something to do or check. Overdue = due_date before today and not done. */
export type Reminder = {
  id: Id
  title: string
  due_date: ISODate | null
  done: boolean
  created_at: string
}
