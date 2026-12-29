import { useCallback, useEffect, useState, type ReactNode } from "react"
import { supabase } from "./supabase"
import { recordDuePaychecks } from "./paychecks"
import { today } from "./dates"
import { DataContext, type AppData } from "./useData"

// All your data, loaded once and shared by every screen through React Context.
// It's small (a few hundred rows over break), so loading it all is simpler and
// faster than having each screen run its own queries.

export function DataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData | null>(null)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async function load(): Promise<void> {
    const [a, g, sh, p, e, t, b, s, r] = await Promise.all([
      supabase.from("accounts").select("*").order("created_at"),
      supabase.from("gigs").select("*").order("created_at"),
      supabase.from("shifts").select("*").order("date", { ascending: false }),
      supabase.from("payments").select("*").order("expected_date", { ascending: false }),
      supabase.from("expenses").select("*").order("date", { ascending: false }),
      supabase.from("transfers").select("*").order("date", { ascending: false }),
      supabase.from("bills").select("*").order("due_date"),
      supabase.from("settings").select("*").maybeSingle(),
      supabase.from("reminders").select("*").order("created_at"),
    ])
    const err = [a, g, sh, p, e, t, b, s, r].find((r) => r.error)?.error
    if (err) {
      setError(err.message)
      return
    }
    setError(null)
    // Salary paychecks whose payday has come are recorded now, then everything reloads once.
    if (g.data && (await recordDuePaychecks(g.data, today())) > 0) return load()
    setData({
      accounts: a.data ?? [],
      gigs: g.data ?? [],
      shifts: sh.data ?? [],
      payments: p.data ?? [],
      expenses: e.data ?? [],
      transfers: t.data ?? [],
      bills: b.data ?? [],
      settings: s.data,
      reminders: r.data ?? [],
    })
  }, [])

  useEffect(() => {
    // The linter warns about setState in an effect, but reload() only sets
    // state after the network request finishes, so this is the intended
    // "sync with an external system" use of an effect.
    // eslint-disable-next-line react/set-state-in-effect
    reload()
  }, [reload])

  return <DataContext.Provider value={{ data, error, reload }}>{children}</DataContext.Provider>
}

