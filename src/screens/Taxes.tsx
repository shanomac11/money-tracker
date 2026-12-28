import { useState } from "react"
import { Link } from "react-router-dom"
import { supabase } from "../lib/supabase"
import { useData, type AppData } from "../lib/useData"
import { formatHours, formatTime, today } from "../lib/dates"
import { formatCents, payByShift, shortDate, stopsOf } from "../lib/money"
import { Card, Pills } from "../components/ui"
import type { Gig } from "../types"

// Tax-time numbers for 1099 / gig work (jobs that don't take taxes out).
// The app doesn't file anything or estimate what you owe: it keeps the records
// clean so they can be handed to whoever does the return.

export default function Taxes() {
  const { data } = useData()
  if (!data) return <p className="text-faint">Loading...</p>
  return (
    <div className="space-y-5">
      <Jobs data={data} />
      <TaxTime data={data} />
    </div>
  )
}

/** Per job: does it take taxes out of your pay (W-2) or pay in full (1099)? */
function Jobs({ data }: { data: AppData }) {
  const { reload } = useData()
  const [busy, setBusy] = useState<string | null>(null)

  async function setWithheld(g: Gig, value: boolean) {
    setBusy(g.id)
    const { error } = await supabase.from("gigs").update({ taxes_withheld: value }).eq("id", g.id)
    setBusy(null)
    if (error) return alert(error.message)
    await reload()
  }

  return (
    <Card title="Your jobs">
      <ul className="space-y-4">
        {data.gigs.map((g) => (
          <li key={g.id} className={busy === g.id ? "opacity-50" : ""}>
            <p className="mb-2 font-medium">{g.name}</p>
            <Pills
              options={[
                { value: "yes", label: "Taxes taken out (W-2)" },
                { value: "no", label: "Paid in full (1099)" },
              ]}
              value={g.taxes_withheld ? "yes" : "no"}
              onChange={(v) => setWithheld(g, v === "yes")}
            />
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs text-muted">
        W-2 jobs show take-home after your tax estimate. 1099 jobs show the full amount; taxes on it are
        settled at tax time, so they're not subtracted in the app.
      </p>
    </Card>
  )
}

function TaxTime({ data }: { data: AppData }) {
  const thisYear = today().slice(0, 4)
  const years = [...new Set([thisYear, ...data.shifts.map((s) => s.date.slice(0, 4))])].sort().reverse()
  const [year, setYear] = useState(thisYear)

  const gigIds = new Set(data.gigs.filter((g) => !g.taxes_withheld).map((g) => g.id))
  const gigName = (id: string) => data.gigs.find((g) => g.id === id)?.name ?? ""
  const pay = payByShift(data.shifts, data.gigs)
  const shifts = data.shifts
    .filter((s) => gigIds.has(s.gig_id) && s.date.startsWith(year))
    .sort((a, b) => a.date.localeCompare(b.date))
  const outings = shifts.filter((s) => !s.bonus)
  const bonuses = shifts.filter((s) => s.bonus)
  const gas = data.expenses.filter((e) => e.category === "gas" && e.date.startsWith(year))

  const gross = shifts.reduce((sum, s) => sum + (pay.get(s.id) ?? 0), 0)
  const bonusTotal = bonuses.reduce((sum, s) => sum + (pay.get(s.id) ?? 0), 0)
  const batches = outings.reduce((n, s) => n + (s.batches ?? 0), 0)
  const stops = outings.reduce((n, s) => n + (s.batches ? stopsOf(s) : 0), 0)
  const hours = outings.reduce((h, s) => h + Number(s.hours ?? 0), 0)
  const miles = outings.reduce((m, s) => m + Number(s.miles ?? 0), 0)
  const gasTotal = gas.reduce((sum, e) => sum + e.amount, 0)
  const noMiles = outings.filter((s) => s.miles === null)
  const noTimes = outings.filter((s) => !s.start_time)

  function download() {
    const rows: (string | number)[][] = [
      ["type", "date", "job", "pay", "batches", "stops", "left_home", "got_back", "hours", "miles", "gallons", "place", "notes"],
    ]
    for (const s of shifts) {
      rows.push([
        s.bonus ? "bonus" : "outing", s.date, gigName(s.gig_id), (pay.get(s.id) ?? 0) / 100,
        s.batches ?? "", s.batches ? stopsOf(s) : "",
        s.start_time?.slice(0, 5) ?? "", s.end_time?.slice(0, 5) ?? "",
        s.hours ?? "", s.miles ?? "", "", "", s.notes,
      ])
    }
    for (const e of gas) {
      rows.push(["gas", e.date, "", -e.amount / 100, "", "", "", "", "", "", e.gallons ?? "", e.place, e.notes])
    }
    rows.push([])
    rows.push(["total", year, "1099 jobs", gross / 100, batches, stops, "", "", +hours.toFixed(2), +miles.toFixed(1), "", "", `bonuses ${bonusTotal / 100}; gas ${gasTotal / 100}`])

    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n")
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }))
    const a = document.createElement("a")
    a.href = url
    a.download = `taxes-${year}-1099.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <Card
      title="Tax time"
      right={years.length > 1 ? <Pills options={years.map((y) => ({ value: y, label: y }))} value={year} onChange={setYear} /> : <span className="text-xs text-muted">{year}</span>}
    >
      <p className="mb-4 text-xs text-muted">
        1099 jobs only ({data.gigs.filter((g) => !g.taxes_withheld).map((g) => g.name).join(", ") || "none"}).
        W-2 jobs come on your W-2.
      </p>

      {shifts.length === 0 ? (
        <p className="text-sm text-muted">Nothing logged for 1099 jobs in {year}.</p>
      ) : (
        <>
          <dl className="space-y-1.5 text-sm tabular-nums">
            <Row label="Gross pay (incl. tips)" value={formatCents(gross)} strong />
            {bonusTotal > 0 && <Row label="of which bonuses" value={formatCents(bonusTotal)} indent />}
            <Row label="Outings" value={String(outings.length)} />
            <Row label="Batches · stops" value={`${batches} · ${stops}`} />
            <Row label="Time out (door to door)" value={hours > 0 ? formatHours(hours) : "–"} />
            <Row label="Miles logged" value={`${+miles.toFixed(1)} mi`} strong />
            <Row label="Gas bought (all driving)" value={formatCents(gasTotal)} />
          </dl>
          <p className="mt-3 text-xs text-muted">
            Usually you deduct either miles (at the IRS standard rate) or actual car costs like gas, not both.
            Miles usually comes out ahead, so log them on every outing. Check with whoever does your return.
          </p>

          {noMiles.length > 0 && (
            <div className="mt-4 rounded-xl bg-goal-soft/60 p-3">
              <p className="text-sm font-semibold text-goal">
                {noMiles.length} {noMiles.length === 1 ? "outing is" : "outings are"} missing miles
              </p>
              <ul className="mt-2 space-y-1 text-sm">
                {noMiles.map((s) => (
                  <li key={s.id}>
                    <Link to={`/log?edit=${s.id}`} className="flex justify-between gap-3">
                      <span className="text-ink-soft">
                        {shortDate(s.date)} · {gigName(s.gig_id)}
                        {s.batches ? ` · ${s.batches} ${s.batches === 1 ? "batch" : "batches"}` : ""}
                        {s.start_time && s.end_time ? ` · ${formatTime(s.start_time)}–${formatTime(s.end_time)}` : ""}
                      </span>
                      <span className="shrink-0 font-semibold text-accent">Add miles</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {noTimes.length > 0 && (
            <p className="mt-3 text-xs text-muted">
              {noTimes.length} {noTimes.length === 1 ? "outing has" : "outings have"} no left-home / got-back times, so
              time out is undercounted.
            </p>
          )}

          <button onClick={download} className="mt-4 w-full rounded-lg border border-line py-3 text-sm font-medium text-ink-soft">
            Download {year} tax CSV
          </button>
        </>
      )}
    </Card>
  )
}

function Row({ label, value, strong, indent }: { label: string; value: string; strong?: boolean; indent?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className={`text-ink-soft ${indent ? "pl-4 text-muted" : ""}`}>{label}</dt>
      <dd className={strong ? "font-semibold text-ink" : "text-ink-soft"}>{value}</dd>
    </div>
  )
}
