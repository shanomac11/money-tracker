import { useState, type FormEvent } from "react"
import { supabase } from "../lib/supabase"
import { useData } from "../lib/useData"
import { today } from "../lib/dates"
import { daysBetween, shortDate } from "../lib/money"
import { Card, inputClass } from "../components/ui"
import type { Reminder } from "../types"

export default function Reminders() {
  const { data, reload } = useData()
  const [title, setTitle] = useState("")
  const [due, setDue] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!data) return <p className="text-faint">Loading...</p>

  const t = today()
  const open = data.reminders.filter((r) => !r.done)
  const done = data.reminders.filter((r) => r.done)

  // Group open reminders so the urgent ones are on top.
  const overdue = open.filter((r) => r.due_date && r.due_date < t)
  const dueToday = open.filter((r) => r.due_date === t)
  const upcoming = open
    .filter((r) => r.due_date && r.due_date > t)
    .sort((a, b) => a.due_date!.localeCompare(b.due_date!))
  const someday = open.filter((r) => !r.due_date)

  async function add(e: FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    setBusy(true)
    setError(null)
    const { error } = await supabase.from("reminders").insert({ title: title.trim(), due_date: due || null })
    setBusy(false)
    if (error) return setError(error.message)
    setTitle("")
    setDue("")
    await reload()
  }

  async function toggle(r: Reminder) {
    const { error } = await supabase.from("reminders").update({ done: !r.done }).eq("id", r.id)
    if (error) alert(error.message)
    await reload()
  }

  async function remove(r: Reminder) {
    if (!confirm(`Delete "${r.title}"?`)) return
    const { error } = await supabase.from("reminders").delete().eq("id", r.id)
    if (error) alert(error.message)
    await reload()
  }

  return (
    <div className="space-y-5">
      <form onSubmit={add} className="space-y-3 rounded-3xl border border-line bg-card p-5">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Remind me to..."
          className={`${inputClass} mt-0 text-lg`}
        />
        <div className="flex gap-3">
          <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className={`${inputClass} mt-0`} aria-label="Due date (optional)" />
          <button disabled={busy} className="shrink-0 rounded-xl bg-accent px-5 font-semibold text-surface disabled:opacity-60">
            {busy ? "..." : "Add"}
          </button>
        </div>
        <p className="text-xs text-muted">Date is optional.</p>
        {error && <p className="rounded-lg bg-expense/10 p-3 text-sm text-expense">{error}</p>}
      </form>

      {open.length === 0 && <p className="text-center text-muted">All clear. Nothing to remember.</p>}

      <Group title="Overdue" items={overdue} tone="text-expense" onToggle={toggle} onDelete={remove} />
      <Group title="Today" items={dueToday} tone="text-goal" onToggle={toggle} onDelete={remove} />
      <Group title="Coming up" items={upcoming} tone="text-ink" onToggle={toggle} onDelete={remove} />
      <Group title="Anytime" items={someday} tone="text-ink" onToggle={toggle} onDelete={remove} />

      {done.length > 0 && (
        <details className="rounded-3xl border border-line bg-card p-5">
          <summary className="cursor-pointer text-sm text-muted">{done.length} done</summary>
          <ul className="mt-3 space-y-1">
            {done.map((r) => (
              <Item key={r.id} r={r} onToggle={toggle} onDelete={remove} />
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}

type Handlers = { onToggle: (r: Reminder) => void; onDelete: (r: Reminder) => void }

function Group({ title, items, tone, ...handlers }: { title: string; items: Reminder[]; tone: string } & Handlers) {
  if (items.length === 0) return null
  return (
    <Card title={title} right={<span className={`text-sm font-semibold ${tone}`}>{items.length}</span>}>
      <ul className="-my-1 space-y-1">
        {items.map((r) => (
          <Item key={r.id} r={r} {...handlers} />
        ))}
      </ul>
    </Card>
  )
}

function Item({ r, onToggle, onDelete }: { r: Reminder } & Handlers) {
  const { reload } = useData()
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(r.title)
  const [due, setDue] = useState(r.due_date ?? "")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const t = today()

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!title.trim()) return setError("Enter what to remember.")
    setBusy(true)
    const { error } = await supabase.from("reminders").update({ title: title.trim(), due_date: due || null }).eq("id", r.id)
    setBusy(false)
    if (error) return setError(error.message)
    setError(null)
    setEditing(false)
    await reload()
  }

  if (editing) {
    return (
      <li className="py-1.5">
        <form onSubmit={save} className="space-y-2 rounded-2xl border border-accent bg-field/50 p-3">
          <input value={title} onChange={(e) => setTitle(e.target.value)} className={`${inputClass} mt-0`} aria-label="Reminder" />
          <div className="flex gap-2">
            <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className={`${inputClass} mt-0`} aria-label="Due date (optional)" />
            {due && (
              <button type="button" onClick={() => setDue("")} className="shrink-0 px-2 text-sm text-muted">
                No date
              </button>
            )}
          </div>
          {error && <p className="rounded-lg bg-expense/10 p-2 text-sm text-expense">{error}</p>}
          <div className="flex items-center gap-3">
            <button disabled={busy} className="flex-1 rounded-xl bg-accent py-2.5 font-semibold text-surface disabled:opacity-60">
              {busy ? "Saving..." : "Save"}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(false)
                setTitle(r.title)
                setDue(r.due_date ?? "")
                setError(null)
              }}
              className="px-2 text-sm text-muted"
            >
              Cancel
            </button>
          </div>
        </form>
      </li>
    )
  }

  let when = ""
  if (r.due_date) {
    const days = daysBetween(t, r.due_date)
    when = days < 0 ? `${-days}d overdue` : days === 0 ? "Today" : days === 1 ? "Tomorrow" : `${shortDate(r.due_date)}, in ${days} days`
  }
  return (
    <li className="flex items-center gap-3 py-1.5">
      {/* Big round checkbox: easy to hit with a thumb */}
      <button
        onClick={() => onToggle(r)}
        aria-label={r.done ? "Mark not done" : "Mark done"}
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 ${
          r.done ? "border-accent bg-accent text-surface" : "border-line hover:border-accent"
        }`}
      >
        {r.done && "✓"}
      </button>
      <div className="min-w-0 flex-1">
        <p className={`truncate ${r.done ? "text-faint line-through" : ""}`}>{r.title}</p>
        {when && !r.done && <p className={`text-xs ${when.includes("overdue") ? "text-expense" : "text-muted"}`}>{when}</p>}
      </div>
      <button onClick={() => setEditing(true)} className="py-1 text-xs font-medium text-accent">
        Edit
      </button>
      <button onClick={() => onDelete(r)} className="py-1 text-xs text-faint hover:text-expense">
        Delete
      </button>
    </li>
  )
}
