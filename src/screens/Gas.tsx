import { useState } from "react"
import { Link } from "react-router-dom"
import { useData } from "../lib/useData"
import { DEFAULT_SETTINGS } from "../lib/settings"
import { ASSUMED_MPG, ASSUMED_PRICE, formatCents, gasCostPerMile, mpgHistory, shortDate } from "../lib/money"
import { Card, Stat, inputClass } from "../components/ui"

// Rough one-way miles to the Amazon station in South Windsor.
// Waterbury is about 40 min each way; the Hartford house about 10 min.
const DEFAULT_MILES = { waterbury: 40, hartford: 9 }
const MINUTES_ONE_WAY = { waterbury: 40, hartford: 10 }

export default function Gas() {
  const { data } = useData()
  const [miles, setMiles] = useState(DEFAULT_MILES)
  if (!data) return <p className="text-faint">Loading...</p>

  const settings = data.settings ?? DEFAULT_SETTINGS
  const inBreak = (d: string) => d >= settings.break_start && d <= settings.break_end
  const fills = data.expenses.filter((e) => e.category === "gas")
  const breakFills = fills.filter((e) => inBreak(e.date))
  const total = breakFills.reduce((s, e) => s + e.amount, 0)

  const history = mpgHistory(fills)
  // Cost per mile: your real numbers once you have them, otherwise a labeled guess.
  const { costPerMile, real: usingRealData, avgMpg, pricePerGal } = gasCostPerMile(data.expenses)
  const dayCost = (oneWay: number) => Math.round(oneWay * 2 * costPerMile * 100)
  const wtby = dayCost(miles.waterbury)
  const hfd = dayCost(miles.hartford)

  // Amazon commute only: Instacart/Shipt shifts log miles instead of "drove from".
  const shiftsFrom = (c: "waterbury" | "hartford") => data.shifts.filter((s) => s.commute_from === c && inBreak(s.date)).length
  const accountName = (id: string) => data.accounts.find((a) => a.id === id)?.name.replace(/\s*\(.*\)/, "") ?? ""

  // MPG for each fill-up, keyed by date, to show in the list.
  const mpgByDate = new Map(history.map((h) => [h.date, h.mpg]))

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Gas this break" value={`-${formatCents(total)}`} color="text-expense" sub={`${breakFills.length} fill-ups`} />
        <Stat label="Avg $/gal" value={pricePerGal ? `$${pricePerGal.toFixed(2)}` : "-"} color="text-ink" />
        <Stat label="MPG" value={avgMpg ? avgMpg.toFixed(1) : "-"} color="text-ink" sub={avgMpg ? undefined : "needs 2 odometer logs"} />
        <Stat label="Cost / mile" value={`$${costPerMile.toFixed(3)}`} color="text-ink" sub={usingRealData ? "from your fill-ups" : "estimate"} />
      </div>

      <Link to="/log?kind=gas" className="block rounded-xl bg-accent py-3 text-center font-semibold text-surface">
        Log a fill-up
      </Link>

      <Card title="Commute: Waterbury vs Hartford">
        <div className="grid grid-cols-2 gap-3">
          <CommuteBox name="From Waterbury" perDay={wtby} shifts={shiftsFrom("waterbury")} worse={wtby > hfd} />
          <CommuteBox name="From Hartford" perDay={hfd} shifts={shiftsFrom("hartford")} worse={hfd > wtby} />
        </div>
        <p className="mt-4 text-sm text-ink-soft">
          Staying in Hartford saves about <span className="font-semibold text-profit-text">{formatCents(wtby - hfd)}</span> per shift day
          {" "}and about {(MINUTES_ONE_WAY.waterbury - MINUTES_ONE_WAY.hartford) * 2} minutes of driving.
        </p>
        <p className="mt-2 text-xs text-muted">
          Round trip at ${costPerMile.toFixed(3)}/mile
          {usingRealData ? " (your real numbers)." : ` (guessing ${ASSUMED_MPG} mpg${pricePerGal ? "" : ` at $${ASSUMED_PRICE.toFixed(2)}/gal`} until you log fill-ups with gallons and odometer).`}
        </p>
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-muted">Adjust miles (one way)</summary>
          <div className="mt-2 grid grid-cols-2 gap-3">
            <label className="text-xs text-ink-soft">
              Waterbury
              <input type="number" value={miles.waterbury} onChange={(e) => setMiles({ ...miles, waterbury: Number(e.target.value) })} className={inputClass} />
            </label>
            <label className="text-xs text-ink-soft">
              Hartford
              <input type="number" value={miles.hartford} onChange={(e) => setMiles({ ...miles, hartford: Number(e.target.value) })} className={inputClass} />
            </label>
          </div>
        </details>
      </Card>

      <Card title="Fill-ups">
        {fills.length === 0 && <p className="text-sm text-muted">No fill-ups yet. Log one with gallons and odometer to get real MPG.</p>}
        <ul className="divide-y divide-line">
          {fills.map((f) => (
            <li key={f.id}>
              <Link to={`/log?edit=${f.id}`} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="truncate font-medium">{f.place || "Gas"}</p>
                <p className="text-xs text-muted">
                  {shortDate(f.date)} · {accountName(f.account_id)}
                  {f.gallons ? ` · ${Number(f.gallons)} gal @ $${(f.amount / 100 / Number(f.gallons)).toFixed(2)}` : ""}
                  {f.odometer ? ` · ${f.odometer.toLocaleString()} mi` : ""}
                  {mpgByDate.has(f.date) ? ` · ${mpgByDate.get(f.date)!.toFixed(1)} mpg` : ""}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="font-semibold text-expense tabular-nums">-{formatCents(f.amount)}</p>
                <p className="text-xs font-semibold text-accent">Edit</p>
              </div>
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}

function CommuteBox({ name, perDay, shifts, worse }: { name: string; perDay: number; shifts: number; worse: boolean }) {
  return (
    <div className={`rounded-xl p-4 ${worse ? "bg-expense/10" : "bg-profit/10"}`}>
      <p className="text-sm font-medium text-ink-soft">{name}</p>
      <p className={`text-2xl font-bold tabular-nums ${worse ? "text-expense" : "text-profit-text"}`}>
        {formatCents(perDay)}
        <span className="text-sm font-medium text-muted"> /day</span>
      </p>
      <p className="text-xs text-muted">{shifts} {shifts === 1 ? "shift" : "shifts"} logged from here</p>
    </div>
  )
}
