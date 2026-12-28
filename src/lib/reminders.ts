import { today } from "./dates"
import type { Reminder } from "../types"

/** How many reminders need attention: overdue or due today. Used for the tab badge. */
export function dueCount(reminders: Reminder[]): number {
  const t = today()
  return reminders.filter((r) => !r.done && r.due_date !== null && r.due_date <= t).length
}
