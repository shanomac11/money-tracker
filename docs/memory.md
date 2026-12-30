# Memory

A daily log, newest first. Each day gets 4 to 5 lines: Done, Decided, Problems, Next.
Entries before Dec 27 come from the original commit history, which was squashed into one commit on Dec 27. The full history is in a local backup (`~/money-tracker-history-backup.bundle`), not on GitHub.

## 2026-12-30
- **Done:** "Actually yours" renamed to "Available balance". Marking shifts paid now records a payout (amount and account) so the balance updates right away; one payout can cover several shifts; deleting it makes them unpaid (0010, run). Old paid flags were reset.
- **Decided:** Paid status always comes with real money; the Paid toggle was removed from the Shift form.
- **Problems:** "Paid" used to be a label only, so balances didn't move. Recording payouts hasn't been tested on the live database yet.
- **Next:** Owner records past payouts and checks the balance, then the demo account test, then a simpler Home.

## 2026-12-29
- **Done:** Gas fill-ups can be edited from the Gas tab (tap a fill-up). The balance check on the Money tab now covers cash too (account pills, "Cash you counted"). Any entry can be opened in its edit form with `/log?edit=<id>`, not just shifts.
- **Decided:** A demo account (owner's Gmail with +demo, created in Supabase) will be used to test what a new user sees.
- **Problems:** A new account starts empty (no accounts, no settings row) until the Phase 3 setup screen exists; starter SQL was given for the demo account.
- **Next:** Owner creates the demo account. Phase 2's last push: a simpler Home.

## 2026-12-28
- **Done:** Phase 2 started: removed "gas until payday"; migration 0009 (salary / one-time pay types, salary schedule, archive, same-user foreign keys) run; Income page; salary paychecks record themselves on payday; "Expected / It landed / Got paid" became "Pending / Mark received / Income"; salary and one-time income count in Earned. Earlier: added CLAUDE.md and the docs/ folder (memory.md, app.md, checklist.md); rebuilt this log from git history. Phase 1 finished: floating "+" quick-log button, edit for bills and reminders, new ivory / chalk / olive light theme.
- **Decided:** The iPhone date/time input CSS in src/index.css is confirmed working; keep it. The owner has used the iPhone app enough to call it tested. New icon: an embroidered $ patch (olive ring, ivory center, charcoal $), drawn as SVG and inspired by the owner's picture. Earned money stays green (olive green). No automated tests yet, so "test" means build + lint + docs/checklist.md. Salary paychecks record automatically (direct deposit) instead of asking for confirmation; the wording is now Pending / Received / Mark received.
- **Problems:** Owner confirmed none of the sample numbers are real. A new user still gets an empty app (Phase 3 setup screen).
- **Next:** Phase 2, last push: a simpler Home (money in, money out, what's left, upcoming paychecks and bills).

## 2026-12-27
- **Done:** Taxes page: W-2 vs 1099 per job, tax estimate only on W-2 pay, yearly Tax time summary with CSV and an outings-missing-miles list (0008). Swapped sample data and examples to generic names and amounts. Squashed git history to one commit and made the repo public.
- **Decided:** Instacart pay shows in full; the owner handles taxes outside the app. Miles = the Instacart app's distance plus the drive home. Odometer fields were built, then dropped before pushing (0009 never run). Not worth deleting and recreating the GitHub repo to clear cached old commits. The friend joins as a tester only after Phase 3.
- **Problems:** GitHub still serves old commits by exact ID after a force-push; judged very low risk since they held only bank names and example amounts.
- **Next:** Set up the docs/memory system. Finish Phase 1.

## 2026-12-26
- **Done:** Promo bonuses (for example $75 for 8/8 batches covering earlier days) logged as their own shift entry, with amount only (0007). They show in Earned, Not paid yet and Per batch ("with bonuses"), but are left out of $/batch.
- **Decided:** A bonus is a shift row with `bonus = true` instead of a new table, so edit, paid status and totals work without extra code. It works for any job.
- **Problems:** None beyond Dec 25's open items.
- **Next:** Taxes (W-2 vs 1099) and mileage records for tax time.

## 2026-12-25
- **Done:** Instacart/Shipt shifts got batches and stops, left home / got back times, miles, and a Per batch card with $/batch, $/stop, $/hr and after gas (0005). Every Log entry can be edited, and shifts open from Home. Paid / not paid yet on shifts (0006). Deployed to Vercel. Installable iPhone PWA. ☰ menu replaced the tab row. README rewritten with an ER diagram. Roadmap rewritten.
- **Decided:** "Drove from" is for Amazon only. The app becomes general purpose: each person sets up their own private income sources and pay types, features are optional, and niche screens like "gas until payday" are cut from the defaults. Family invites start in mid-January after a Phase 1–5 plan.
- **Problems:** The Vercel web dashboard kept sending the import to the clone page and created no production deploy; fixed with the Vercel CLI. Date/Hours boxes overlapped on iPhone Safari; a CSS fix shipped but isn't confirmed on the phone. The installed app only updates after a full close and reopen.
- **Next:** Phase 1 phone polish: confirm the overlap fix, a "+" quick-log button, editing for bills and reminders.

## 2026-12-23
- **Done:** Reminders tab with a due-today badge (0003). Per-order gigs (Instacart/Shipt) log an order count instead of hours, and Home shows average pay per order by day, period and all time (0004).
- **Decided:** Hours became optional, so every shift needs hours or orders. Added an automatic salary feature to the roadmap.
- **Problems:** None recorded.
- **Next:** Richer Instacart logging and getting the app online.

## 2026-12-22
- **Done:** v1: Home dashboard, Log, Gas, Money and Goal screens. React + Vite + TypeScript + Tailwind, Supabase with row level security (0001, 0002). Dark green theme. First roadmap (subscriptions, iPhone, family users).
- **Decided:** Money is stored as integer cents. Every table has `user_id` and an "own rows" RLS policy. No custom server: the browser talks to Supabase directly with the publishable key.
- **Problems:** None recorded.
- **Next:** Reminders, and tracking per-order gigs.
