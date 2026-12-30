# Money Tracker

Track what you make, what you spend, and what you actually keep. Built for gig work over winter break (Amazon DSP, Instacart, Shipt), with bills, gas/MPG tracking, reminders and a savings goal.

**Stack:** React 19 + Vite 8 + TypeScript + Tailwind CSS v4 on the frontend; Supabase (Postgres, email/password auth, row level security) as the backend. There is no custom server: the browser talks to Supabase directly, and RLS keeps each user's rows private.

---

## Contents

- [Current status](#current-status)
- [Prerequisites](#prerequisites)
- [Setup](#setup)
- [Running the app](#running-the-app)
- [Scripts](#scripts)
- [Project structure](#project-structure)
- [Data model (ER diagram)](#data-model-er-diagram)
- [Conventions](#conventions)
- [Security model](#security-model)
- [Deploying](#deploying)
- [Troubleshooting](#troubleshooting)
- [Roadmap](#roadmap)

---

## Current status

As of Dec 24, 2026:

| Area | State |
| --- | --- |
| Screens | Home, Log, Gas, Money, Goal, Reminders (all working) |
| Auth | Email/password via Supabase. Public sign-up should stay off; add users by invite. |
| Database | 6 migrations in `supabase/migrations/`, run by hand in the Supabase SQL Editor |
| Hosting | Live on Vercel, installable on iPhone as a PWA (see [Deploying](#deploying)) |
| Tests | None yet. `npm run build` (type check) and `npm run lint` are the checks. |

Features: shifts with 1.5x overtime past 40 hrs/week; Instacart/Shipt logging by batches and stops with leave/return times and miles, showing $/batch, $/stop, $/hr and $/hr after gas; expenses by payment method (cash/debit/credit), transfers that don't double count card payoffs, gas fill-ups with MPG and cost per mile, commute cost comparison, bills with due dates, expected vs received pay, total capital, CSV export, goal progress bar, reminders with a due-today badge.

---

## Prerequisites

- **Node.js 20.19+ or 22.12+** (Vite 8 requirement). Developed on Node 22.
- **npm** (comes with Node)
- A **Supabase** project (the free tier is fine): https://supabase.com

---

## Setup

### 1. Install dependencies

```bash
git clone <repo-url> money-tracker
cd money-tracker
npm install
```

### 2. Create the database

In the Supabase dashboard open **SQL Editor > New query**, then paste and run each file in `supabase/migrations/` **in order**, once each:

| File | What it does |
| --- | --- |
| `0001_init.sql` | All core tables, checks, indexes, and an RLS "own rows" policy on each table |
| `0002_grants.sql` | Grants the `authenticated` role access to the tables (RLS still limits rows) |
| `0003_reminders.sql` | `reminders` table with RLS and grants |
| `0004_shift_orders.sql` | Adds `shifts.orders`, makes `hours` optional, requires hours or orders |
| `0005_batches_stops_times.sql` | Renames `orders` to `batches`; adds `stops`, `start_time`, `end_time`, `miles` for Instacart/Shipt |
| `0006_shift_paid.sql` | Adds `shifts.paid` (paid / not paid yet toggle) |
| `0007_shift_bonus.sql` | Adds `shifts.bonus` for promo bonuses (amount only, no hours/batches) |
| `0008_gig_taxes_withheld.sql` | Adds `gigs.taxes_withheld` (W-2 vs 1099); sets hourly jobs to W-2 |
| `0009_income_sources.sql` | Income source pay types (salary, hourly, per job, one-time), salary schedule fields, archive; same-user foreign keys on every reference |
| `0010_shift_payouts.sql` | `shifts.payment_id`: marking shifts paid records one payout into an account; deleting the payout makes them unpaid; resets old paid flags |

> If logging an Instacart/Shipt shift fails with a column error, `0004` or `0005` hasn't been run yet.

### 3. Configure auth

In **Authentication > Providers**, keep **Email** enabled. In **Authentication > Sign In / Providers**, turn **Allow new users to sign up** off, then add people with **Authentication > Users > Invite user** (or *Add user* with a password).

### 4. Seed starting data

There's no onboarding screen yet, so each new user needs starting rows. Log in once (so the user exists), then run SQL like this in the SQL Editor, replacing the UUID with the user's id from **Authentication > Users**:

```sql
-- The SQL Editor runs as the postgres role (no auth.uid()), so set user_id explicitly.
insert into settings (user_id, goal, break_start, break_end)
values ('<uid>', 200000, '2026-12-20', '2027-01-25');   -- goal is in cents: $2,000

insert into accounts (user_id, name, kind, opening_balance, opening_date) values
  ('<uid>', 'Cash',      'cash',      10000,  '2026-12-22'),
  ('<uid>', 'Checking',  'debit',     100000, '2026-12-22'),
  ('<uid>', 'Credit card', 'credit',  50000,  '2026-12-22'),  -- credit = amount owed
  ('<uid>', 'Brokerage', 'brokerage', 100000, '2026-12-22');

insert into gigs (user_id, name, pay_type, hourly_rate, overtime_eligible) values
  ('<uid>', 'Amazon DSP', 'hourly',  2300, true),   -- $23.00/hr
  ('<uid>', 'Instacart',  'per_job', null, false);
```


### 5. Environment variables

```bash
cp .env.example .env.local
```

Fill in from **Supabase > Project Settings > API Keys**:

```
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Only the **publishable** key goes here. Never put the secret / `service_role` key in this project: anything prefixed `VITE_` is shipped to the browser. `.env.local` is git-ignored.

---

## Running the app

```bash
npm run dev
```

| URL | What |
| --- | --- |
| http://localhost:5173 | The app (log in with your Supabase user) |
| http://localhost:5173/preview.html?path=/goal | Sample-data preview, no login or Supabase needed. Change `path` to `/`, `/log`, `/gas`, `/money`, `/reminders`. |

**On your phone (same Wi-Fi):** the dev server listens on the network (`server.host: true` in `vite.config.ts`). Open the `Network:` URL Vite prints, e.g. `http://192.168.x.x:5173`.

**On your phone (anywhere):** a temporary Cloudflare tunnel is allowed in `vite.config.ts`:

```bash
npx cloudflared tunnel --url http://localhost:5173
```

---

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server with hot reload on port 5173 |
| `npm run build` | Type check (`tsc -b`) then production build to `dist/` |
| `npm run preview` | Serve the built `dist/` locally to test the production build |
| `npm run lint` | Lint with oxlint (config in `.oxlintrc.json`) |

---

## Project structure

```
money-tracker/
├── index.html               # App entry
├── preview.html             # Dev-only sample-data entry (not in the build)
├── vite.config.ts           # React + Tailwind plugins, LAN/tunnel dev server
├── .env.example             # Template for .env.local
├── ROADMAP.md               # Plans and progress
├── supabase/
│   └── migrations/          # Numbered SQL files, run in order
└── src/
    ├── main.tsx             # Mounts <App />
    ├── App.tsx              # Session gate (Login vs app), tab bar, routes
    ├── index.css            # Tailwind v4 theme (dark green, color tokens)
    ├── types.ts             # TypeScript shape of every table row
    ├── components/
    │   └── ui.tsx           # Shared UI pieces (cards, inputs, buttons)
    ├── screens/
    │   ├── Login.tsx        # Email/password sign in
    │   ├── Home.tsx         # Dashboard: earned / spent / profit, day by day, per order
    │   ├── Log.tsx          # Log shifts, payments, expenses, transfers
    │   ├── Gas.tsx          # Fill-ups, MPG, cost per mile, commute costs
    │   ├── Money.tsx        # Capital, gas-until-payday, bills, money coming, bank check
    │   ├── Goal.tsx         # Goal progress and how it adds up
    │   └── Reminders.tsx    # Overdue / Today / Coming up / Anytime
    ├── lib/
    │   ├── supabase.ts      # Supabase client (reads VITE_ env vars)
    │   ├── useSession.ts    # Auth session hook
    │   ├── DataProvider.tsx # Loads all tables once, shares via React Context
    │   ├── useData.ts       # Context + useData() hook, AppData type
    │   ├── money.ts         # Cents formatting, pay/overtime/balance math
    │   ├── dates.ts         # Date helpers (ISO strings, weeks)
    │   ├── reminders.ts     # Grouping and due-count logic
    │   └── settings.ts      # Default settings until the row loads
    └── dev/
        └── preview.tsx      # Sample data for preview.html
```

**Data flow:** `App` checks the session → `DataProvider` fetches every table in parallel (a few hundred rows, so one load is simpler than per-screen queries) → screens read with `useData()` and write straight to Supabase, then call `reload()`.

---

## Data model (ER diagram)

Every table belongs to one Supabase auth user. `user_id` defaults to `auth.uid()`, so the frontend never sends it.

```mermaid
erDiagram
    AUTH_USERS ||--o| SETTINGS : "has"
    AUTH_USERS ||--o{ ACCOUNTS : "owns"
    AUTH_USERS ||--o{ GIGS : "owns"
    AUTH_USERS ||--o{ SHIFTS : "owns"
    AUTH_USERS ||--o{ PAYMENTS : "owns"
    AUTH_USERS ||--o{ EXPENSES : "owns"
    AUTH_USERS ||--o{ TRANSFERS : "owns"
    AUTH_USERS ||--o{ BILLS : "owns"
    AUTH_USERS ||--o{ BALANCE_CHECKS : "owns"
    AUTH_USERS ||--o{ REMINDERS : "owns"

    GIGS ||--o{ SHIFTS : "worked as"
    GIGS |o--o{ PAYMENTS : "pays out"
    ACCOUNTS ||--o{ PAYMENTS : "lands in"
    ACCOUNTS ||--o{ EXPENSES : "paid with"
    ACCOUNTS ||--o{ TRANSFERS : "from"
    ACCOUNTS ||--o{ TRANSFERS : "to"
    ACCOUNTS ||--o{ BALANCE_CHECKS : "checked"

    AUTH_USERS {
        uuid id PK
        text email
    }
    SETTINGS {
        uuid user_id PK,FK
        int goal "cents, default 200000"
        numeric tax_rate "default 0.15"
        date break_start
        date break_end
    }
    ACCOUNTS {
        uuid id PK
        uuid user_id FK
        text name
        text kind "cash | debit | credit | brokerage"
        int opening_balance "cents, owed if credit"
        date opening_date
        timestamptz created_at
    }
    GIGS {
        uuid id PK
        uuid user_id FK
        text name
        text pay_type "hourly | per_job"
        int hourly_rate "cents, hourly only"
        bool overtime_eligible
        timestamptz created_at
    }
    SHIFTS {
        uuid id PK
        uuid user_id FK
        uuid gig_id FK "restrict"
        date date
        numeric hours "hourly; per_job = end - start"
        int batches "per_job, hours or batches required"
        int stops "per_job, at least batches"
        time start_time "per_job, left home"
        time end_time "per_job, got back"
        numeric miles "per_job, optional"
        int manual_pay "cents, per_job"
        text commute_from "hourly only: waterbury | hartford"
        bool paid "money arrived? status only"
        text notes
        timestamptz created_at
    }
    PAYMENTS {
        uuid id PK
        uuid user_id FK
        uuid gig_id FK "nullable, restrict"
        uuid account_id FK "restrict"
        text label
        int amount "cents"
        text status "expected | received"
        date expected_date
        date received_date "required if received"
        timestamptz created_at
    }
    EXPENSES {
        uuid id PK
        uuid user_id FK
        uuid account_id FK "restrict"
        date date
        int amount "cents"
        text category "gas | food | car | work_gear | fun | bills | other"
        text place
        text notes
        numeric gallons "gas only"
        int odometer "gas only"
        timestamptz created_at
    }
    TRANSFERS {
        uuid id PK
        uuid user_id FK
        uuid from_account_id FK "restrict"
        uuid to_account_id FK "restrict, differs from from"
        date date
        int amount "cents"
        text notes
        timestamptz created_at
    }
    BILLS {
        uuid id PK
        uuid user_id FK
        text name
        int amount "cents"
        date due_date
        bool paid
        timestamptz created_at
    }
    BALANCE_CHECKS {
        uuid id PK
        uuid user_id FK
        uuid account_id FK "cascade"
        date date
        int actual_balance "cents, can be negative"
        timestamptz created_at
    }
    REMINDERS {
        uuid id PK
        uuid user_id FK
        text title
        date due_date "nullable"
        bool done
        timestamptz created_at
    }
```

**Delete rules:** deleting an auth user cascades to all of their rows. A gig or account that still has shifts, payments, expenses or transfers can't be deleted (`on delete restrict`), which protects history. Deleting an account removes its balance checks.

**Key rules enforced in the database:**

- Hourly gigs must have `hourly_rate`; per-job gigs must not.
- A shift needs `hours` or `batches` (or both). Stops can't be fewer than batches.
- `start_time` and `end_time` are set together. An end time before the start means you got back after midnight.
- A `received` payment needs `received_date`. Only received payments count toward balances.
- `gallons` / `odometer` only on `gas` expenses.
- A transfer's from and to accounts must differ. Transfers are not spending (e.g. paying off a card is checking → credit).

---

## Conventions

- **Money is integer cents** everywhere (`$12.34` = `1234`), in the database and in TypeScript (`Cents` type). Convert to dollars only for display (`src/lib/money.ts`).
- **Dates are ISO strings** (`"2026-12-24"`), Postgres `date` columns.
- **Credit account balances are what you owe**, stored as a positive number.
- **Schema changes** go in a new numbered file in `supabase/migrations/`, and `src/types.ts` is updated to match.

---

## Security model

Two layers, both must allow access:

1. **GRANT** (`0002_grants.sql`): the `authenticated` role may use the tables. The `anon` role (not logged in) gets nothing.
2. **Row level security** (`0001`, `0003`): every table has an `own rows` policy, `user_id = auth.uid()`, for reads and writes.

The publishable key is public by design; RLS is what protects the data. As the Supabase project owner you can still see all rows from the dashboard.

---

## Deploying

**Live at https://money-tracker-hazel-theta.vercel.app**, hosted on Vercel (Hobby, free). Vercel serves the built files from its servers 24/7, so your laptop doesn't need to be on. Supabase hosts the data.

**How updates go live** (either one):

- `git push` to `main`: Vercel is linked to the GitHub repo and rebuilds automatically (~1 minute). Pull requests get their own preview URL.
- `npx vercel --prod` from the project folder: deploys straight from your laptop (needs `npx vercel login` once).

**Vercel setup, for reference:** project `shanomac/money-tracker`, framework Vite, env vars `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` set for production, preview and development (`npx vercel env ls`). `vercel.json` rewrites every path to `index.html` so routes like `/gas` work. In Supabase > Authentication > URL Configuration, the Site URL should be the Vercel URL (needed for invite and password-reset emails).

### Install on iPhone (PWA)

The app is a Progressive Web App (`vite-plugin-pwa`): a web manifest, icons, and a service worker that caches the app's own files. Your data is never cached; it always comes from Supabase.

1. Open the live URL in **Safari** and log in.
2. Tap **Share** (square with an up arrow) > **Add to Home Screen** > **Add**.
3. Open it from the home screen icon: it runs full-screen with no Safari bars.

New deploys load the next time you open the app (close it fully and reopen if you don't see a change). Icons are generated from `public/icon.svg` with `npx pwa-assets-generator` (config in `pwa-assets.config.ts`).

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `Missing Supabase env vars` on load | `.env.local` is missing or empty. Copy `.env.example` and fill it in, then restart `npm run dev`. |
| `permission denied for table ...` | `0002_grants.sql` (or the grant at the end of `0003`) wasn't run. |
| Rows don't show up but no error | RLS is filtering them: the rows' `user_id` isn't the logged-in user (common after a hand-written seed). |
| `column "batches" does not exist` (or `orders`) | Run `0004_shift_orders.sql`, then `0005_batches_stops_times.sql`. |
| Supabase requests fail after a quiet week | Free-tier projects pause after ~7 days idle. Restore it from the Supabase dashboard. |
| Phone can't reach the dev server | Same Wi-Fi required for the `Network:` URL; otherwise use the Cloudflare tunnel. Check the Mac firewall. |

---

## Roadmap

See [ROADMAP.md](ROADMAP.md) for what's next: Vercel + PWA, subscriptions tab, editing entries, onboarding for family members, backups, and automatic salary.
