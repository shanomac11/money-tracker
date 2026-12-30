import { useState, type FormEvent } from "react"
import { Link } from "react-router-dom"
import { supabase } from "../lib/supabase"
import { useData, type AppData } from "../lib/useData"
import { today } from "../lib/dates"
import {
  accountValue, daysBetween, displayBalance, formatCents, parseDollars, shortDate, signed, totalCapital,
} from "../lib/money"
import { Card, Field, Pills, SubmitButton, inputClass } from "../components/ui"
import type { Account, Bill } from "../types"

export default function Money() {
  const { data } = useData()
  if (!data) return <p className="text-faint">Loading...</p>

  return (
    <div className="space-y-5">
      <Accounts data={data} />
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
        <span>Available balance</span>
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

// ---------- upcoming income ----------

function Coming({ data }: { data: AppData }) {
  const { reload } = useData()
  const accountName = (id: string | null) => data.accounts.find((a) => a.id === id)?.name.replace(/\s*\(.*\)/, "") ?? ""
  // Salary paychecks: the next payday of each active source. They record themselves on the day.
  const paychecks = data.gigs
    .filter((g) => g.pay_type === "salary" && !g.archived && g.next_payday && g.paycheck_amount)
    .map((g) => ({ id: g.id, label: g.name, amount: g.paycheck_amount!, date: g.next_payday!, account: g.deposit_account_id, auto: true }))
  // Anything logged by hand as pending.
  const pending = data.payments
    .filter((p) => p.status === "expected")
    .map((p) => ({ id: p.id, label: p.label, amount: p.amount, date: p.expected_date, account: p.account_id, auto: false }))
  const rows = [...paychecks, ...pending].sort((a, b) => a.date.localeCompare(b.date))
  const total = rows.reduce((s, r) => s + r.amount, 0)

  async function received(id: string) {
    const { error } = await supabase.from("payments").update({ status: "received", received_date: today() }).eq("id", id)
    if (error) alert(error.message)
    await reload()
  }

  return (
    <Card
      title="Upcoming income"
      right={<Link to="/log?kind=payment" className="text-sm font-medium text-revenue">+ Add</Link>}
    >
      {rows.length === 0 && (
        <p className="text-sm text-muted">
          Nothing upcoming. Salary paychecks appear here once you add them on the <Link to="/income" className="font-medium text-accent">Income</Link> page.
        </p>
      )}
      <ul className="divide-y divide-line">
        {rows.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="truncate font-medium">{r.label}</p>
              <p className="text-xs text-muted">
                {new Date(r.date + "T00:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}
                {r.account && ` → ${accountName(r.account)}`}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="font-semibold text-revenue tabular-nums">+{formatCents(r.amount)}</p>
              {r.auto ? (
                <p className="text-xs text-muted">Recorded on payday</p>
              ) : (
                <button onClick={() => received(r.id)} className="py-1 text-xs font-medium text-accent">
                  Mark received
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {rows.length > 0 && (
        <p className="mt-2 text-sm text-ink-soft">
          Total upcoming: <span className="font-semibold">{formatCents(total)}</span>. Counted in your balance once received.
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
  const cash = account?.kind === "cash"

  let verdict = ""
  if (diff !== null && account) {
    if (diff === 0) verdict = "Matches. Every dollar is accounted for."
    else if (account.kind === "credit")
      verdict = diff > 0 ? `You owe ${formatCents(diff)} more than logged. Some card spending is missing.` : `You owe ${formatCents(-diff)} less than logged. A payment or refund is missing.`
    else if (cash)
      verdict = diff < 0 ? `${formatCents(-diff)} less than the app expects. Some cash spending wasn't logged.` : `${formatCents(diff)} more than the app expects. Some cash you received or withdrew wasn't logged.`
    else
      verdict = diff < 0 ? `${formatCents(-diff)} is unaccounted for. Some spending wasn't logged.` : `${formatCents(diff)} more than logged. Some income wasn't logged.`
  }

  return (
    <Card title="Check your balances">
      <p className="mb-3 text-sm text-ink-soft">
        Count your cash or type what your bank app shows. If it doesn't match, something didn't get logged.
      </p>
      <Field label="Account">
        <Pills
          options={accounts.map((a) => ({ value: a.id, label: a.name.replace(/\s*\(.*\)/, "") }))}
          value={accountId}
          onChange={(id) => {
            setAccountId(id)
            setActual("")
          }}
        />
      </Field>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Field label={cash ? "Cash you counted" : account?.kind === "credit" ? "Bank says you owe" : "Bank says"}>
          <input inputMode="decimal" value={actual} onChange={(e) => setActual(e.target.value)} placeholder="$0.00" className={inputClass} />
        </Field>
        <div>
          <p className="text-sm font-medium text-ink-soft">App says</p>
          <p className="mt-1 py-2.5 text-lg font-semibold tabular-nums">{formatCents(appSays)}</p>
        </div>
      </div>
      {verdict && <p className={`mt-2 text-sm font-medium ${diff === 0 ? "text-profit-text" : "text-expense"}`}>{verdict}</p>}
      <p className="mt-2 text-xs text-muted">
        {cash ? "Include cash in every wallet, purse or jar you track here." : "Pending charges can cause a temporary mismatch."}
      </p>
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
