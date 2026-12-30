# How the app works

This file describes the app as the code stands today. README.md covers setup and deployment.

## Features, by screen

The ☰ button (top right) opens the menu. A red dot on it means a reminder is due. The round **+** button (bottom right, on every screen except Log) opens a quick list (Shift, Spent, Gas, Transfer, Got paid) that jumps to that form.

Look: a light theme in ivory white, chalk white and olive green. All colors are role tokens in the `@theme` block of `src/index.css`. The date/time input rules at the bottom of that file fix overlapping boxes on iPhone; keep them.

**Home** (`src/screens/Home.tsx`)
- "Available balance": cash + debit − credit card owed, with brokerage left out. Shows money still coming (expected payments) separately.
- A This week / Whole break switch for: Earned, Spent (and how much was gas), Profit after tax estimate and spending.
- **Not paid yet:** shifts and bonuses whose money hasn't arrived. Tick the ones a payout covers, then **Mark paid** records one payout (amount editable, into the account you pick), so the balance updates right away (`src/components/RecordPayout.tsx`).
- Earning vs spending bars, plus card payments (shown as not spending).
- **Day by day** chart. Tapping a day lists its shifts, each linking to its edit form.
- **Per batch** (per-job gigs): $/batch, $/stop, $/hr and $/hr after gas, for this period, all time and each day. Bonuses are shown apart so they don't skew the averages.
- **Where it went:** spending by category. A link to the goal.

**Log** (`src/screens/Log.tsx`)
- Five forms: Shift, Spent, Gas, Transfer, Income (Received or Pending). The Shift form lists only hourly and per-job sources that aren't archived.
- Shift form by job type:
  - **Hourly:** date, hours, "Drove from" (Waterbury / Hartford / N/A).
  - **Per job:** date, batches, stops, left home / got back times, pay, miles, and a live $/batch, $/stop, $/hr preview.
  - **Bonus:** for any job; date and amount only.
  - Every shift has notes. Paid status is set by recording a payout, not in the form.
- **Recent** (last 30 entries): Edit, Delete, Mark paid (opens the payout form) / Unpaid (deletes the payout after a warning), Mark received (pending payments).
- `/log?edit=<id>` opens any shift, spending, gas, transfer or income entry in its edit form. `/log?kind=gas` opens a specific form.

**Gas** (`src/screens/Gas.tsx`): gas spent this break, average $/gal, MPG and cost per mile from fill-ups that have gallons and odometer (estimated at 25 mpg and $3.00/gal until then). Also a Waterbury vs Hartford commute cost comparison with hardcoded miles, and the fill-up list (tap a fill-up to edit it).

**Income** (`src/screens/Income.tsx`)
- Income sources: add, edit, archive (keeps history) or delete (only if nothing is logged against it).
- Pay types:
  - **Salary:** take-home per check, schedule (weekly / every 2 weeks / 15th and last day / monthly), next payday, deposit account. Each payday is recorded automatically as a received payment (`src/lib/paychecks.ts`, run on every data load, safe with two devices open at once).
  - **Hourly:** rate and optional overtime.
  - **Per job:** pay typed in per outing.
  - **One-time:** logged under Log › Income.
- W-2 / 1099 per source. Pay type is locked once entries exist.

**Money** (`src/screens/Money.tsx`)
- Account balances ("Total capital").
- **Bills:** add, edit (name, amount, due date), delete, mark paid, undo.
- **Upcoming income:** each salary source's next paycheck ("Recorded on payday") plus pending payments logged by hand ("Mark received").
- **Check your balances:** pick Cash, Checking or the card, type what you counted or what the bank shows, and see the difference and what it likely means (compared only on screen, never saved).
- CSV backup of everything.

**Goal** (`src/screens/Goal.tsx`): break goal progress, where progress = take-home − gas. Shows days left, $/day needed, "N more 8-hr Amazon shifts", how the number adds up, and an editable goal amount.

**Reminders** (`src/screens/Reminders.tsx`): add with an optional date, grouped into Overdue / Today / Coming up / Anytime. Mark done, edit (text and date, or remove the date), delete.

**Taxes** (`src/screens/Taxes.tsx`)
- **Tax time** (per year, 1099 jobs only): gross pay, bonuses, outings, batches/stops, time out, miles, and gas bought.
- Lists outings missing miles, each with an Add miles link. Tax CSV download.

**Login** (`src/screens/Login.tsx`): email and password. There's no sign-up or password reset in the app; users are added in Supabase.

## How the code is organized

```
src/
  main.tsx              entry point
  App.tsx               login gate, header + ☰ menu, routes
  types.ts              TypeScript shape of every table (money fields are cents)
  screens/              one file per screen (see above)
  components/ui.tsx     Card, Stat, Field, Pills, SubmitButton, inputClass
  lib/
    supabase.ts         the Supabase client (reads VITE_ env vars)
    useSession.ts       who is logged in
    DataProvider.tsx    loads ALL of the user's tables once; reload() after every write
    useData.ts          useData() hook + AppData type
    paychecks.ts        salary paydays: nextPayday, upcomingPaydays, recordDuePaychecks
    money.ts            all money math: payByShift (overtime), summarize, batchStats,
                        gasCostPerMile, mpgHistory, balances, formatting, parseDollars
    dates.ts            today(), hoursBetween, formatTime, formatHours
    settings.ts         DEFAULT_SETTINGS used until the settings row loads
    reminders.ts        dueCount for the menu badge
  dev/preview.tsx       sample data for preview.html (no login, no Supabase)
supabase/migrations/    0001–0010, run by hand in the Supabase SQL Editor
supabase/seed/          git-ignored; personal starting balances stay local only
public/                 icons; vercel.json routes every path to index.html
```

Screens never query the database for reads. They read from `useData()`, which loads every table once. Writes go straight to Supabase (`supabase.from(table).insert/update/delete`) and then call `reload()`.

## How and where data is stored

- **Where:** Supabase Postgres (hosted). Nothing is stored on the phone except the login session (in localStorage) and the app's own files (service worker cache). Data always loads fresh from Supabase, so it survives a refresh and is the same on every device.
- **Tables:** `accounts`, `gigs`, `shifts`, `payments`, `expenses`, `transfers`, `bills`, `balance_checks` (exists but isn't used by the app yet), `settings` (one row per user), `reminders`. README.md has the ER diagram.
- **Money:** integer cents in every money column ($12.34 = 1234). `parseDollars` converts typed input to cents. `formatCents` converts back for display.
- **Non-money decimals:** `hours numeric(4,2)`, `miles numeric(6,1)`, `gallons numeric(6,3)`, `tax_rate numeric(4,3)`. Gas cost per mile is computed as a dollar float and rounded to cents where it's used.
- **Privacy:**
  - Every table has `user_id default auth.uid()` and an RLS policy "own rows" (`user_id = auth.uid()` for read and write).
  - Logged-in users get table grants (0002); anonymous visitors get nothing.
  - The publishable key in the browser is public by design; RLS is the protection.
- **Same-user references (0009):** every reference (shift → source, payment/expense → account, transfer → both accounts, salary → deposit account) is a composite foreign key on `(id, user_id)`, so nothing can point at another user's rows.
- **Earned:** shift pay (before tax) plus received payments from salary and one-time sources (already take-home). Paychecks from hourly and per-job sources aren't added, because their shifts already count.
- **Computed, not stored:** hourly pay and overtime (`payByShift`), the tax estimate (W-2 jobs only), balances, and all stats. They're recalculated from rows on every load.
- **Backups:** the CSV export on the Money tab, plus Supabase's own. No scheduled backup yet.
