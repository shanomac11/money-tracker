import { useState, type FormEvent } from "react"
import { supabase } from "../lib/supabase"
import { useData, type AppData } from "../lib/useData"
import { today } from "../lib/dates"
import { formatCents, parseDollars } from "../lib/money"
import { SCHEDULE_LABEL } from "../lib/paychecks"
import { Card, Field, Pills, SubmitButton, inputClass } from "../components/ui"
import type { Gig, PaySchedule, PayType } from "../types"

// Income sources: each person sets up their own jobs and how each one pays.

const PAY_TYPES: { value: PayType; label: string; hint: string }[] = [
  { value: "salary", label: "Salary", hint: "Same take-home paycheck on a schedule. Recorded automatically on each payday." },
  { value: "hourly", label: "Hourly", hint: "Log shifts with hours; pay is rate × hours (optional overtime past 40 hrs/week)." },
  { value: "per_job", label: "Per job", hint: "Log what each outing paid, with optional batches, stops, times and miles." },
  { value: "one_time", label: "One-time", hint: "Irregular amounts. Log each one under Log › Income when it comes in." },
]
const typeLabel = (t: PayType) => PAY_TYPES.find((p) => p.value === t)?.label ?? t
const weekday = (d: string) => new Date(d + "T00:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })

export default function Income() {
  const { data } = useData()
  const [adding, setAdding] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  if (!data) return <p className="text-faint">Loading...</p>

  const active = data.gigs.filter((g) => !g.archived)
  const archived = data.gigs.filter((g) => g.archived)

  return (
    <div className="space-y-5">
      <Card title="Income sources">
        {active.length === 0 && !adding && <p className="mb-3 text-sm text-muted">No income sources yet. Add your jobs below.</p>}
        <ul className="divide-y divide-line">
          {active.map((g) =>
            g.id === editingId ? (
              <li key={g.id} className="py-3">
                <SourceForm data={data} edit={g} onDone={() => setEditingId(null)} />
              </li>
            ) : (
              <SourceRow key={g.id} data={data} g={g} onEdit={() => setEditingId(g.id)} />
            ),
          )}
        </ul>
        {adding ? (
          <div className="mt-3 border-t border-line pt-4">
            <SourceForm data={data} onDone={() => setAdding(false)} />
          </div>
        ) : (
          <button onClick={() => setAdding(true)} className="mt-3 w-full rounded-xl border border-dashed border-accent py-3 font-semibold text-accent">
            + Add income source
          </button>
        )}
      </Card>

      {archived.length > 0 && (
        <details className="rounded-3xl border border-line bg-card p-5">
          <summary className="cursor-pointer text-sm text-muted">{archived.length} archived</summary>
          <ul className="mt-3 divide-y divide-line">
            {archived.map((g) => (
              <SourceRow key={g.id} data={data} g={g} />
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}

function SourceRow({ data, g, onEdit }: { data: AppData; g: Gig; onEdit?: () => void }) {
  const { reload } = useData()
  const used = data.shifts.some((s) => s.gig_id === g.id) || data.payments.some((p) => p.gig_id === g.id)
  const account = data.accounts.find((a) => a.id === g.deposit_account_id)?.name.replace(/\s*\(.*\)/, "")

  let detail = typeLabel(g.pay_type)
  if (g.pay_type === "hourly" && g.hourly_rate) detail = `${formatCents(g.hourly_rate)}/hr${g.overtime_eligible ? " · overtime" : ""}`
  if (g.pay_type === "salary" && g.paycheck_amount && g.pay_schedule)
    detail = `${formatCents(g.paycheck_amount)} take-home · ${SCHEDULE_LABEL[g.pay_schedule].replace(/ \(.*\)/, "").toLowerCase()}`

  async function setArchived(value: boolean) {
    const { error } = await supabase.from("gigs").update({ archived: value }).eq("id", g.id)
    if (error) return alert(error.message)
    await reload()
  }
  async function remove() {
    if (!confirm(`Delete "${g.name}"?`)) return
    const { error } = await supabase.from("gigs").delete().eq("id", g.id)
    if (error) return alert(error.message)
    await reload()
  }

  return (
    <li className="flex items-start justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="font-medium">
          {g.name}
          <span className="ml-2 rounded-full bg-field px-2 py-0.5 text-[11px] font-semibold text-ink-soft">
            {g.taxes_withheld ? "W-2" : "1099"}
          </span>
        </p>
        <p className="text-sm text-muted">{detail}</p>
        {g.pay_type === "salary" && g.next_payday && !g.archived && (
          <p className="text-xs text-muted">
            Next payday {weekday(g.next_payday)}
            {account && ` → ${account}`}
          </p>
        )}
      </div>
      <div className="flex shrink-0 gap-3 text-xs">
        {onEdit && (
          <button onClick={onEdit} className="py-1 font-medium text-accent">
            Edit
          </button>
        )}
        {g.archived ? (
          <button onClick={() => setArchived(false)} className="py-1 font-medium text-accent">
            Restore
          </button>
        ) : used ? (
          <button onClick={() => setArchived(true)} className="py-1 text-faint">
            Archive
          </button>
        ) : (
          <button onClick={remove} className="py-1 text-faint hover:text-expense">
            Delete
          </button>
        )}
      </div>
    </li>
  )
}

/** Add or edit an income source. Fields change with the pay type. */
function SourceForm({ data, edit, onDone }: { data: AppData; edit?: Gig; onDone: () => void }) {
  const { reload } = useData()
  const deposits = data.accounts.filter((a) => a.kind !== "brokerage")
  const used = !!edit && (data.shifts.some((s) => s.gig_id === edit.id) || data.payments.some((p) => p.gig_id === edit.id))

  const [name, setName] = useState(edit?.name ?? "")
  const [payType, setPayType] = useState<PayType>(edit?.pay_type ?? "salary")
  const [rate, setRate] = useState(edit?.hourly_rate ? (edit.hourly_rate / 100).toFixed(2) : "")
  const [overtime, setOvertime] = useState<"yes" | "no">(edit?.overtime_eligible ? "yes" : "no")
  const [paycheck, setPaycheck] = useState(edit?.paycheck_amount ? (edit.paycheck_amount / 100).toFixed(2) : "")
  const [schedule, setSchedule] = useState<PaySchedule>(edit?.pay_schedule ?? "biweekly")
  const [payday, setPayday] = useState(edit?.next_payday ?? "")
  const [depositId, setDepositId] = useState(edit?.deposit_account_id ?? deposits.find((a) => a.kind === "debit")?.id ?? deposits[0]?.id ?? "")
  // Default guess: salary and hourly jobs usually withhold taxes; gig and one-time work usually doesn't.
  const [withheld, setWithheld] = useState<"yes" | "no">(
    edit ? (edit.taxes_withheld ? "yes" : "no") : "yes",
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function pickType(t: PayType) {
    setPayType(t)
    if (!edit) setWithheld(t === "salary" || t === "hourly" ? "yes" : "no")
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return setError("Give it a name, like \"Accounting job\".")
    const rateCents = parseDollars(rate)
    const paycheckCents = parseDollars(paycheck)
    if (payType === "hourly" && (!rateCents || rateCents <= 0)) return setError("Enter the hourly rate.")
    if (payType === "salary") {
      if (!paycheckCents || paycheckCents <= 0) return setError("Enter the take-home amount per paycheck.")
      if (!payday) return setError("Pick the next payday.")
      if (!edit && payday < today()) return setError("The next payday should be today or later.")
      if (!depositId) return setError("Pick the account it's deposited into.")
    }

    const row = {
      name: name.trim(),
      pay_type: payType,
      hourly_rate: payType === "hourly" ? rateCents : null,
      overtime_eligible: payType === "hourly" && overtime === "yes",
      taxes_withheld: withheld === "yes",
      paycheck_amount: payType === "salary" ? paycheckCents : null,
      pay_schedule: payType === "salary" ? schedule : null,
      next_payday: payType === "salary" ? payday : null,
      deposit_account_id: payType === "salary" ? depositId : null,
    }
    setBusy(true)
    setError(null)
    const { error } = edit
      ? await supabase.from("gigs").update(row).eq("id", edit.id)
      : await supabase.from("gigs").insert(row)
    setBusy(false)
    if (error) return setError(error.message)
    await reload()
    onDone()
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-2xl border border-accent bg-field/40 p-4">
      <p className="font-semibold">{edit ? `Edit ${edit.name}` : "New income source"}</p>
      <Field label="Name">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Accounting job, Nannying" className={inputClass} />
      </Field>
      <Field label="How it pays">
        {used ? (
          <p className="mt-1 text-sm text-ink-soft">
            {typeLabel(payType)} <span className="text-muted">(can't change once entries are logged)</span>
          </p>
        ) : (
          <Pills options={PAY_TYPES.map(({ value, label }) => ({ value, label }))} value={payType} onChange={pickType} />
        )}
      </Field>
      <p className="-mt-2 text-xs text-muted">{PAY_TYPES.find((p) => p.value === payType)?.hint}</p>

      {payType === "hourly" && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Hourly rate">
            <input inputMode="decimal" placeholder="$0.00" value={rate} onChange={(e) => setRate(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Overtime past 40 hrs">
            <Pills options={[{ value: "yes", label: "1.5×" }, { value: "no", label: "No" }]} value={overtime} onChange={setOvertime} />
          </Field>
        </div>
      )}

      {payType === "salary" && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Take-home per check">
              <input inputMode="decimal" placeholder="$0.00" value={paycheck} onChange={(e) => setPaycheck(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Next payday">
              <input type="date" value={payday} onChange={(e) => setPayday(e.target.value)} className={inputClass} />
            </Field>
          </div>
          <Field label="Paid">
            <Pills
              options={(Object.keys(SCHEDULE_LABEL) as PaySchedule[]).map((k) => ({ value: k, label: SCHEDULE_LABEL[k] }))}
              value={schedule}
              onChange={setSchedule}
            />
          </Field>
          <Field label="Deposited into">
            <Pills options={deposits.map((a) => ({ value: a.id, label: a.name.replace(/\s*\(.*\)/, "") }))} value={depositId} onChange={setDepositId} />
          </Field>
        </>
      )}

      <Field label="Taxes">
        <Pills
          options={[
            { value: "yes", label: "Taken out (W-2)" },
            { value: "no", label: "Paid in full (1099)" },
          ]}
          value={withheld}
          onChange={setWithheld}
        />
      </Field>

      {error && <p className="rounded-lg bg-expense/10 p-3 text-sm text-expense">{error}</p>}
      <div className="flex items-center gap-3">
        <div className="flex-1">
          <SubmitButton busy={busy}>{edit ? "Save changes" : "Add source"}</SubmitButton>
        </div>
        <button type="button" onClick={onDone} className="px-2 text-sm text-muted">
          Cancel
        </button>
      </div>
    </form>
  )
}
