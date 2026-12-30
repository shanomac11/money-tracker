import { useState, type FormEvent } from "react"
import { supabase } from "../lib/supabase"
import { useData, type AppData } from "../lib/useData"
import { today } from "../lib/dates"
import { formatCents, parseDollars, payByShift } from "../lib/money"
import { Field, Pills, SubmitButton, inputClass } from "./ui"
import type { Shift } from "../types"

/**
 * Marks shifts paid by recording ONE payout (a received payment) into an
 * account, so the money shows up in the balance right away. Each shift is
 * linked to the payout; deleting the payout sets them back to unpaid.
 */
export function RecordPayout({ data, shifts, onDone }: { data: AppData; shifts: Shift[]; onDone: () => void }) {
  const { reload } = useData()
  const pay = payByShift(data.shifts, data.gigs)
  const total = shifts.reduce((sum, s) => sum + (pay.get(s.id) ?? 0), 0)
  const accounts = data.accounts.filter((a) => a.kind !== "brokerage")
  const gigIds = [...new Set(shifts.map((s) => s.gig_id))]
  const gig = gigIds.length === 1 ? data.gigs.find((g) => g.id === gigIds[0]) : undefined

  const [amount, setAmount] = useState((total / 100).toFixed(2))
  const [accountId, setAccountId] = useState(accounts.find((a) => a.kind === "debit")?.id ?? accounts[0]?.id ?? "")
  const [date, setDate] = useState(today())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const cents = parseDollars(amount)
    if (!cents || cents <= 0) return setError("Enter the amount you received.")
    if (!accountId) return setError("Pick the account it went into.")
    setBusy(true)
    setError(null)
    const { data: payment, error: payError } = await supabase
      .from("payments")
      .insert({
        gig_id: gig?.id ?? null,
        label: gig ? `${gig.name} payout` : "Shift payout",
        amount: cents,
        status: "received",
        expected_date: date,
        received_date: date,
        account_id: accountId,
      })
      .select("id")
      .single()
    if (payError || !payment) {
      setBusy(false)
      return setError(payError?.message ?? "Couldn't record the payout.")
    }
    const { error: shiftError } = await supabase
      .from("shifts")
      .update({ paid: true, payment_id: payment.id })
      .in("id", shifts.map((s) => s.id))
    if (shiftError) {
      await supabase.from("payments").delete().eq("id", payment.id) // don't leave a payout with no shifts
      setBusy(false)
      return setError(shiftError.message)
    }
    setBusy(false)
    await reload()
    onDone()
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl border border-accent bg-field/50 p-3">
      <p className="text-sm font-semibold">
        Record payout · {shifts.length} {shifts.length === 1 ? "shift" : "shifts"} · {formatCents(total)}
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Amount received">
          <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Date">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
        </Field>
      </div>
      <Field label="Into">
        <Pills options={accounts.map((a) => ({ value: a.id, label: a.name.replace(/\s*\(.*\)/, "") }))} value={accountId} onChange={setAccountId} />
      </Field>
      <p className="text-xs text-muted">Change the amount if the deposit was different (for example, after taxes).</p>
      {error && <p className="rounded-lg bg-expense/10 p-2 text-sm text-expense">{error}</p>}
      <div className="flex items-center gap-3">
        <div className="flex-1">
          <SubmitButton busy={busy}>Record payout</SubmitButton>
        </div>
        <button type="button" onClick={onDone} className="px-2 text-sm text-muted">
          Cancel
        </button>
      </div>
    </form>
  )
}
