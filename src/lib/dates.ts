/** Today as "YYYY-MM-DD" in your local time zone. */
export function today(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/**
 * Hours between two "HH:MM" (or "HH:MM:SS") times. If the end is earlier than
 * the start, you got back after midnight, so it counts into the next day.
 */
export function hoursBetween(start: string, end: string): number {
  const mins = (t: string) => {
    const [h, m] = t.split(":").map(Number)
    return h * 60 + m
  }
  let diff = mins(end) - mins(start)
  if (diff <= 0) diff += 24 * 60
  return diff / 60
}

/** "14:30:00" -> "2:30 PM" */
export function formatTime(t: string): string {
  const [h, m] = t.split(":").map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`
}

/** 3.5 -> "3h 30m" */
export function formatHours(h: number): string {
  const total = Math.round(h * 60)
  const hh = Math.floor(total / 60)
  const mm = total % 60
  return hh === 0 ? `${mm}m` : mm === 0 ? `${hh}h` : `${hh}h ${mm}m`
}
