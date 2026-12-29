import { useEffect, useState } from "react"
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from "react-router-dom"
import { supabase } from "./lib/supabase"
import { useSession } from "./lib/useSession"
import { DataProvider } from "./lib/DataProvider"
import { useData } from "./lib/useData"
import Home from "./screens/Home"
import Log from "./screens/Log"
import Login from "./screens/Login"
import Gas from "./screens/Gas"
import Money from "./screens/Money"
import Goal from "./screens/Goal"
import Reminders from "./screens/Reminders"
import Taxes from "./screens/Taxes"
import Income from "./screens/Income"
import { dueCount } from "./lib/reminders"


const tabs = [
  { to: "/", label: "Home" },
  { to: "/log", label: "Log" },
  { to: "/income", label: "Income" },
  { to: "/money", label: "Money" },
  { to: "/gas", label: "Gas" },
  { to: "/goal", label: "Goal" },
  { to: "/reminders", label: "Reminders" },
  { to: "/taxes", label: "Taxes" },
]

export default function App() {
  const session = useSession()

  if (session === undefined) return null // still checking, avoid a login-screen flash
  if (session === null) return <Login />

  return (
    <BrowserRouter>
      <DataProvider>
        <Shell />
      </DataProvider>
    </BrowserRouter>
  )
}

export function Shell() {
  const { data, error } = useData()
  const due = data ? dueCount(data.reminders) : 0
  const [menuOpen, setMenuOpen] = useState(false)
  const { pathname } = useLocation()
  const current = tabs.find((t) => t.to === pathname) ?? tabs[0]

  // Escape closes the menu (keyboard users, desktop).
  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false)
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [menuOpen])

  return (
    <div className="min-h-full text-ink">
      {/* Sticky top bar: page name on the left, menu button on the right. */}
      <header className="sticky top-0 z-30 border-b border-line bg-surface/80 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-2">
          <h1 className={`text-lg font-bold ${current.to === "/goal" ? "text-goal" : "text-ink"}`}>{current.label}</h1>
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            className="relative -mr-2 rounded-xl p-2.5 text-ink-soft active:bg-field"
          >
            {menuOpen ? <CloseIcon /> : <MenuIcon />}
            {/* Red dot when reminders are due, so you notice without opening the menu */}
            {!menuOpen && due > 0 && <span className="absolute top-2 right-2 h-2.5 w-2.5 rounded-full bg-expense ring-2 ring-surface" />}
          </button>
        </div>

        {menuOpen && (
          <nav className="mx-auto max-w-2xl px-3 pb-3">
            <ul className="overflow-hidden rounded-2xl border border-line bg-card">
              {tabs.map((t) => (
                <li key={t.to} className="border-b border-line last:border-b-0">
                  <NavLink
                    to={t.to}
                    end
                    onClick={() => setMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center justify-between px-4 py-3.5 text-base font-semibold ${
                        isActive ? (t.to === "/goal" ? "bg-goal-soft text-goal" : "bg-field text-accent") : "text-ink-soft"
                      }`
                    }
                  >
                    {t.label}
                    {t.to === "/reminders" && due > 0 && (
                      <span className="rounded-full bg-expense px-2 py-0.5 text-xs font-bold text-surface">{due}</span>
                    )}
                  </NavLink>
                </li>
              ))}
              <li>
                <button
                  type="button"
                  onClick={() => supabase.auth.signOut()}
                  className="w-full px-4 py-3.5 text-left text-sm text-faint"
                >
                  Sign out
                </button>
              </li>
            </ul>
          </nav>
        )}
      </header>

      {/* Tap outside the menu to close it */}
      {menuOpen && <button type="button" aria-label="Close menu" onClick={() => setMenuOpen(false)} className="fixed inset-0 z-20 bg-black/25" />}

      {/* max-w-2xl keeps it readable on a wide laptop screen; full width on a phone. */}
      <main className="mx-auto max-w-2xl p-4 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:p-6">
        {error && <p className="mb-4 rounded-lg bg-expense/10 p-3 text-sm text-expense">Database error: {error}</p>}
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/log" element={<Log />} />
          <Route path="/gas" element={<Gas />} />
          <Route path="/money" element={<Money />} />
          <Route path="/goal" element={<Goal />} />
          <Route path="/reminders" element={<Reminders />} />
          <Route path="/taxes" element={<Taxes />} />
          <Route path="/income" element={<Income />} />
        </Routes>
      </main>

      {/* The Log screen already has the forms, so the + button only shows elsewhere. */}
      {pathname !== "/log" && <QuickAdd />}
    </div>
  )
}

const quickKinds = [
  { kind: "shift", label: "Shift" },
  { kind: "expense", label: "Spent" },
  { kind: "gas", label: "Gas" },
  { kind: "transfer", label: "Transfer" },
  { kind: "payment", label: "Income" },
]

/** Floating + button, bottom right: tap it, pick what to log, and the form opens. */
function QuickAdd() {
  const [open, setOpen] = useState(false)
  return (
    <>
      {open && <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="fixed inset-0 z-40 bg-black/25" />}
      <div className="fixed right-4 bottom-[calc(1.25rem+env(safe-area-inset-bottom))] z-50 flex flex-col items-end gap-2">
        {open &&
          quickKinds.map((k) => (
            <Link
              key={k.kind}
              to={`/log?kind=${k.kind}`}
              onClick={() => setOpen(false)}
              className="rounded-full border border-line bg-card px-5 py-3 text-base font-semibold text-ink shadow-md"
            >
              {k.label}
            </Link>
          ))}
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-label={open ? "Close quick log" : "Quick log"}
          aria-expanded={open}
          className="flex h-14 w-14 items-center justify-center rounded-full bg-accent text-surface shadow-lg shadow-accent/30"
        >
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true" className={`transition-transform ${open ? "rotate-45" : ""}`}>
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
      </div>
    </>
  )
}

/** Three stacked lines (the "hamburger" menu icon). */
function MenuIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  )
}

function CloseIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  )
}
