import type { ReactNode } from "react"

// Small shared building blocks so every form looks and behaves the same.

export const inputClass =
  "mt-1 w-full rounded-xl border border-line bg-field px-3 py-2.5 text-base focus:border-accent focus:outline-none"

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="text-sm font-medium text-ink-soft">{label}</span>
      {children}
    </label>
  )
}

/**
 * A row of pill buttons for picking one option. Faster than a dropdown on a
 * phone. `<T extends string>` is a generic: the type of `value` and the type
 * of the options always match, whatever strings they are.
 */
export function Pills<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[]
  value: T
  onChange: (v: T) => void
}) {
  return (
    <div className="mt-1 flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={`rounded-full border px-3 py-1.5 text-sm ${
            value === o.value
              ? "border-accent bg-accent font-semibold text-surface"
              : "border-line bg-field text-ink-soft"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function SubmitButton({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={busy}
      className="w-full rounded-xl bg-accent py-3 text-base font-semibold text-surface disabled:opacity-60"
    >
      {busy ? "Saving..." : children}
    </button>
  )
}

/** A labeled number. Color comes from the caller; the label always says what it is. */
export function Stat({ label, value, color, sub, className = "" }: { label: string; value: string; color: string; sub?: string; className?: string }) {
  return (
    <div className={`min-w-0 rounded-3xl border border-line bg-card p-3 sm:p-4 ${className}`}>
      <p className="truncate text-[11px] font-semibold tracking-wide text-muted uppercase">{label}</p>
      <p className={`mt-1 truncate text-lg font-bold tabular-nums sm:text-2xl ${color}`}>{value}</p>
      {sub && <p className="mt-0.5 truncate text-xs text-muted">{sub}</p>}
    </div>
  )
}

export function Card({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="rounded-3xl border border-line bg-card p-5">
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 className="text-base font-semibold">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  )
}
