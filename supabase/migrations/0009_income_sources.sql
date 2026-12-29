-- Phase 2: income sources for everyone, plus cross-user safety.
-- Run once in Supabase > SQL Editor. Existing rows are kept as they are.
--
-- Part 1: the `gigs` table becomes "income sources". The table keeps its name
-- so no data moves; the app just calls them income sources.
--
--   salary   : fixed paycheck on a schedule (e.g. an accountant paid every 2 weeks)
--   hourly   : rate x hours, optional overtime (Amazon DSP)
--   per_job  : log what each outing paid (Instacart, Shipt)
--   one_time : irregular amounts whenever they come in (a nanny paystub, a gift)

-- New pay types. Finds the old pay_type check by what it says, so this works
-- whatever Postgres named it.
do $$
declare c text;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.gigs'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%pay_type%'
      and pg_get_constraintdef(oid) not like '%hourly_rate%'
  loop
    execute format('alter table gigs drop constraint %I', c);
  end loop;
end $$;
alter table gigs add constraint gigs_pay_type_check
  check (pay_type in ('salary', 'hourly', 'per_job', 'one_time'));
-- (The existing rule "hourly <=> has an hourly_rate" stays as it is.)

-- Salary details: take-home per check, how often, the next payday, and where it lands.
alter table gigs add column paycheck_amount integer check (paycheck_amount > 0);
alter table gigs add column pay_schedule text
  check (pay_schedule in ('weekly', 'biweekly', 'semimonthly', 'monthly'));
alter table gigs add column next_payday date;
alter table gigs add column deposit_account_id uuid;
alter table gigs add constraint gigs_salary_details check (
  pay_type <> 'salary'
  or (paycheck_amount is not null and pay_schedule is not null
      and next_payday is not null and deposit_account_id is not null)
);

-- Archived sources drop out of the forms but keep their history.
alter table gigs add column archived boolean not null default false;


-- Part 2: cross-user safety.
-- RLS stops anyone READING another user's rows, but a plain foreign key only
-- checks that the referenced row exists, not whose it is. These composite keys
-- require every reference to point at a row with the SAME user_id.
-- (Default "no action" on delete, checked at the end of each statement, so
-- deleting a whole user still cascades cleanly.)

alter table accounts add constraint accounts_id_user_unique unique (id, user_id);
alter table gigs     add constraint gigs_id_user_unique     unique (id, user_id);

alter table gigs add constraint gigs_deposit_account_same_user
  foreign key (deposit_account_id, user_id) references accounts (id, user_id);

alter table shifts add constraint shifts_gig_same_user
  foreign key (gig_id, user_id) references gigs (id, user_id);

alter table payments add constraint payments_gig_same_user
  foreign key (gig_id, user_id) references gigs (id, user_id);
alter table payments add constraint payments_account_same_user
  foreign key (account_id, user_id) references accounts (id, user_id);

alter table expenses add constraint expenses_account_same_user
  foreign key (account_id, user_id) references accounts (id, user_id);

alter table transfers add constraint transfers_from_same_user
  foreign key (from_account_id, user_id) references accounts (id, user_id);
alter table transfers add constraint transfers_to_same_user
  foreign key (to_account_id, user_id) references accounts (id, user_id);

alter table balance_checks add constraint balance_checks_account_same_user
  foreign key (account_id, user_id) references accounts (id, user_id) on delete cascade;
