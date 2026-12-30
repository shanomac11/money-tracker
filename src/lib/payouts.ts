import { supabase } from "./supabase"
import { formatCents } from "./money"
import type { AppData } from "./useData"
import type { Shift } from "../types"

/**
 * Undo "paid" on a shift. If a payout paid it, the payout is deleted (its
 * money leaves the balance) and every shift it covered goes back to unpaid.
 */
export async function markUnpaid(data: AppData, shift: Shift): Promise<string | null> {
  if (!shift.payment_id) {
    const { error } = await supabase.from("shifts").update({ paid: false }).eq("id", shift.id)
    return error?.message ?? null
  }
  const payment = data.payments.find((p) => p.id === shift.payment_id)
  const covered = data.shifts.filter((s) => s.payment_id === shift.payment_id).length
  const msg =
    `This removes the ${payment ? formatCents(payment.amount) : ""} payout from your balance` +
    (covered > 1 ? ` and marks all ${covered} shifts it covered as not paid.` : ".")
  if (!confirm(msg)) return null
  const { error } = await supabase.from("payments").delete().eq("id", shift.payment_id)
  return error?.message ?? null
}
