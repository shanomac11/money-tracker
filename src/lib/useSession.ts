import { useEffect, useState } from "react"
import type { Session } from "@supabase/supabase-js"
import { supabase } from "./supabase"

/**
 * A custom hook: a function starting with "use" that other components call to
 * share logic. This one answers "who is logged in?" and re-renders whenever
 * that changes (login, logout, token refresh).
 *
 * Returns undefined while still checking, null when logged out.
 */
export function useSession(): Session | null | undefined {
  const [session, setSession] = useState<Session | null | undefined>(undefined)

  useEffect(() => {
    // Supabase saves the session in localStorage, so this is instant on reload.
    supabase.auth.getSession().then(({ data }) => setSession(data.session))

    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    // Cleanup: stop listening when the component goes away.
    return () => data.subscription.unsubscribe()
  }, [])

  return session
}
