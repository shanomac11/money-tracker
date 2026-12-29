# Money Tracker

A personal finance and gig-income tracker, installable on iPhone (PWA). It tracks shifts (hourly and per-batch gigs like Instacart), spending, gas, transfers, bills, expected pay, reminders, a savings goal and tax-time numbers. It's built for the owner first; family (brother, girlfriend, Mom) get invited once it's general purpose (see ROADMAP.md).

## Stack
- React 19 + Vite 8 + TypeScript + Tailwind v4, react-router-dom 7, vite-plugin-pwa
- Supabase: Postgres, email/password auth, row level security. There's no custom server; the browser talks to Supabase directly.
- Vercel: every push to `main` deploys to https://money-tracker-hazel-theta.vercel.app

## Commands
- `npm install`: set up (needs `.env.local`, copied from `.env.example`)
- `npm run dev`: dev server at http://localhost:5173
- `npm run build`: type-check (tsc) and production build. Must pass.
- `npm run lint`: oxlint. Must be clean.
- http://localhost:5173/preview.html?path=/log: screens with sample data, no login. Use it for visual checks.
- There are no automated tests yet. "Test" means build + lint + docs/checklist.md.

## Start of session
1. Read ROADMAP.md.
2. Read the latest 3 entries in docs/memory.md.
3. docs/app.md explains features, code layout and data storage.

## Rules
- Never use real financial data in code, tests or docs. Use generic names ("Checking", "Credit card") and round made-up amounts.
- Never let one user see another user's data. Every table has `user_id default auth.uid()` plus an RLS "own rows" policy. Every new table gets both, plus grants.
- Never commit passwords, API keys or .env files. Only the Supabase publishable key goes in the frontend, never the secret / service_role key.
- Calculate money in whole cents (integers), not decimals. Convert to dollars only for display or CSV.
- Ask before adding packages, deleting files or changing how data is stored (any migration or column change).
- Run docs/checklist.md before calling anything done.

## Database changes
- Migrations live in `supabase/migrations/NNNN_name.sql`. The owner runs them by hand in the Supabase SQL Editor; Claude has no database access.
- A migration must be run BEFORE pushing code that depends on it. Write it, ask the owner to run it, wait for "done", then push.

## Working with the owner
- Answer planning questions with answers; don't slip in code changes or pushes nobody asked for.
- Use the Vercel CLI, not dashboard click-paths. After pushing, confirm the live bundle has the change.
- The installed iPhone app updates after a full close and reopen.

## End of session
1. Add or update today's entry at the top of docs/memory.md (Done, Decided, Problems, Next).
2. Update ROADMAP.md: check off what shipped, add what was decided.
