# Money Tracker Roadmap

Plans in priority order. Check items off as they ship.

**Live:** https://money-tracker-hazel-theta.vercel.app (installable on iPhone).
**Goal:** polish it for me first, then open it to family (brother, girlfriend, Mom) in mid-January 2027.

---

## Direction (decided Dec 25)

The app started out built around my income (Amazon DSP, Instacart, Shipt, a Waterbury/Hartford commute). For other people it has to be **general purpose**:

- **Everyone sets up their own income sources**, as many as they have, each with its own pay type. Example: Mom is an accountant paid **bi-weekly**, and also a part-time **nanny** paid **hourly or in one-time payments**.
- **Each person's setup and data are private** to them (row level security already makes sure of this).
- **Features are optional per person.** Anyone *can* log gas, but gas tracking, gig stats, the goal, subscriptions and reminders can each be turned on or off.
- **Cut niche features** like "can I afford gas until payday?" from the default screens. They aren't very useful even to me.

---

## Done so far

- [x] React + Vite + TypeScript + Tailwind, Supabase (Postgres + auth + RLS), email/password login
- [x] Tabs: Home, Log, Gas, Money, Goal, Reminders (badge when something is due)
- [x] Shifts with 1.5x overtime past 40 hrs/week
- [x] Instacart/Shipt: batches + stops, left home / got back times, miles, $/batch, $/stop, $/hr and $/hr after gas (Dec 25)
- [x] Expenses by payment method (cash / debit / credit), transfers (card payoffs not double counted)
- [x] Gas fill-ups with gallons + odometer, MPG, cost per mile
- [x] Bills with due dates, expected vs received pay
- [x] Total capital (brokerage shown separately), bank balance check, CSV export, goal progress bar
- [x] Edit any entry (Log screen, or tap a shift on Home) (Dec 25)
- [x] Paid / not paid yet on shifts, "Not paid yet" card on Home (Dec 25)
- [x] Deployed on Vercel; installable iPhone app (PWA) with icon and full-screen mode (Dec 25)
- [x] README with setup guide and ER diagram (Dec 25)
- [x] Promo bonuses (e.g. $75 for 8/8 batches) logged as their own entry, kept out of $/batch (Dec 26)
- [x] Taxes page: W-2 vs 1099 per job, tax estimate only on W-2 pay, yearly Tax time summary + CSV, list of outings missing miles (Dec 27)
- [x] Repo made public with a single clean commit, generic sample data (Dec 27)
- [x] CLAUDE.md + docs/ (memory log, app overview, pre-release checklist) (Dec 28)

---

## Phase 1: Phone polish, for me (Dec 26–28)

- [x] Date and Hours boxes overlap on iPhone: fixed, confirmed on the phone (Dec 28)
- [x] ☰ menu button instead of six tabs across the top (Dec 25)
- [x] Always-visible "+" button for fast logging (Dec 28)
- [x] Edit for bills and reminders (Dec 28)
- [x] Test on iPhone: safe areas, keyboard covering inputs, tap targets (Dec 28, used it daily)
- [x] Fixes from my screenshots
- [x] New look: ivory white, chalk white and olive green (Dec 28)
- [x] New app icon: embroidered $ patch, drawn as SVG from the owner's reference picture (Dec 28)

## Phase 2: Income sources for everyone (Dec 29 – Jan 4)

The core rework. "Gigs" become **income sources** that each person creates and manages themselves.

- [ ] **Income sources screen:** add, edit and archive your own sources (archiving keeps their history)
- [ ] **Pay types**, chosen per source:
  - **Salary / fixed paycheck:** take-home per check, schedule (weekly / bi-weekly / semi-monthly / monthly), next payday, deposit account
  - **Hourly:** rate, optional 1.5x overtime past 40 hrs/week
  - **Per job / gig:** log what each outing paid; optional batches, stops, times and miles
  - **One-time / irregular:** log an amount whenever it comes in (nanny paystub, gift, refund)
- [ ] **Salary paychecks appear by themselves** as "expected" on each payday; one tap for "it landed" (adjust the amount if a bonus or overtime changed it)
- [x] Per source: taxes withheld already (W-2) or paid in full (1099), so the tax estimate only applies where it should (Dec 27, on the Taxes page; optional "set aside %" for 1099 not built)
- [ ] Move my current gigs (Amazon, Instacart, Shipt, DataAnnotation) into the new setup without losing any history
- [ ] **Simpler Home:** money in, money out, what's left, plus upcoming paychecks and bills
- [ ] Remove "can I afford gas until payday?" from the defaults; keep the Waterbury/Hartford commute comparison only as my own optional setting, or drop it

## Phase 3: Ready for other people (Jan 5–10)

- [ ] **Setup screen for new users:** accounts + starting balances, income sources, optional goal. No more SQL by hand.
- [ ] **Per-user settings** replace my hardcoded ones: break dates / goal period, commute, gas assumptions
- [ ] **Turn sections on or off:** Gas & car, Gig stats, Goal, Subscriptions, Reminders
- [ ] Invite-only sign-up (public sign-up stays off; add people from Supabase > Authentication > Invite user)
- [ ] Password reset flow
- [ ] Cross-user safety: make sure no entry can point at another user's accounts or income sources (composite foreign keys or RLS checks on inserts)
- [ ] Weekly automatic backup (scheduled `pg_dump` via GitHub Action, kept somewhere private), plus the in-app CSV export
- [ ] Privacy note in the app: what's stored and who can see it (only you; I can technically see it as the database owner, and the note says so)

## Phase 4: Subscriptions tab (Jan 11–14)

For everyone, built on the Phase 3 setup.

- [ ] Name, amount, billing cycle (monthly / yearly / one time), next charge date, card or account it charges, active flag
- [ ] Monthly and yearly totals ("this costs you $X a year")
- [ ] Charges coming up in the next 7 days, shown with upcoming bills
- [ ] One tap "it charged": logs the expense and moves the next date forward
- [ ] Flag subscriptions I haven't used in a while (cancel candidates)
- Example: gym, one-time 1-month fee (maybe)

## Phase 5: Invite people in waves (Jan 15+)

- [ ] Brother and girlfriend first (~Jan 15): most forgiving testers
- [ ] Fix what they run into
- [ ] Mom (~Jan 18–20): set up her bi-weekly accountant paycheck and nanny income together

---

## Later / maybe

- [ ] Light mode toggle
- [ ] Push notifications for reminders and bills ("card due in 3 days"); iOS supports web push for installed PWAs
- [ ] Offline logging: queue entries with no signal (e.g. on a delivery route) and sync later
- [ ] Supabase free tier pauses after ~1 week with no activity: fine while people use it daily; consider a weekly ping or the paid tier once family relies on it
- [ ] Supabase CLI (`supabase db push`) instead of pasting SQL; generate TypeScript types from the database (`supabase gen types`)
- [ ] Native iPhone app with Capacitor (Face ID, widgets; $99/yr for TestFlight/App Store). Only if the PWA isn't enough.
- [ ] Read real deposits from the bank (Plaid or similar) instead of logging them
- [ ] Brokerage / emergency fund value over time
- [ ] Manage cards: archive a replaced card and keep its history
- [ ] Card statements: statement balance vs current balance, due date
- [ ] "Mark paid" on a card bill logs the checking → card transfer automatically (two steps today)
- [ ] Bank balance check history (save to `balance_checks`)
- [ ] Planned / maybe expenses (like the gym fee), separate from bills
- [ ] Side hustle ideas: AI video ads, simple websites for local shops (track as income sources)
