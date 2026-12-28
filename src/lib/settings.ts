import type { Settings } from "../types"

/** Used until the settings row loads (or if it is ever missing). */
export const DEFAULT_SETTINGS: Settings = {
  goal: 200000,
  tax_rate: 0.15,
  break_start: "2026-12-20",
  break_end: "2027-01-25",
}
