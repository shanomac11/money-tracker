import { useState, type FormEvent } from "react"
import { supabase } from "../lib/supabase"
import { useData } from "../lib/useData"
import { today } from "../lib/dates"
import { DEFAULT_SETTINGS } from "../lib/settings"
import { daysBetween, formatCents, parseDollars, payByShift, shortDate, signed, summarize } from "../lib/money"
import { inputClass } from "../components/ui"

const SHIFT_HOURS = 8
const FALLBACK_GAS_PER_DAY = 1000 // $10, middle of the chatlog's $8-12 Waterbury guess

export default function Goal() {
  const { data, reload } = useData()
  const [editing, setEditing] = useState(false)
  const [goalInput, setGoalInput] = useState("")
  if (!data) return <p className="text-faint">Loading...</p>

  const settings = data.settings ?? DEFAULT_SETTINGS
  const taxRate = Number(settings.tax_rate)
  const s = summarize(data.shifts, data.gigs, data.expenses, taxRate, {
    from: settings.break_start,
    to: settings.break_end,
  }, data.payments)

  const goal = settings.goal
  const left = Math.max(0, goal - s.profit) // chatlog: left to goal = max(0, goal - profit so far)
  const pct = Math.max(0, Math.min(100, (s.profit / goal) * 100))
  const pctAfterSpend = Math.max(0, Math.min(100, (s.profitAfterSpend / goal) * 100))
  const t = today()
  const daysLeft = Math.max(0, daysBetween(t, settings.break_end) + 1)

  // What one more Amazon shift is worth to the goal: take-home minus a day of gas.
  const amazon = data.gigs.find((g) => g.pay_type === "hourly" && g.hourly_rate)
  const gasPerDay = s.shiftDays > 0 && s.gas > 0 ? Math.round(s.gas / s.shiftDays) : FALLBACK_GAS_PER_DAY
  const perShift = amazon?.hourly_rate ? Math.round(amazon.hourly_rate * SHIFT_HOURS * (1 - taxRate)) - gasPerDay : 0
  const shiftsNeeded = perShift > 0 ? Math.ceil(left / perShift) : null

  // Best day so far, for motivation.
  const pay = payByShift(data.shifts, data.gigs)
  const byDay = new Map<string, number>()
  for (const sh of data.shifts) byDay.set(sh.date, (byDay.get(sh.date) ?? 0) + (pay.get(sh.id) ?? 0))
  const best = [...byDay].sort((a, b) => b[1] - a[1])[0]

  async function saveGoal(e: FormEvent) {
    e.preventDefault()
    const cents = parseDollars(goalInput)
    if (!cents || cents <= 0) return
    const { data: auth } = await supabase.auth.getUser()
    const { error } = await supabase.from("settings").update({ goal: cents }).eq("user_id", auth.user?.id ?? "")
    if (error) return alert(error.message)
    setEditing(false)
    await reload()
  }

  const done = left === 0

  return (
    <div className="space-y-5">
      <section className="rounded-3xl bg-gradient-to-br from-[#ece0bb] to-goal-soft p-6 ring-1 ring-goal/30">
        <p className="text-sm font-semibold tracking-wide text-goal uppercase">Winter break goal</p>
        <p className="mt-2 flex flex-wrap items-baseline gap-x-2 text-4xl font-extrabold text-ink tabular-nums sm:text-5xl">
          {signed(s.profit)}
          <span className="text-xl font-semibold text-muted sm:text-2xl">/ {formatCents(goal)}</span>
        </p>

        {/* The progress bar, with milestone ticks at 25/50/75% */}
        <div className="relative mt-5 h-6 overflow-hidden rounded-full bg-surface ring-1 ring-goal/30">
          <div
            className="h-full rounded-full bg-gradient-to-r from-goal-deep to-goal shadow-[0_0_12px_rgba(154,116,25,0.35)] transition-[width] duration-700"
            style={{ width: `${pct}%` }}
          />
          {[25, 50, 75].map((m) => (
            <span key={m} className="absolute top-0 h-full w-px bg-goal/30" style={{ left: `${m}%` }} />
          ))}
        </div>
        <div className="mt-1.5 flex justify-between text-xs text-muted tabular-nums">
          <span>{pct.toFixed(0)}%</span>
          <span>{formatCents(goal / 2)}</span>
          <span>{formatCents(goal)}</span>
        </div>

        <p className="mt-5 text-lg font-semibold text-ink">
          {done ? "Goal hit. Raise it?" : `${formatCents(left)} to go`}
        </p>
        {!done && (
          <p className="text-sm text-ink-soft">
            {daysLeft} days left (until {shortDate(settings.break_end)})
            {daysLeft > 0 && <>, about {formatCents(Math.ceil(left / daysLeft))} a day</>}
            {shiftsNeeded !== null && (
              <>
                {" "}
                or <span className="font-semibold text-ink">{shiftsNeeded} more {SHIFT_HOURS}-hr Amazon shifts</span>
              </>
            )}
            .
          </p>
        )}
      </section>

      <div className="grid grid-cols-3 gap-3">
        <Tile label="Hours" value={String(+s.hours.toFixed(2))} sub={s.batches > 0 ? `${s.batches} batches, ${s.stops} stops` : undefined} />
        <Tile label="Days" value={String(s.shiftDays)} />
        <Tile label="Best day" value={best ? formatCents(best[1]) : "None yet"} sub={best ? shortDate(best[0]) : undefined} />
      </div>

      {/* How the number is calculated, same formula as the original tracker */}
      <section className="rounded-3xl border border-line bg-card p-5">
        <h2 className="mb-3 font-semibold">How it adds up</h2>
        <dl className="space-y-1.5 text-sm tabular-nums">
          <Row label="Earned before tax" value={`+${formatCents(s.earned)}`} color="text-revenue" />
          {s.taxEstimate > 0 && (
            <Row label={`Tax estimate (${Math.round(taxRate * 100)}%, W-2 jobs)`} value={`-${formatCents(s.taxEstimate)}`} color="text-ink-soft" />
          )}
          <Row label="Gas" value={`-${formatCents(s.gas)}`} color="text-expense" />
          <Row label="Goal progress" value={signed(s.profit)} color="text-profit-text" bold />
        </dl>
        <div className="mt-4 border-t border-line pt-4">
          <Row label="Everything else you spent" value={`-${formatCents(s.otherSpending)}`} color="text-expense" />
          <Row label="Kept after all spending" value={signed(s.profitAfterSpend)} color={s.profitAfterSpend < 0 ? "text-expense" : "text-profit-text"} bold />
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-track">
            <div className="h-full rounded-full bg-profit" style={{ width: `${pctAfterSpend}%` }} />
          </div>
          <p className="mt-1 text-xs text-muted">
            The goal counts gas as a work cost. This line also counts food, fun and everything else.
          </p>
        </div>
      </section>

      <section className="text-sm text-muted">
        {perShift > 0 && (
          <p>
            One {SHIFT_HOURS}-hr Amazon shift ≈ {formatCents(perShift)} toward the goal (after tax and{" "}
            {formatCents(gasPerDay)} gas{s.shiftDays > 0 && s.gas > 0 ? ", your average" : ", estimated"}).
          </p>
        )}
        {editing ? (
          <form onSubmit={saveGoal} className="mt-3 flex gap-2">
            <input autoFocus inputMode="decimal" placeholder="$2,000" value={goalInput} onChange={(e) => setGoalInput(e.target.value)} className={inputClass + " mt-0"} />
            <button className="rounded-lg bg-goal px-4 font-semibold text-surface">Save</button>
          </form>
        ) : (
          <button onClick={() => setEditing(true)} className="mt-3 font-medium text-goal">
            Change goal
          </button>
        )}
      </section>
    </div>
  )
}

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="min-w-0 rounded-3xl border border-goal/15 bg-goal-soft/60 p-3 sm:p-4">
      <p className="truncate text-[11px] font-semibold text-muted uppercase">{label}</p>
      <p className="mt-1 truncate text-lg font-bold text-ink tabular-nums sm:text-xl">{value}</p>
      {sub && <p className="text-xs text-muted">{sub}</p>}
    </div>
  )
}

function Row({ label, value, color, bold }: { label: string; value: string; color: string; bold?: boolean }) {
  return (
    <div className={`flex justify-between ${bold ? "font-semibold" : ""}`}>
      <dt className="text-ink-soft">{label}</dt>
      <dd className={color}>{value}</dd>
    </div>
  )
}
