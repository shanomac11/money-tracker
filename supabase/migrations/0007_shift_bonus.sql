-- Promotional bonuses (e.g. Instacart "$75 for 8/8 batches in CT").
-- Run once in Supabase > SQL Editor.
--
-- A bonus is a shift row with bonus = true: it has a date (the day you earned
-- it) and manual_pay (the amount), but no hours or batches, because the work
-- it rewards was already logged on earlier days. It counts toward earnings
-- and "Not paid yet" like any shift, but not toward per-batch averages.

alter table shifts add column bonus boolean not null default false;

alter table shifts drop constraint shifts_hours_or_batches;
alter table shifts add constraint shifts_hours_or_batches_or_bonus
  check (hours is not null or batches is not null or (bonus and manual_pay is not null));
