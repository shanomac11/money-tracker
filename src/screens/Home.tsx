import { useState } from "react"
import { Link } from "react-router-dom"
import { useData, type AppData } from "../lib/useData"
import { formatHours, today } from "../lib/dates"
import { DEFAULT_SETTINGS } from "../lib/settings"
import {
  CATEGORY_LABEL, addDays, eachDay, batchStats, batchesByDay, formatCents, gasCostPerMile, payByShift, shortDate, signed, summarize, totalCapital, weekStart, type Range,
} from "../lib/money"
import { RecordPayout } from "../components/RecordPayout"
import { Card, Pills, Stat } from "../components/ui"
import type { Settings } from "../types"

type Period = "week" | "break"

function rangeFor(period: Period, settings: Settings): Range {
  if (period === "break") return { from: settings.break_start, to: settings.break_end }
  const from = weekStart(today())
  return { from, to: addDays(from, 6) }
}

export default function Home() {
  const { data } = useData()
  const [period, setPeriod] = useState<Period>("week")
  if (!data) return <p className="text-faint">Loading...</p>

  const settings = data.settings ?? DEFAULT_SETTINGS
  const taxRate = Number(settings.tax_rate)
  const range = rangeFor(period, settings)
  const s = summarize(data.shifts, data.gigs, data.expenses, taxRate, range, data.payments)
  const yours = totalCapital(data.accounts, data)
  const pending = data.payments.filter((p) => p.status === "expected").reduce((t, p) => t + p.amount, 0)
  const brk = summarize(data.shifts, data.gigs, data.expenses, taxRate, {
    from: settings.break_start,
    to: settings.break_end,
  }, data.payments)
  // Paying the card moves money you already have; it is not new spending.
  const creditIds = new Set(data.accounts.filter((a) => a.kind === "credit").map((a) => a.id))
  const cardPaid = data.transfers
    .filter((t) => creditIds.has(t.to_account_id) && t.date >= range.from && t.date <= range.to)
    .reduce((sum, t) => sum + t.amount, 0)
  const goalPct = Math.max(0, Math.min(100, (brk.profit / settings.goal) * 100))

  return (
    <div className="space-y-5">
      {/* Hero: the honest number */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-accent via-[#6f8235] to-lime p-6 text-surface shadow-lg shadow-accent/20">
        <span aria-hidden className="pointer-events-none absolute -top-6 -right-2 text-[9rem] leading-none font-black opacity-10">$</span>
        <p className="text-sm font-semibold opacity-80">Available balance</p>
        <p className="mt-1 text-5xl font-extrabold tracking-tight tabular-nums">{signed(yours)}</p>
        <p className="mt-2 text-sm opacity-80">
          Cash + checking - card owed. Brokerage not included.
          {pending > 0 && (
            <>
              {" "}
              <span className="font-semibold">{formatCents(pending)} pending</span>, so{" "}
              <span className="font-semibold">{signed(yours + pending)}</span> once received.
            </>
          )}
        </p>
      </section>

      <Pills
        options={[
          { value: "week", label: "This week" },
          { value: "break", label: "Whole break" },
        ]}
        value={period}
        onChange={setPeriod}
      />

      {/* Phone: Earned + Spent side by side, Profit full width. Wider: three across. */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat label="Earned" value={`+${formatCents(s.earned)}`} color="text-revenue" sub={s.batches > 0 ? `${+s.hours.toFixed(2)} hrs · ${s.batches} batches` : `${s.hours} hrs, before tax`} />
        <Stat label="Spent" value={`-${formatCents(s.spent)}`} color="text-expense" sub={`${formatCents(s.gas)} of it gas`} />
        <Stat
          label="Profit"
          value={signed(s.profitAfterSpend)}
          color={s.profitAfterSpend < 0 ? "text-expense" : "text-profit-text"}
          sub="after tax + spending"
          className="col-span-2 sm:col-span-1"
        />
      </div>

      <Unpaid data={data} />
      <EarnedVsSpent earned={s.earned} spent={s.spent} cardPaid={cardPaid} />
      <DailyChart data={data} range={range} />
      <PerBatch data={data} range={range} />
      <ByCategory data={data} range={range} />

      <Link to="/goal" className="block rounded-3xl border border-goal/25 bg-goal-soft p-5">
        <div className="flex items-baseline justify-between">
          <p className="font-semibold text-goal">Break goal</p>
          <p className="text-sm text-ink-soft">
            {formatCents(Math.max(0, brk.profit))} of {formatCents(settings.goal)}
          </p>
        </div>
        <div className="mt-2 h-3 overflow-hidden rounded-full bg-surface">
          <div className="h-full rounded-full bg-goal" style={{ width: `${goalPct}%` }} />
        </div>
      </Link>
    </div>
  )
}

/** Shifts whose money hasn't arrived yet (all time, not just this period). Tick the ones a payout covers. */
function Unpaid({ data }: { data: AppData }) {
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [recording, setRecording] = useState(false)
  const pay = payByShift(data.shifts, data.gigs)
  const unpaid = data.shifts.filter((s) => !s.paid).sort((a, b) => a.date.localeCompare(b.date))
  if (unpaid.length === 0) return null
  const total = unpaid.reduce((sum, s) => sum + (pay.get(s.id) ?? 0), 0)
  const gigName = (id: string) => data.gigs.find((g) => g.id === id)?.name ?? "Shift"
  const chosen = unpaid.filter((s) => picked.has(s.id))
  const chosenTotal = chosen.reduce((sum, s) => sum + (pay.get(s.id) ?? 0), 0)

  function toggle(id: string) {
    const next = new Set(picked)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setPicked(next)
    setRecording(false)
  }

  return (
    <Card
      title="Not paid yet"
      right={<span className="font-semibold text-goal tabular-nums">{formatCents(total)}</span>}
    >
      <ul className="divide-y divide-line text-sm">
        {unpaid.map((s) => (
          <li key={s.id}>
            <button type="button" onClick={() => toggle(s.id)} className="flex w-full items-center gap-3 py-2.5 text-left">
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 text-[11px] font-bold ${
                  picked.has(s.id) ? "border-accent bg-accent text-surface" : "border-line"
                }`}
              >
                {picked.has(s.id) && "✓"}
              </span>
              <span className="w-14 shrink-0 text-ink-soft">{shortDate(s.date)}</span>
              <span className="min-w-0 flex-1 truncate">
                {gigName(s.gig_id)}
                {s.bonus && " bonus"}
              </span>
              <span className="tabular-nums text-ink-soft">{formatCents(pay.get(s.id) ?? 0)}</span>
            </button>
          </li>
        ))}
      </ul>
      {recording && chosen.length > 0 ? (
        <div className="mt-3">
          <RecordPayout
            data={data}
            shifts={chosen}
            onDone={() => {
              setRecording(false)
              setPicked(new Set())
            }}
          />
        </div>
      ) : (
        <button
          type="button"
          disabled={chosen.length === 0}
          onClick={() => setRecording(true)}
          className="mt-3 w-full rounded-xl bg-accent py-3 font-semibold text-surface disabled:opacity-40"
        >
          {chosen.length === 0 ? "Tick the shifts you were paid for" : `Mark paid · ${chosen.length} for ${formatCents(chosenTotal)}`}
        </button>
      )}
      <p className="mt-2 text-xs text-muted">Hourly pay is shown before tax. Recording a payout adds the money to that account's balance.</p>
    </Card>
  )
}

/** Two bars on one scale, so you can see at a glance which is bigger. */
function EarnedVsSpent({ earned, spent, cardPaid }: { earned: number; spent: number; cardPaid: number }) {
  const max = Math.max(earned, spent, 1)
  const rows = [
    { label: "Earned", value: earned, bar: "bg-revenue", text: "text-revenue", sign: "+" },
    { label: "Spent", value: spent, bar: "bg-expense", text: "text-expense", sign: "-" },
  ]
  return (
    <Card title="Earning vs spending">
      <div className="space-y-3">
        {rows.map((r) => (
          <div key={r.label} className="grid grid-cols-[4rem_1fr_6rem] items-center gap-3">
            <span className="text-sm text-ink-soft">{r.label}</span>
            <div className="h-4 rounded bg-track">
              <div className={`h-full rounded ${r.bar}`} style={{ width: `${(r.value / max) * 100}%` }} />
            </div>
            <span className={`text-right text-sm font-semibold tabular-nums ${r.text}`}>
              {r.sign}
              {formatCents(r.value)}
            </span>
          </div>
        ))}
      </div>
      {earned === 0 && spent === 0 && <p className="mt-3 text-sm text-muted">Nothing logged in this period yet.</p>}
      {cardPaid > 0 && (
        <p className="mt-3 border-t border-line pt-3 text-sm text-ink-soft">
          Paid to credit card: <span className="font-semibold text-ink">{formatCents(cardPaid)}</span>
          <span className="block text-xs text-muted">Moves money you had to pay off the card. Not new spending.</span>
        </p>
      )}
    </Card>
  )
}

/** Earned and spent per day. Hover or tap a day to read its numbers. */
function DailyChart({ data, range }: { data: AppData; range: Range }) {
  const days = eachDay(range)
  const t = today()
  const [picked, setPicked] = useState<string | null>(null)
  const shown = picked && days.includes(picked) ? picked : days.includes(t) ? t : days[0]

  const pay = payByShift(data.shifts, data.gigs)
  const earnedOn = new Map<string, number>()
  for (const s of data.shifts) earnedOn.set(s.date, (earnedOn.get(s.date) ?? 0) + (pay.get(s.id) ?? 0))
  // Salary and one-time income count on the day received (same rule as summarize).
  const paycheckSources = new Set(data.gigs.filter((g) => g.pay_type === "salary" || g.pay_type === "one_time").map((g) => g.id))
  for (const p of data.payments) {
    if (p.status !== "received" || !p.gig_id || !paycheckSources.has(p.gig_id)) continue
    const d = p.received_date ?? p.expected_date
    earnedOn.set(d, (earnedOn.get(d) ?? 0) + p.amount)
  }
  const spentOn = new Map<string, number>()
  for (const e of data.expenses) spentOn.set(e.date, (spentOn.get(e.date) ?? 0) + e.amount)
  const max = Math.max(1, ...days.map((d) => Math.max(earnedOn.get(d) ?? 0, spentOn.get(d) ?? 0)))

  return (
    <Card
      title="Day by day"
      right={
        <span className="flex gap-3 text-xs text-muted">
          <span className="flex items-center gap-1">
            <i className="h-2.5 w-2.5 rounded-sm bg-revenue" />
            Earned
          </span>
          <span className="flex items-center gap-1">
            <i className="h-2.5 w-2.5 rounded-sm bg-expense" />
            Spent
          </span>
        </span>
      }
    >
      <p className="mb-3 text-sm">
        <span className="font-medium">{shortDate(shown)}:</span>{" "}
        <span className="text-revenue">earned +{formatCents(earnedOn.get(shown) ?? 0)}</span>,{" "}
        <span className="text-expense">spent -{formatCents(spentOn.get(shown) ?? 0)}</span>
      </p>
      <DayShifts data={data} date={shown} pay={pay} />
      <div className="flex h-32 items-end gap-[2px] border-b border-line">
        {days.map((d) => (
          <button
            key={d}
            type="button"
            onMouseEnter={() => setPicked(d)}
            onClick={() => setPicked(d)}
            aria-label={`${shortDate(d)}: earned ${formatCents(earnedOn.get(d) ?? 0)}, spent ${formatCents(spentOn.get(d) ?? 0)}`}
            className={`flex h-full flex-1 items-end justify-center gap-[2px] rounded-t ${d === shown ? "bg-track" : ""}`}
          >
            <span className="w-1/2 max-w-3 rounded-t bg-revenue" style={{ height: `${((earnedOn.get(d) ?? 0) / max) * 100}%` }} />
            <span className="w-1/2 max-w-3 rounded-t bg-expense" style={{ height: `${((spentOn.get(d) ?? 0) / max) * 100}%` }} />
          </button>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-faint">
        <span>{shortDate(days[0])}</span>
        <span>{shortDate(days[days.length - 1])}</span>
      </div>
    </Card>
  )
}


/** The shifts on one day, each a link that opens it in the Log edit form. */
function DayShifts({ data, date, pay }: { data: AppData; date: string; pay: Map<string, number> }) {
  const shifts = data.shifts.filter((s) => s.date === date)
  if (shifts.length === 0) return null
  const gigName = (id: string) => data.gigs.find((g) => g.id === id)?.name ?? "Shift"
  return (
    <div className="mb-3 flex flex-wrap gap-2">
      {shifts.map((s) => (
        <Link key={s.id} to={`/log?edit=${s.id}`} className="rounded-full border border-line bg-field px-3 py-1.5 text-xs text-ink-soft">
          {gigName(s.gig_id)}{s.bonus && " bonus"} · {formatCents(pay.get(s.id) ?? 0)} · <span className="font-semibold text-accent">Edit</span>
        </Link>
      ))}
    </div>
  )
}

/** Instacart/Shipt: pay per batch, per stop and per hour, this period, all time, and each day. */
function PerBatch({ data, range }: { data: AppData; range: Range }) {
  const { costPerMile } = gasCostPerMile(data.expenses)
  const all = batchStats(data.shifts, costPerMile)
  if (all.batches === 0) return null
  const inRange = data.shifts.filter((s) => s.date >= range.from && s.date <= range.to)
  const period = batchStats(inRange, costPerMile)
  const days = batchesByDay(inRange, costPerMile)
  const money = (c: number | null) => (c !== null ? formatCents(c) : "–")
  // Bonuses on per-batch jobs, this period. Shown apart so averages stay honest.
  const perJob = new Set(data.gigs.filter((g) => g.pay_type === "per_job").map((g) => g.id))
  const bonuses = inRange.filter((s) => s.bonus && perJob.has(s.gig_id))
  const bonusTotal = bonuses.reduce((sum, s) => sum + (s.manual_pay ?? 0), 0)

  return (
    <Card title="Per batch" right={<span className="text-xs text-muted">Instacart / Shipt</span>}>
      <p className="mb-2 text-xs text-muted">This period · {period.batches} batches, {period.stops} stops</p>
      <div className="grid grid-cols-3 gap-3">
        <div>
          <p className="text-xs text-muted">Per batch</p>
          <p className="text-xl font-bold text-revenue tabular-nums">{money(period.perBatch)}</p>
        </div>
        <div>
          <p className="text-xs text-muted">Per stop</p>
          <p className="text-xl font-bold text-revenue tabular-nums">{money(period.perStop)}</p>
        </div>
        <div>
          <p className="text-xs text-muted">Per hour</p>
          <p className="text-xl font-bold text-revenue tabular-nums">{money(period.perHour)}</p>
          {period.perHourAfterGas !== null && (
            <p className="text-xs text-muted">{formatCents(period.perHourAfterGas)} after gas</p>
          )}
        </div>
      </div>
      {bonusTotal > 0 && (
        <div className="mt-3 rounded-xl bg-revenue/10 p-3 text-sm">
          <p>
            <span className="font-semibold text-revenue">+{formatCents(bonusTotal)}</span> in bonuses this period
            {period.batches > 0 && (
              <span className="text-muted"> · {formatCents(Math.round((period.pay + bonusTotal) / period.batches))}/batch with bonuses</span>
            )}
          </p>
          {bonuses.map((s) => (
            <Link key={s.id} to={`/log?edit=${s.id}`} className="block text-xs text-muted">
              {shortDate(s.date)} · {formatCents(s.manual_pay ?? 0)} · {s.notes || "Bonus"}
              {!s.paid && " · not paid yet"} <span className="font-semibold text-accent">Edit</span>
            </Link>
          ))}
        </div>
      )}
      <p className="mt-3 text-xs text-muted">
        All time: {money(all.perBatch)}/batch · {money(all.perStop)}/stop · {money(all.perHour)}/hr
        {" "}({all.batches} batches, {all.stops} stops)
      </p>
      {days.length > 0 && (
        <div className="mt-4 space-y-2 border-t border-line pt-3 text-sm tabular-nums">
          {days.map((d) => (
            <Link
              key={d.date}
              to={`/log?edit=${inRange.find((s) => s.date === d.date && s.batches)?.id ?? ""}`}
              className="grid grid-cols-[4rem_1fr_auto] gap-x-3 rounded-lg py-1 hover:bg-track/50"
            >
              <span className="text-ink-soft">{shortDate(d.date)}</span>
              <span className="text-muted">
                {d.batches} {d.batches === 1 ? "batch" : "batches"} · {d.stops} {d.stops === 1 ? "stop" : "stops"}
                {d.hours > 0 && ` · ${formatHours(d.hours)}`}
              </span>
              <span className="text-right font-semibold text-revenue">{formatCents(d.pay)}</span>
              <span />
              <span className="col-span-2 text-xs text-faint">
                {money(d.perBatch)}/batch · {money(d.perStop)}/stop
                {d.perHour !== null && ` · ${formatCents(d.perHour)}/hr`}
                {d.perHourAfterGas !== null && ` (${formatCents(d.perHourAfterGas)} after gas)`}
                <span className="ml-1 font-semibold text-accent">Edit</span>
              </span>
            </Link>
          ))}
        </div>
      )}
    </Card>
  )
}

/** Where the money went, biggest first. */
function ByCategory({ data, range }: { data: AppData; range: Range }) {
  const totals = new Map<string, number>()
  for (const e of data.expenses) {
    if (e.date >= range.from && e.date <= range.to) totals.set(e.category, (totals.get(e.category) ?? 0) + e.amount)
  }
  const rows = [...totals].sort((a, b) => b[1] - a[1])
  const max = rows[0]?.[1] ?? 1

  return (
    <Card title="Where it went">
      {rows.length === 0 && <p className="text-sm text-muted">No spending logged in this period.</p>}
      <div className="space-y-2.5">
        {rows.map(([cat, amt]) => (
          <div key={cat} className="grid grid-cols-[5.5rem_1fr_5.5rem] items-center gap-3">
            <span className="text-sm text-ink-soft">{CATEGORY_LABEL[cat]}</span>
            <div className="h-3 rounded bg-track">
              <div className="h-full rounded bg-expense" style={{ width: `${(amt / max) * 100}%` }} />
            </div>
            <span className="text-right text-sm font-semibold text-expense tabular-nums">-{formatCents(amt)}</span>
          </div>
        ))}
      </div>
    </Card>
  )
}
