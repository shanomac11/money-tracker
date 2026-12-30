import { useEffect, useState, type FormEvent } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { supabase } from "../lib/supabase"
import { useData, type AppData } from "../lib/useData"
import { formatHours, formatTime, hoursBetween, today } from "../lib/dates"
import { formatCents, gasCostPerMile, parseDollars, payByShift, shortDate, stopsOf } from "../lib/money"
import { Field, Pills, SubmitButton, inputClass } from "../components/ui"
import { RecordPayout } from "../components/RecordPayout"
import { markUnpaid } from "../lib/payouts"
import type { Account, Expense, ExpenseCategory, Payment, Shift, Transfer } from "../types"

type Kind = "shift" | "expense" | "gas" | "transfer" | "payment"

const kinds: { value: Kind; label: string }[] = [
  { value: "shift", label: "Shift" },
  { value: "expense", label: "Spent" },
  { value: "gas", label: "Gas" },
  { value: "transfer", label: "Transfer" },
  { value: "payment", label: "Income" },
]

/** The entry being edited. The form for its kind opens filled in with this row. */
type Editing =
  | { kind: "shift"; row: Shift }
  | { kind: "expense" | "gas"; row: Expense }
  | { kind: "transfer"; row: Transfer }
  | { kind: "payment"; row: Payment }

export default function Log() {
  const { data } = useData()
  // /log?kind=gas opens straight to the gas form (used by buttons on other tabs)
  // /log?edit=<id> opens that entry (shift, spending, gas, transfer or income) in its edit form
  const [params, setParams] = useSearchParams()
  const start = kinds.find((k) => k.value === params.get("kind"))?.value ?? "shift"
  const [kind, setKind] = useState<Kind>(start)
  const [editing, setEditing] = useState<Editing | null>(null)
  const editId = params.get("edit")

  useEffect(() => {
    if (!editId || !data) return
    const shift = data.shifts.find((s) => s.id === editId)
    const expense = data.expenses.find((x) => x.id === editId)
    const transfer = data.transfers.find((x) => x.id === editId)
    const payment = data.payments.find((x) => x.id === editId)
    const found: Editing | null = shift
      ? { kind: "shift", row: shift }
      : expense
        ? { kind: expense.category === "gas" ? "gas" : "expense", row: expense }
        : transfer
          ? { kind: "transfer", row: transfer }
          : payment
            ? { kind: "payment", row: payment }
            : null
    // Opening a linked entry is a one-time sync from the URL into form state.
    // eslint-disable-next-line react/set-state-in-effect
    if (found) setEditing(found)
    window.scrollTo({ top: 0 })
  }, [editId, data])

  if (!data) return null

  function startEdit(e: Editing) {
    setEditing(e)
    window.scrollTo({ top: 0, behavior: "smooth" })
  }
  function done() {
    setEditing(null)
    if (editId) setParams({}, { replace: true }) // so a refresh doesn't reopen it
  }

  return (
    <div className="space-y-8">
      <section className={`space-y-4 rounded-3xl border bg-card p-5 ${editing ? "border-accent" : "border-line"}`}>
        {editing ? (
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Edit {kinds.find((k) => k.value === editing.kind)?.label.toLowerCase()}</h2>
            <button type="button" onClick={done} className="text-sm text-muted">
              Cancel
            </button>
          </div>
        ) : (
          <Pills options={kinds} value={kind} onChange={setKind} />
        )}
        {/* key gives each form fresh state when you switch kinds or start editing another entry */}
        {editing ? (
          <>
            {editing.kind === "shift" && <ShiftForm key={editing.row.id} data={data} edit={editing.row} onDone={done} />}
            {(editing.kind === "expense" || editing.kind === "gas") && (
              <ExpenseForm key={editing.row.id} data={data} gas={editing.kind === "gas"} edit={editing.row} onDone={done} />
            )}
            {editing.kind === "transfer" && <TransferForm key={editing.row.id} data={data} edit={editing.row} onDone={done} />}
            {editing.kind === "payment" && <PaymentForm key={editing.row.id} data={data} edit={editing.row} onDone={done} />}
          </>
        ) : (
          <>
            {kind === "shift" && <ShiftForm key={kind} data={data} />}
            {kind === "expense" && <ExpenseForm key={kind} data={data} gas={false} />}
            {kind === "gas" && <ExpenseForm key={kind} data={data} gas />}
            {kind === "transfer" && <TransferForm key={kind} data={data} />}
            {kind === "payment" && <PaymentForm key={kind} data={data} />}
          </>
        )}
      </section>
      <Recent data={data} onEdit={startEdit} editingId={editing?.row.id ?? null} />
    </div>
  )
}

/** Props every form takes: when `edit` is set, the form updates that row instead of adding one. */
type FormProps<T> = { data: AppData; edit?: T; onDone?: () => void }

/** Cents -> "12.34" for a form field. */
const dollarsField = (c: number | null | undefined) => (c === null || c === undefined ? "" : (c / 100).toFixed(2))

// ---------- shared form plumbing ----------

/** Runs an insert (or an update when given an id), shows errors, and reloads data so every screen updates. */
function useSave() {
  const { reload } = useData()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  async function save(table: string, row: object, id?: string): Promise<boolean> {
    setBusy(true)
    setError(null)
    setSaved(false)
    const { error } = id
      ? await supabase.from(table).update(row).eq("id", id)
      : await supabase.from(table).insert(row)
    setBusy(false)
    if (error) {
      setError(error.message)
      return false
    }
    setSaved(true)
    await reload()
    return true
  }
  return { save, busy, error, setError, saved }
}

function Status({ error, saved }: { error: string | null; saved: boolean }) {
  if (error) return <p className="rounded-lg bg-expense/10 p-3 text-sm text-expense">{error}</p>
  if (saved) return <p className="text-sm text-revenue">Saved.</p>
  return null
}

const shortName = (a: Account) => a.name.replace(/\s*\(.*\)/, "")
const accountOptions = (accounts: Account[]) =>
  accounts.filter((a) => a.kind !== "brokerage").map((a) => ({ value: a.id, label: shortName(a) }))

// ---------- forms ----------

function ShiftForm({ data, edit, onDone }: FormProps<Shift>) {
  const { save, busy, error, setError, saved } = useSave()
  const str = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(Number(v)))
  // Shifts are for hourly and per-job sources. Archived ones are hidden, except the one being edited.
  const shiftSources = data.gigs.filter(
    (g) => (g.pay_type === "hourly" || g.pay_type === "per_job") && (!g.archived || g.id === edit?.gig_id),
  )
  const [gigId, setGigId] = useState(edit?.gig_id ?? shiftSources[0]?.id ?? "")
  const [date, setDate] = useState(edit?.date ?? today())
  const [hours, setHours] = useState(str(edit?.hours))
  const [batches, setBatches] = useState(str(edit?.batches))
  const [stops, setStops] = useState(str(edit?.stops))
  const [startTime, setStartTime] = useState(edit?.start_time?.slice(0, 5) ?? "")
  const [endTime, setEndTime] = useState(edit?.end_time?.slice(0, 5) ?? "")
  const [miles, setMiles] = useState(str(edit?.miles))
  const [pay, setPay] = useState(dollarsField(edit?.manual_pay))
  const [commute, setCommute] = useState<"waterbury" | "hartford" | "none">(edit ? (edit.commute_from ?? "none") : "waterbury")
  const [notes, setNotes] = useState(edit?.notes ?? "")
  // "bonus": a promo payout (e.g. $75 for 8/8 batches) for work already logged on earlier days
  const [entry, setEntry] = useState<"work" | "bonus">(edit?.bonus ? "bonus" : "work")

  const gig = data.gigs.find((g) => g.id === gigId)
  const hourly = gig?.pay_type === "hourly"
  const h = Number(hours)
  const b = Number(batches)
  const st = stops === "" ? b : Number(stops) // blank = one stop per batch
  const timed = startTime !== "" && endTime !== ""
  const out = timed ? hoursBetween(startTime, endTime) : null
  const mi = miles === "" ? null : Number(miles)
  const payCents = parseDollars(pay)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!gig) return setError("Pick a job.")
    if (entry === "bonus") {
      if (!payCents || payCents <= 0) return setError("Enter the bonus amount.")
      const ok = await save("shifts", {
        gig_id: gigId, date, bonus: true, manual_pay: payCents,
        hours: null, batches: null, stops: null, start_time: null, end_time: null, miles: null,
        commute_from: null, notes,
      }, edit?.id)
      if (ok && edit) onDone?.()
      else if (ok) {
        setPay("")
        setNotes("")
      }
      return
    }
    if (hourly) {
      // Per-order fields are cleared too, in case an edit switched the job.
      const ok = await save("shifts", {
        gig_id: gigId, date, hours: h, manual_pay: null, bonus: false,
        batches: null, stops: null, start_time: null, end_time: null, miles: null,
        commute_from: commute === "none" ? null : commute, notes,
      }, edit?.id)
      if (ok && edit) onDone?.()
      else if (ok) {
        setHours("")
        setNotes("")
      }
      return
    }
    if (!payCents) return setError("Enter what this job paid.")
    if (st < b) return setError("Stops can't be fewer than batches (every batch has at least one stop).")
    if ((startTime === "") !== (endTime === "")) return setError("Enter both times, or leave both blank.")
    const ok = await save("shifts", {
      gig_id: gigId,
      date,
      bonus: false,
      batches: b,
      stops: st,
      start_time: timed ? startTime : null,
      end_time: timed ? endTime : null,
      hours: out !== null ? Math.round(out * 100) / 100 : null,
      miles: mi,
      manual_pay: payCents,
      commute_from: null, // per-order gigs stay near home; miles covers driving
      notes,
    }, edit?.id)
    if (ok && edit) onDone?.()
    else if (ok) {
      setBatches("")
      setStops("")
      setStartTime("")
      setEndTime("")
      setMiles("")
      setPay("")
      setNotes("")
    }
  }

  // Live preview of what this outing works out to.
  const { costPerMile } = gasCostPerMile(data.expenses)
  const preview: string[] = []
  if (!hourly && entry === "work" && payCents && payCents > 0) {
    if (b > 0) preview.push(`${formatCents(Math.round(payCents / b))}/batch`)
    if (st > 0) preview.push(`${formatCents(Math.round(payCents / st))}/stop`)
    if (out) {
      preview.push(`${formatHours(out)} out · ${formatCents(Math.round(payCents / out))}/hr`)
      if (mi !== null) preview.push(`${formatCents(Math.round((payCents - mi * costPerMile * 100) / out))}/hr after gas`)
    }
  }

  if (shiftSources.length === 0) {
    return (
      <p className="text-sm text-muted">
        Shifts are for hourly and per-job work. Add one on the <Link to="/income" className="font-semibold text-accent">Income</Link> page,
        or log a paycheck or one-time payment under Income.
      </p>
    )
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Job">
        <Pills options={shiftSources.map((g) => ({ value: g.id, label: g.name }))} value={gigId} onChange={setGigId} />
      </Field>
      <Field label="What is it?">
        <Pills
          options={[
            { value: "work", label: hourly ? "Shift" : "Batches" },
            { value: "bonus", label: "Bonus" },
          ]}
          value={entry}
          onChange={setEntry}
        />
      </Field>
      {entry === "bonus" ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date earned">
              <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Bonus amount">
              <input inputMode="decimal" placeholder="$0.00" value={pay} onChange={(e) => setPay(e.target.value)} className={inputClass} />
            </Field>
          </div>
          <p className="text-sm text-muted">
            For a promo that covers work from earlier days. The batches themselves stay logged on their own days;
            this adds only the extra money, so your per-batch averages aren't skewed.
          </p>
        </>
      ) : hourly ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date">
              <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Hours">
              <input type="number" inputMode="decimal" step="0.25" min="0.25" max="24" required value={hours} onChange={(e) => setHours(e.target.value)} className={inputClass} />
            </Field>
          </div>
          {gig?.hourly_rate && h > 0 && (
            <p className="text-sm text-muted">
              About <span className="font-semibold text-revenue">{formatCents(Math.round(h * gig.hourly_rate))}</span> before tax
              at {formatCents(gig.hourly_rate)}/hr. Overtime past 40 hrs/week is added automatically.
            </p>
          )}
          <Field label="Drove from">
            <Pills
              options={[
                { value: "waterbury", label: "Waterbury" },
                { value: "hartford", label: "Hartford" },
                { value: "none", label: "N/A" },
              ]}
              value={commute}
              onChange={setCommute}
            />
          </Field>
        </>
      ) : (
        <>
          <Field label="Date">
            <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Batches">
              <input type="number" inputMode="numeric" step="1" min="1" required value={batches} onChange={(e) => setBatches(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Stops">
              <input type="number" inputMode="numeric" step="1" min={b || 1} placeholder={b > 0 ? String(b) : "same as batches"} value={stops} onChange={(e) => setStops(e.target.value)} className={inputClass} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Left home">
              <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Got back">
              <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className={inputClass} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Pay (incl. tips)">
              <input inputMode="decimal" placeholder="$0.00" value={pay} onChange={(e) => setPay(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Miles (optional)">
              <input type="number" inputMode="decimal" step="0.1" min="0" placeholder="0" value={miles} onChange={(e) => setMiles(e.target.value)} className={inputClass} />
            </Field>
          </div>
          {preview.length > 0 && (
            <p className="text-sm font-semibold text-revenue">{preview.join(" · ")}</p>
          )}
        </>
      )}
      <Field label="Notes">
        <input
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={entry === "bonus" ? "e.g. 8/8 batches in CT, Dec 20–26" : hourly ? "" : "e.g. Torrington, East Village"}
          className={inputClass}
        />
      </Field>
      <Status error={error} saved={saved} />
      <SubmitButton busy={busy}>{edit ? "Save changes" : entry === "bonus" ? "Log bonus" : "Log shift"}</SubmitButton>
    </form>
  )
}

const categories: { value: ExpenseCategory; label: string }[] = [
  { value: "food", label: "Food" },
  { value: "car", label: "Car" },
  { value: "work_gear", label: "Work gear" },
  { value: "fun", label: "Fun" },
  { value: "bills", label: "Bills" },
  { value: "other", label: "Other" },
]

function ExpenseForm({ data, gas, edit, onDone }: FormProps<Expense> & { gas: boolean }) {
  const { save, busy, error, setError, saved } = useSave()
  const accounts = accountOptions(data.accounts)
  const [amount, setAmount] = useState(dollarsField(edit?.amount))
  const [category, setCategory] = useState<ExpenseCategory>(edit?.category ?? (gas ? "gas" : "food"))
  const [accountId, setAccountId] = useState(edit?.account_id ?? accounts[0]?.value ?? "")
  const [date, setDate] = useState(edit?.date ?? today())
  const [place, setPlace] = useState(edit?.place ?? "")
  const [gallons, setGallons] = useState(edit?.gallons != null ? String(Number(edit.gallons)) : "")
  const [odometer, setOdometer] = useState(edit?.odometer != null ? String(edit.odometer) : "")
  const [notes, setNotes] = useState(edit?.notes ?? "")

  async function submit(e: FormEvent) {
    e.preventDefault()
    const cents = parseDollars(amount)
    if (!cents || cents <= 0) return setError("Enter an amount.")
    const ok = await save("expenses", {
      date,
      amount: cents,
      category,
      account_id: accountId,
      place,
      notes,
      gallons: gas && gallons ? Number(gallons) : null,
      odometer: gas && odometer ? Number(odometer) : null,
    }, edit?.id)
    if (ok && edit) onDone?.()
    else if (ok) {
      setAmount("")
      setPlace("")
      setGallons("")
      setOdometer("")
      setNotes("")
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Amount">
        <input inputMode="decimal" placeholder="$0.00" required value={amount} onChange={(e) => setAmount(e.target.value)} className={`${inputClass} text-2xl font-semibold text-expense`} />
      </Field>
      {!gas && (
        <Field label="Category">
          <Pills options={categories} value={category} onChange={setCategory} />
        </Field>
      )}
      <Field label="Paid with">
        <Pills options={accounts} value={accountId} onChange={setAccountId} />
      </Field>
      {gas && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Gallons">
            <input type="number" inputMode="decimal" step="0.001" min="0" value={gallons} onChange={(e) => setGallons(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Odometer">
            <input type="number" inputMode="numeric" min="0" value={odometer} onChange={(e) => setOdometer(e.target.value)} className={inputClass} />
          </Field>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Date">
          <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Where">
          <input value={place} onChange={(e) => setPlace(e.target.value)} placeholder={gas ? "Shell, Costco..." : ""} className={inputClass} />
        </Field>
      </div>
      {!gas && (
        <Field label="Notes">
          <input value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClass} />
        </Field>
      )}
      <Status error={error} saved={saved} />
      <SubmitButton busy={busy}>{edit ? "Save changes" : gas ? "Log fill-up" : "Log spending"}</SubmitButton>
    </form>
  )
}

function TransferForm({ data, edit, onDone }: FormProps<Transfer>) {
  const { save, busy, error, setError, saved } = useSave()
  const accounts = accountOptions(data.accounts)
  const debit = data.accounts.find((a) => a.kind === "debit")?.id ?? ""
  const credit = data.accounts.find((a) => a.kind === "credit")?.id ?? ""
  const [from, setFrom] = useState(edit?.from_account_id ?? debit)
  const [to, setTo] = useState(edit?.to_account_id ?? credit)
  const [amount, setAmount] = useState(dollarsField(edit?.amount))
  const [date, setDate] = useState(edit?.date ?? today())
  const [notes, setNotes] = useState(edit?.notes ?? "")

  async function submit(e: FormEvent) {
    e.preventDefault()
    const cents = parseDollars(amount)
    if (!cents || cents <= 0) return setError("Enter an amount.")
    if (from === to) return setError("From and To must be different.")
    const ok = await save("transfers", { date, amount: cents, from_account_id: from, to_account_id: to, notes }, edit?.id)
    if (ok && edit) onDone?.()
    else if (ok) {
      setAmount("")
      setNotes("")
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-sm text-muted">
        Moving your own money: paying the card, ATM withdrawals, depositing cash. Not counted as spending.
      </p>
      <Field label="From">
        <Pills options={accounts} value={from} onChange={setFrom} />
      </Field>
      <Field label="To">
        <Pills options={accounts} value={to} onChange={setTo} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Amount">
          <input inputMode="decimal" placeholder="$0.00" required value={amount} onChange={(e) => setAmount(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Date">
          <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
        </Field>
      </div>
      <Field label="Notes">
        <input value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClass} />
      </Field>
      <Status error={error} saved={saved} />
      <SubmitButton busy={busy}>{edit ? "Save changes" : "Log transfer"}</SubmitButton>
    </form>
  )
}

function PaymentForm({ data, edit, onDone }: FormProps<Payment>) {
  const { save, busy, error, setError, saved } = useSave()
  const accounts = accountOptions(data.accounts)
  const [label, setLabel] = useState(edit?.label ?? "")
  const [gigId, setGigId] = useState(edit?.gig_id ?? "none")
  const [amount, setAmount] = useState(dollarsField(edit?.amount))
  const [status, setStatus] = useState<"received" | "expected">(edit?.status ?? "received")
  const [date, setDate] = useState(edit ? (edit.received_date ?? edit.expected_date) : today())
  const [accountId, setAccountId] = useState(edit?.account_id ?? data.accounts.find((a) => a.kind === "debit")?.id ?? "")

  async function submit(e: FormEvent) {
    e.preventDefault()
    const cents = parseDollars(amount)
    if (!cents || cents <= 0) return setError("Enter an amount.")
    const gig = data.gigs.find((g) => g.id === gigId)
    const ok = await save("payments", {
      gig_id: gig?.id ?? null,
      label: label || (gig ? `${gig.name} pay` : "Payment"),
      amount: cents,
      status,
      // When editing a received payment, keep the date it was originally expected.
      expected_date: edit && status === "received" ? edit.expected_date : date,
      received_date: status === "received" ? date : null,
      account_id: accountId,
    }, edit?.id)
    if (ok && edit) onDone?.()
    else if (ok) {
      setLabel("")
      setAmount("")
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Status">
        <Pills
          options={[
            { value: "received", label: "Received" },
            { value: "expected", label: "Pending" },
          ]}
          value={status}
          onChange={setStatus}
        />
      </Field>
      <Field label="From">
        <Pills
          options={[
            ...data.gigs.filter((g) => !g.archived || g.id === edit?.gig_id).map((g) => ({ value: g.id, label: g.name })),
            { value: "none", label: "Other" },
          ]}
          value={gigId}
          onChange={setGigId}
        />
      </Field>
      <Field label="Amount received (after taxes)">
        <input inputMode="decimal" placeholder="$0.00" required value={amount} onChange={(e) => setAmount(e.target.value)} className={`${inputClass} text-2xl font-semibold text-revenue`} />
      </Field>
      <Field label="Into">
        <Pills options={accounts} value={accountId} onChange={setAccountId} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={status === "received" ? "Date received" : "Due date"}>
          <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Label">
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Paycheck, refund" className={inputClass} />
        </Field>
      </div>
      <Status error={error} saved={saved} />
      <SubmitButton busy={busy}>{edit ? "Save changes" : status === "received" ? "Log income" : "Add pending income"}</SubmitButton>
    </form>
  )
}

// ---------- recent entries ----------

type Entry = {
  table: "shifts" | "expenses" | "transfers" | "payments"
  id: string
  date: string
  title: string
  detail: string
  amount: string
  color: string
  expected?: boolean
  unpaidShift?: boolean
  edit: Editing
}

function Recent({ data, onEdit, editingId }: { data: AppData; onEdit: (e: Editing) => void; editingId: string | null }) {
  const { reload } = useData()
  const [payingId, setPayingId] = useState<string | null>(null)
  const accountName = (id: string) => {
    const a = data.accounts.find((x) => x.id === id)
    return a ? shortName(a) : "?"
  }
  const gigName = (id: string | null) => data.gigs.find((g) => g.id === id)?.name ?? ""
  const shiftPay = payByShift(data.shifts, data.gigs)

  const entries: Entry[] = [
    ...data.shifts.map((s): Entry => ({
      table: "shifts", id: s.id, date: s.date,
      title: `${gigName(s.gig_id)} ${s.bonus ? "bonus" : "shift"}`,
      detail: s.bonus
        ? s.notes || "Promo bonus"
        : s.batches
        ? [
            `${s.batches} ${s.batches === 1 ? "batch" : "batches"} · ${stopsOf(s)} ${stopsOf(s) === 1 ? "stop" : "stops"}`,
            s.start_time && s.end_time && `${formatTime(s.start_time)}–${formatTime(s.end_time)}`,
            s.miles !== null && `${Number(s.miles)} mi`,
          ].filter(Boolean).join(" · ")
        : `${s.hours} hrs, earned before tax`,
      amount: formatCents(shiftPay.get(s.id) ?? 0), color: s.paid ? "text-revenue" : "text-faint",
      unpaidShift: !s.paid,
      edit: { kind: "shift", row: s },
    })),
    ...data.expenses.map((e): Entry => ({
      table: "expenses", id: e.id, date: e.date,
      title: e.place || e.category.replace("_", " "),
      detail: `${e.category === "gas" ? "Gas" : e.category.replace("_", " ")} · ${accountName(e.account_id)}`,
      amount: `-${formatCents(e.amount)}`, color: "text-expense",
      edit: { kind: e.category === "gas" ? "gas" : "expense", row: e },
    })),
    ...data.transfers.map((t): Entry => ({
      table: "transfers", id: t.id, date: t.date,
      title: t.notes || "Transfer",
      detail: `${accountName(t.from_account_id)} → ${accountName(t.to_account_id)}`,
      amount: formatCents(t.amount), color: "text-muted",
      edit: { kind: "transfer", row: t },
    })),
    ...data.payments.map((p): Entry => ({
      table: "payments", id: p.id, date: p.received_date ?? p.expected_date,
      title: p.label,
      detail: p.status === "expected" ? `Pending · into ${accountName(p.account_id)}` : `Into ${accountName(p.account_id)}`,
      amount: `+${formatCents(p.amount)}`, color: p.status === "expected" ? "text-faint" : "text-revenue",
      expected: p.status === "expected",
      edit: { kind: "payment", row: p },
    })),
  ].sort((a, b) => b.date.localeCompare(a.date))

  async function remove(e: Entry) {
    const covers = e.table === "payments" ? data.shifts.filter((x) => x.payment_id === e.id).length : 0
    const extra = covers ? ` The ${covers === 1 ? "shift" : `${covers} shifts`} it paid will show as not paid.` : ""
    if (!confirm(`Delete "${e.title}" (${e.amount})?${extra}`)) return
    const { error } = await supabase.from(e.table).delete().eq("id", e.id)
    if (error) alert(error.message)
    await reload()
  }

  async function unpay(e: Entry) {
    const shift = data.shifts.find((x) => x.id === e.id)
    if (!shift) return
    const error = await markUnpaid(data, shift)
    if (error) alert(error)
    await reload()
  }

  async function markReceived(e: Entry) {
    const { error } = await supabase
      .from("payments")
      .update({ status: "received", received_date: today() })
      .eq("id", e.id)
    if (error) alert(error.message)
    await reload()
  }

  return (
    <section>
      <h2 className="mb-3 text-lg font-semibold">Recent</h2>
      {entries.length === 0 && <p className="text-muted">Nothing logged yet.</p>}
      <ul className="divide-y divide-line rounded-3xl border border-line bg-card">
        {entries.slice(0, 30).map((e) => (
          <li key={e.table + e.id} className={`p-4 ${e.id === editingId ? "bg-accent/10" : ""}`}>
            <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium first-letter:uppercase">
                {e.title}
                {e.unpaidShift && <span className="ml-2 rounded-full bg-goal-soft px-2 py-0.5 text-[10px] font-semibold text-goal">Not paid yet</span>}
              </p>
              <p className="text-sm text-muted">
                {shortDate(e.date)} · {e.detail}
              </p>
            </div>
            <div className="text-right">
              <p className={`font-semibold ${e.color}`}>{e.amount}</p>
              <div className="flex justify-end gap-3 text-xs">
                {e.table === "shifts" && (
                  <button onClick={() => (e.unpaidShift ? setPayingId(e.id) : unpay(e))} className={e.unpaidShift ? "text-revenue" : "text-faint"}>
                    {e.unpaidShift ? "Mark paid" : "Unpaid"}
                  </button>
                )}
                {e.expected && (
                  <button onClick={() => markReceived(e)} className="text-revenue">
                    Mark received
                  </button>
                )}
                <button onClick={() => onEdit(e.edit)} className="text-accent">
                  Edit
                </button>
                <button onClick={() => remove(e)} className="text-faint hover:text-expense">
                  Delete
                </button>
              </div>
            </div>
            </div>
            {payingId === e.id && (
              <div className="mt-3">
                <RecordPayout data={data} shifts={data.shifts.filter((x) => x.id === e.id)} onDone={() => setPayingId(null)} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
