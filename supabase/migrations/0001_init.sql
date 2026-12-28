-- Money Tracker: initial schema
-- Run once in Supabase > SQL Editor > New query > paste > Run.
--
-- Conventions:
--   * Money is INTEGER cents ($12.34 = 1234). Never float for money.
--   * Every table has user_id, filled in automatically from the logged-in user
--     (default auth.uid()), so the app never has to send it.
--   * Row Level Security (RLS) at the bottom makes each user see ONLY their
--     own rows. Your publishable key is public, so RLS is what actually
--     protects your data.

-- ---------- accounts: where money sits ----------
create table accounts (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users on delete cascade,
  name            text not null,
  kind            text not null check (kind in ('cash', 'debit', 'credit', 'brokerage')),
  -- for credit this is what you OWE, so it is still >= 0
  opening_balance integer not null default 0 check (opening_balance >= 0),
  opening_date    date not null,
  created_at      timestamptz not null default now()
);

-- ---------- gigs: jobs and side hustles ----------
create table gigs (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users on delete cascade,
  name              text not null,
  pay_type          text not null check (pay_type in ('hourly', 'per_job')),
  hourly_rate       integer check (hourly_rate > 0),
  overtime_eligible boolean not null default false,
  created_at        timestamptz not null default now(),
  -- an hourly gig must have a rate; a per_job gig must not
  check ((pay_type = 'hourly') = (hourly_rate is not null))
);

-- ---------- shifts: work you did ----------
create table shifts (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users on delete cascade,
  -- RESTRICT: can't delete a gig that still has shifts (protects history)
  gig_id       uuid not null references gigs on delete restrict,
  date         date not null,
  hours        numeric(4, 2) not null check (hours > 0 and hours <= 24),
  manual_pay   integer check (manual_pay >= 0),
  commute_from text check (commute_from in ('waterbury', 'hartford')),
  notes        text not null default '',
  created_at   timestamptz not null default now()
);

-- ---------- payments: paychecks, payouts, gifts, refunds ----------
create table payments (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users on delete cascade,
  gig_id        uuid references gigs on delete restrict, -- null = not from a gig
  label         text not null,
  amount        integer not null check (amount > 0),
  status        text not null default 'expected' check (status in ('expected', 'received')),
  expected_date date not null,
  received_date date,
  account_id    uuid not null references accounts on delete restrict,
  created_at    timestamptz not null default now(),
  -- "received" requires a received_date
  check (status = 'expected' or received_date is not null)
);

-- ---------- expenses: money going out ----------
create table expenses (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  date       date not null,
  amount     integer not null check (amount > 0),
  category   text not null check (category in ('gas', 'food', 'car', 'work_gear', 'fun', 'bills', 'other')),
  account_id uuid not null references accounts on delete restrict,
  place      text not null default '',
  notes      text not null default '',
  gallons    numeric(6, 3) check (gallons > 0),
  odometer   integer check (odometer >= 0),
  created_at timestamptz not null default now(),
  -- gallons/odometer only make sense for gas
  check (category = 'gas' or (gallons is null and odometer is null))
);

-- ---------- transfers: between your own accounts (NOT spending) ----------
create table transfers (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users on delete cascade,
  date            date not null,
  amount          integer not null check (amount > 0),
  from_account_id uuid not null references accounts on delete restrict,
  to_account_id   uuid not null references accounts on delete restrict,
  notes           text not null default '',
  created_at      timestamptz not null default now(),
  check (from_account_id <> to_account_id)
);

-- ---------- bills ----------
create table bills (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  name       text not null,
  amount     integer not null check (amount > 0),
  due_date   date not null,
  paid       boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------- balance_checks: "my bank app says X" ----------
create table balance_checks (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users on delete cascade,
  account_id     uuid not null references accounts on delete cascade,
  date           date not null,
  actual_balance integer not null, -- can be negative (overdraft)
  created_at     timestamptz not null default now()
);

-- ---------- settings: one row per user ----------
create table settings (
  user_id     uuid primary key default auth.uid() references auth.users on delete cascade,
  goal        integer not null default 200000 check (goal > 0),
  tax_rate    numeric(4, 3) not null default 0.15 check (tax_rate >= 0 and tax_rate < 1),
  break_start date not null default '2026-12-20',
  break_end   date not null default '2027-01-25'
);

-- ---------- indexes: most screens filter by user and sort by date ----------
create index on shifts   (user_id, date);
create index on payments (user_id, expected_date);
create index on expenses (user_id, date);
create index on transfers(user_id, date);
create index on bills    (user_id, due_date);

-- ---------- Row Level Security ----------
-- Turn RLS on, then add one policy per table: you can read and write a row
-- only when its user_id is you. Without a policy, RLS blocks everything.
do $$
declare t text;
begin
  foreach t in array array['accounts', 'gigs', 'shifts', 'payments', 'expenses',
                           'transfers', 'bills', 'balance_checks', 'settings']
  loop
    execute format('alter table %I enable row level security', t);
    execute format(
      'create policy "own rows" on %I for all to authenticated
         using (user_id = (select auth.uid()))
         with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;
