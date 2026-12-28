import { useState, type FormEvent } from "react"
import { supabase } from "../lib/supabase"

export default function Login() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault() // stop the browser's default full-page form submit
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    // On success there is nothing to do here: useSession() hears about the new
    // session and App swaps this screen out for the real app.
    if (error) setError(error.message)
    setBusy(false)
  }

  return (
    <div className="flex min-h-full items-center justify-center p-6">
      <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-4">
        <div>
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-accent to-lime text-3xl font-extrabold text-surface">
            $
          </div>
          <h1 className="text-3xl font-bold text-ink">Money Tracker</h1>
          <p className="mt-1 text-muted">Make it. Keep it.</p>
        </div>

        {/* text-base (16px) on inputs stops iPhone Safari from zooming in on focus */}
        <label className="block">
          <span className="text-sm font-medium text-ink-soft">Email</span>
          <input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded-xl border border-line bg-field px-3 py-3 text-base focus:border-accent focus:outline-none"
          />
        </label>

        <label className="block">
          <span className="text-sm font-medium text-ink-soft">Password</span>
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded-xl border border-line bg-field px-3 py-3 text-base focus:border-accent focus:outline-none"
          />
        </label>

        {error && <p className="rounded-lg bg-expense/10 p-3 text-sm text-expense">{error}</p>}

        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-xl bg-accent py-3 text-base font-semibold text-surface disabled:opacity-60"
        >
          {busy ? "Signing in..." : "Sign in"}
        </button>

        <p className="pt-6 text-center text-[11px] tracking-wide text-faint">
          Developed by <span className="font-medium text-muted">Shane Ivey</span>
        </p>
      </form>
    </div>
  )
}
