// Salary paychecks: work out paydays, and record each one automatically when
// its day comes (direct deposit), so nobody has to tap "received".

import { supabase } from "./supabase"
import type { Gig, ISODate, PaySchedule } from "../types"

const pad = (n: number) => String(n).padStart(2, "0")
const iso = (y: number, m: number, d: number): ISODate => {
  // m is 0-based; Date handles month overflow (m = 12 -> January next year)
  const dt = new Date(y, m, d)
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`
}
const lastDay = (y: number, m: number) => new Date(y, m + 1, 0).getDate()

export const SCHEDULE_LABEL: Record<PaySchedule, string> = {
  weekly: "Every week",
  biweekly: "Every 2 weeks",
  semimonthly: "Twice a month (15th and last day)",
  monthly: "Every month",
}

/**
 * The payday after `date`.
 * - weekly / biweekly: 7 / 14 days later
 * - monthly: same day next month (Jan 31 -> Feb 28)
 * - semimonthly: the 15th and the last day of each month
 */
export function nextPayday(date: ISODate, schedule: PaySchedule): ISODate {
  const [y, m1, d] = date.split("-").map(Number)
  const m = m1 - 1
  switch (schedule) {
    case "weekly":
      return iso(y, m, d + 7)
    case "biweekly":
      return iso(y, m, d + 14)
    case "monthly":
      return iso(y, m + 1, Math.min(d, lastDay(y, m + 1)))
    case "semimonthly":
      if (d < 15) return iso(y, m, 15)
      if (d < lastDay(y, m)) return iso(y, m, lastDay(y, m))
      return iso(y, m + 1, 15)
  }
}

/** The next `count` paydays starting at the source's next_payday. */
export function upcomingPaydays(g: Gig, count: number): ISODate[] {
  if (g.pay_type !== "salary" || !g.next_payday || !g.pay_schedule) return []
  const out = [g.next_payday]
  while (out.length < count) out.push(nextPayday(out[out.length - 1], g.pay_schedule))
  return out
}

/**
 * Records every salary paycheck whose payday has arrived, then moves that
 * source's next payday forward. Returns how many were recorded.
 *
 * Safe with two devices open at once: the payday is moved forward first, only
 * if it still has the value we read, and the paycheck is recorded only when
 * that update went through. The other device's update matches nothing.
 */
export async function recordDuePaychecks(gigs: Gig[], today: ISODate): Promise<number> {
  let recorded = 0
  for (const g of gigs) {
    if (g.pay_type !== "salary" || g.archived) continue
    if (!g.next_payday || !g.pay_schedule || !g.paycheck_amount || !g.deposit_account_id) continue

    let payday = g.next_payday
    while (payday <= today) {
      const next = nextPayday(payday, g.pay_schedule)
      const { data: moved, error } = await supabase
        .from("gigs")
        .update({ next_payday: next })
        .eq("id", g.id)
        .eq("next_payday", payday)
        .select("id")
      if (error || !moved?.length) break // another device got there first, or a network error

      const { error: insertError } = await supabase.from("payments").insert({
        gig_id: g.id,
        label: `${g.name} paycheck`,
        amount: g.paycheck_amount,
        status: "received",
        expected_date: payday,
        received_date: payday,
        account_id: g.deposit_account_id,
      })
      if (insertError) {
        // Put the payday back so it's tried again next time.
        await supabase.from("gigs").update({ next_payday: payday }).eq("id", g.id).eq("next_payday", next)
        break
      }
      recorded++
      payday = next
    }
  }
  return recorded
}
