import { useState, type FormEvent } from "react"
import { Link } from "react-router-dom"
import { supabase } from "../lib/supabase"
import { useData, type AppData } from "../lib/useData"
import { today } from "../lib/dates"
import {
  accountValue, daysBetween, displayBalance, formatCents, parseDollars, shortDate, signed, totalCapital,
} from "../lib/money"
import { Card, Field, SubmitButton, inputClass } from "../components/ui"
import type { Account, Bill } from "../types"

const GAS_PER_DAY = 1000 // $10/day commute estimate from the chatlog ($8-12 from Waterbury)

export default function Money() {
  const { data } = useData()
  if (!data) return <p className="text-faint">Loading...</p>

  return (
    <div className="space-y-5">
      <Accounts data={data} />
      <GasUntilPayday data={data} />
      <Bills data={data} />
      <Coming data={data} />
      <BankCheck data={data} />
      <Export data={data} />
    </div>
  )
}

// ---------- accounts ----------

function Accounts({ data }: { data: AppData }) {
  const yours = totalCapital(data.accounts, data)
  const withBrokerage = totalCapital(data.accounts, data, { includeBrokerage: true })
  const everyday = data.accounts.filter((a) => a.kind !== "brokerage")
  const brokerage = data.accounts.filter((a) => a.kind === "brokerage")

  const row = (a: Account) => {
    const bal = displayBalance(a, accountValue(a, data))
    const label = { cash: "Cash", debit: "Debit", credit: "Credit card", brokerage: "Emergency fund" }[a.kind]
    return (
      <li key={a.id} className="flex items-center justify-between py-3">
        <div>
          <p className="font-medium">{a.name.replace(/\s*\(.*\)/, "")}</p>
          <p className="text-xs text-muted">{label}</p>
        </div>
        <p className={`font-semibold tabular-nums ${a.kind === "credit" ? "text-expense" : "text-ink"}`}>
          {a.kind === "credit" ? `-${formatCents(bal)} owed` : signed(bal)}
        </p>
      </li>
    )
  }

  return (
    <Card title="Total capital">
      <ul className="divide-y divide-line">{everyday.map(row)}</ul>
      <div className="flex justify-between border-t-2 border-line pt-3 font-semibold">
        <span>Actually yours</span>
        <span className="text-revenue tabular-nums">{signed(yours)}</span>
      </div>
      {brokerage.length > 0 && (
        <>
          <ul className="mt-3 divide-y divide-line border-t border-line">{brokerage.map(row)}</ul>
          <div className="flex justify-between pt-1 text-sm text-ink-soft">
            <span>Including emergency fund</span>
            <span className="tabular-nums">{signed(withBrokerage)}</span>
          </div>
        </>
      )}
    </Card>
  )
}

// ---------- can I afford gas until payday? ----------

function GasUntilPayday({ data }: { data: AppData }) {
  const t = today()
  // Money you can spend without adding to the card: cash + debit.
  const spendable = data.accounts
    .filter((a) => a.kind === "cash" || a.kind === "debit")
    .reduce((s, a) => s + accountValue(a, data), 0)

  const nextPay = data.payments
    .filter((p) => p.status === "expected" && p.expected_date >= t)
    .sort((a, b) => a.expected_date.localeCompare(b.expected_date))[0]

  const billsBefore = data.bills
    .filter((b) => !b.paid && (!nextPay || b.due_date <= nextPay.expected_date))
    .reduce((s, b) => s + b.amount, 0)

  const afterBills = spendable - billsBefore
  const daysCovered = Math.max(0, Math.floor(afterBills / GAS_PER_DAY))
  const daysToPay = nextPay ? Math.max(0, daysBetween(t, nextPay.expected_date)) : null
  const ok = daysToPay !== null && daysCovered >= daysToPay

  return (
    <Card title="Can I afford gas until payday?">
      <p className={`text-xl font-bold ${daysToPay === null ? "text-ink" : ok ? "text-profit-text" : "text-expense"}`}>
        {daysToPay === null ? `Enough for about ${daysCovered} days of gas` : ok ? "Yes, you're covered" : "Tight. Watch spending"}
      </p>
      <dl className="mt-3 space-y-1 text-sm tabular-nums">
        <div className="flex justify-between"><dt className="text-ink-soft">Cash + checking</dt><dd>{signed(spendable)}</dd></div>
        <div className="flex justify-between"><dt className="text-ink-soft">Bills due before payday</dt><dd className="text-expense">-{formatCents(billsBefore)}</dd></div>
        <div className="flex justify-between font-semibold"><dt>Left for gas and life</dt><dd>{signed(afterBills)}</dd></div>
      </dl>
      <p className="mt-3 text-sm text-ink-soft">
        {nextPay ? (
          <>
            Next pay: <span className="font-medium">{nextPay.label}</span>, {formatCents(nextPay.amount)} on {shortDate(nextPay.expected_date)} ({daysToPay} days).
            At ~{formatCents(GAS_PER_DAY)}/day of gas that money lasts {daysCovered} days.
          </>
        ) : (
          <>
            No expected pay logged yet. Add your first Amazon paycheck as <Link to="/log?kind=payment" className="font-medium text-revenue">Coming</Link> to get a real answer.
          </>
        )}
      </p>
    </Card>
  )
}

// ---------- bills ----------

function Bills({ data }: { data: AppData }) {
  const { reload } = useData()
  const [name, setName] = useState("")
  const [amount, setAmount] = useState("")
  const [due, setDue] = useState("")
  const [busy, setBusy] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const t = today()
  const unpaid = data.bills.filter((b) => !b.paid)
  const paid = data.bills.filter((b) => b.paid)
  // Card payments are transfers INTO a credit account. Show them here too,
  // since paying the card is paying a bill.
  const creditIds = new Set(data.accounts.filter((a) => a.kind === "credit").map((a) => a.id))
  const cardPayments = data.transfers
    .filter((t) => creditIds.has(t.to_account_id))
    .sort((a, b) => b.date.localeCompare(a.date))
  const nameOf = (id: string) => data.accounts.find((a) => a.id === id)?.name.replace(/\s*\(.*\)/, "") ?? ""

  async function add(e: FormEvent) {
    e.preventDefault()
    const cents = parseDollars(amount)
    if (!cents || cents <= 0 || !name || !due) return
    setBusy(true)
    const { error } = await supabase.from("bills").insert({ name, amount: cents, due_date: due })
    setBusy(false)
    if (error) return alert(error.message)
    setName("")
    setAmount("")
    setDue("")
    await reload()
  }

  async function setPaid(id: string, value: boolean) {
    const { error } = await supabase.from("bills").update({ paid: value }).eq("id", id)
    if (error) alert(error.message)
    await reload()
  }

  return (
    <Card title="Bills">
      {unpaid.length === 0 && <p className="text-sm text-muted">Nothing due. Add your Jan 26 card bill once the statement posts.</p>}
      <ul className="divide-y divide-line">
        {unpaid.map((b) => {
          if (b.id === editingId) return <BillEdit key={b.id} bill={b} onDone={() => setEditingId(null)} />
          const days = daysBetween(t, b.due_date)
          return (
            <li key={b.id} className="flex items-center justify-between gap-3 py-3">
              <div>
                <p className="font-medium">{b.name}</p>
                <p className={`text-xs ${days < 0 ? "font-semibold text-expense" : days <= 5 ? "text-expense" : "text-muted"}`}>
                  {days < 0 ? `${-days} days overdue` : days === 0 ? "Due today" : `Due ${shortDate(b.due_date)}, in ${days} days`}
                </p>
              </div>
              <div className="text-right">
                <p className="font-semibold text-expense tabular-nums">{formatCents(b.amount)}</p>
                <div className="flex justify-end gap-3 text-xs">
                  <button onClick={() => setEditingId(b.id)} className="py-1 font-medium text-accent">
                    Edit
                  </button>
                  <button onClick={() => setPaid(b.id, true)} className="py-1 font-medium text-revenue">
                    Mark paid
                  </button>
                </div>
              </div>
            </li>
          )
        })}
      </ul>
      {unpaid.length > 0 && (
        <p className="mt-2 text-xs text-muted">
          Paying the card? Also log it as a Transfer (Checking → Credit card) so your balances move.
        </p>
      )}

      <form onSubmit={add} className="mt-4 grid grid-cols-[1fr_6rem] gap-3 border-t border-line pt-4 sm:grid-cols-[1fr_6rem_10rem_auto]">
        <Field label="Bill">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Credit card" className={inputClass} />
        </Field>
        <Field label="Amount">
          <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="$0.00" className={inputClass} />
        </Field>
        <Field label="Due">
          <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className={inputClass} />
        </Field>
        <div className="flex items-end">
          <SubmitButton busy={busy}>Add</SubmitButton>
        </div>
      </form>

      {cardPayments.length > 0 && (
        <div className="mt-4 border-t border-line pt-4">
          <p className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">Card payments</p>
          <ul className="space-y-2">
            {cardPayments.slice(0, 5).map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    <span className="mr-1.5 rounded-full bg-profit/15 px-2 py-0.5 text-[11px] font-semibold text-profit">Paid</span>
                    {t.notes || `Paid ${nameOf(t.to_account_id)}`}
                  </p>
                  <p className="text-xs text-muted">
                    {shortDate(t.date)} · {nameOf(t.from_account_id)} → {nameOf(t.to_account_id)}
                  </p>
                </div>
                <p className="text-sm font-semibold tabular-nums">{formatCents(t.amount)}</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {paid.length > 0 && (
        <details className="mt-3 text-sm text-muted">
          <summary className="cursor-pointer">{paid.length} paid</summary>
          <ul className="mt-2 space-y-1">
            {paid.map((b) => (
              <li key={b.id} className="flex justify-between">
                <span>{b.name} · {shortDate(b.due_date)}</span>
                <button onClick={() => setPaid(b.id, false)} className="text-xs">Undo</button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </Card>
  )
}

/** A bill row turned into a small form: change name, amount or due date, or delete it. */
function BillEdit({ bill, onDone }: { bill: Bill; onDone: () => void }) {
  const { reload } = useData()
  const [name, setName] = useState(bill.name)
  const [amount, setAmount] = useState((bill.amount / 100).toFixed(2))
  const [due, setDue] = useState(bill.due_date)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save(e: FormEvent) {
    e.preventDefault()
    const cents = parseDollars(amount)
    if (!name.trim()) return setError("Enter a name.")
    if (!cents || cents <= 0) return setError("Enter an amount.")
    if (!due) return setError("Pick a due date.")
    setBusy(true)
    const { error } = await supabase.from("bills").update({ name: name.trim(), amount: cents, due_date: due }).eq("id", bill.id)
    setBusy(false)
    if (error) return setError(error.message)
    await reload()
    onDone()
  }

  async function remove() {
    if (!confirm(`Delete "${bill.name}"?`)) return
    const { error } = await supabase.from("bills").delete().eq("id", bill.id)
    if (error) return setError(error.message)
    await reload()
    onDone()
  }

  return (
    <li className="py-3">
      <form onSubmit={save} className="space-y-3 rounded-2xl border border-accent bg-field/50 p-3">
        <Field label="Bill">
          <input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Amount">
            <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Due">
            <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className={inputClass} />
          </Field>
        </div>
        {error && <p className="rounded-lg bg-expense/10 p-2 text-sm text-expense">{error}</p>}
        <div className="flex items-center gap-3">
          <button disabled={busy} className="flex-1 rounded-xl bg-accent py-2.5 font-semibold text-surface disabled:opacity-60">
            {busy ? "Saving..." : "Save"}
          </button>
          <button type="button" onClick={onDone} className="px-2 text-sm text-muted">Cancel</button>
          <button type="button" onClick={remove} className="px-2 text-sm text-expense">Delete</button>
        </div>
      </form>
    </li>
  )
}

// ---------- expected pay ----------

function Coming({ data }: { data: AppData }) {
  const { reload } = useData()
  const expected = data.payments
    .filter((p) => p.status === "expected")
    .sort((a, b) => a.expected_date.localeCompare(b.expected_date))
  const total = expected.reduce((s, p) => s + p.amount, 0)

  async function received(id: string) {
    const { error } = await supabase.from("payments").update({ status: "received", received_date: today() }).eq("id", id)
    if (error) alert(error.message)
    await reload()
  }

  return (
    <Card
      title="Money coming"
      right={<Link to="/log?kind=payment" className="text-sm font-medium text-revenue">+ Add</Link>}
    >
      {expected.length === 0 && <p className="text-sm text-muted">Nothing expected yet. Birthday cash, Amazon paychecks and the school refund go here.</p>}
      <ul className="divide-y divide-line">
        {expected.map((p) => (
          <li key={p.id} className="flex items-center justify-between py-3">
            <div>
              <p className="font-medium">{p.label}</p>
              <p className="text-xs text-muted">Expected {shortDate(p.expected_date)}</p>
            </div>
            <div className="text-right">
              <p className="font-semibold text-muted tabular-nums">+{formatCents(p.amount)}</p>
              <button onClick={() => received(p.id)} className="text-xs font-medium text-revenue">
                It landed
              </button>
            </div>
          </li>
        ))}
      </ul>
      {expected.length > 0 && (
        <p className="mt-2 text-sm text-ink-soft">
          Total coming: <span className="font-semibold">{formatCents(total)}</span>. Not counted in your balance until it lands.
        </p>
      )}
    </Card>
  )
}

// ---------- does the app match the bank? ----------

function BankCheck({ data }: { data: AppData }) {
  const accounts = data.accounts.filter((a) => a.kind !== "brokerage")
  const [accountId, setAccountId] = useState(accounts.find((a) => a.kind === "debit")?.id ?? accounts[0]?.id ?? "")
  const [actual, setActual] = useState("")
  const account = accounts.find((a) => a.id === accountId)
  const appSays = account ? displayBalance(account, accountValue(account, data)) : 0
  const actualCents = actual ? parseDollars(actual) : null
  const diff = actualCents !== null ? actualCents - appSays : null

  let verdict = ""
  if (diff !== null && account) {
    if (diff === 0) verdict = "Matches. Every dollar is accounted for."
    else if (account.kind === "credit")
      verdict = diff > 0 ? `You owe ${formatCents(diff)} more than logged. Some card spending is missing.` : `You owe ${formatCents(-diff)} less than logged. A payment or refund is missing.`
    else
      verdict = diff < 0 ? `${formatCents(-diff)} is unaccounted for. Some spending wasn't logged.` : `${formatCents(diff)} more than logged. Some income wasn't logged.`
  }

  return (
    <Card title="Check against your bank">
      <p className="mb-3 text-sm text-ink-soft">Type what your bank app shows. If it doesn't match, something didn't get logged.</p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Account">
          <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className={inputClass}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>{a.name.replace(/\s*\(.*\)/, "")}</option>
            ))}
          </select>
        </Field>
        <Field label={account?.kind === "credit" ? "Bank says you owe" : "Bank says"}>
          <input inputMode="decimal" value={actual} onChange={(e) => setActual(e.target.value)} placeholder="$0.00" className={inputClass} />
        </Field>
      </div>
      <p className="mt-3 text-sm">
        App says: <span className="font-semibold tabular-nums">{formatCents(appSays)}</span>
      </p>
      {verdict && <p className={`mt-1 text-sm font-medium ${diff === 0 ? "text-profit-text" : "text-expense"}`}>{verdict}</p>}
      <p className="mt-2 text-xs text-muted">Pending charges can cause a temporary mismatch.</p>
    </Card>
  )
}

// ---------- CSV backup ----------

function Export({ data }: { data: AppData }) {
  function download() {
    const acct = (id: string | null) => data.accounts.find((a) => a.id === id)?.name ?? ""
    const gig = (id: string | null) => data.gigs.find((g) => g.id === id)?.name ?? ""
    const rows: (string | number)[][] = [["type", "date", "amount", "category_or_job", "account", "details", "notes"]]
    for (const s of data.shifts) rows.push([s.bonus ? "bonus" : "shift", s.date, s.manual_pay !== null ? s.manual_pay / 100 : "", gig(s.gig_id), "", (s.bonus
      ? "promo bonus"
      : s.batches
      ? [`${s.batches} batches`, `${s.stops ?? s.batches} stops`, s.start_time && `${s.start_time.slice(0, 5)}-${s.end_time?.slice(0, 5)}`, s.hours && `${s.hours} hrs`, s.miles !== null && `${s.miles} mi`].filter(Boolean).join(" | ")
      : `${s.hours} hrs from ${s.commute_from ?? "n/a"}`) + (s.paid ? " | paid" : " | not paid yet"), s.notes])
    for (const e of data.expenses) rows.push(["expense", e.date, -e.amount / 100, e.category, acct(e.account_id), [e.place, e.gallons && `${e.gallons} gal`, e.odometer && `${e.odometer} mi`].filter(Boolean).join(" | "), e.notes])
    for (const p of data.payments) rows.push([`payment_${p.status}`, p.received_date ?? p.expected_date, p.amount / 100, gig(p.gig_id), acct(p.account_id), p.label, ""])
    for (const t of data.transfers) rows.push(["transfer", t.date, t.amount / 100, "", `${acct(t.from_account_id)} -> ${acct(t.to_account_id)}`, "", t.notes])
    for (const b of data.bills) rows.push(["bill", b.due_date, -b.amount / 100, "", "", b.paid ? "paid" : "unpaid", b.name])

    // Quote every cell and double any quotes inside, so commas in notes don't break columns.
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n")
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }))
    const a = document.createElement("a")
    a.href = url
    a.download = `money-tracker-${today()}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <button onClick={download} className="w-full rounded-lg border border-line py-3 text-sm font-medium text-ink-soft">
      Download everything as CSV (backup)
    </button>
  )
}
