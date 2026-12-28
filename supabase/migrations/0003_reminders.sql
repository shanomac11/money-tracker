-- Reminders: things to do or check, optionally by a date.
-- Run once in Supabase > SQL Editor.

create table reminders (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  title      text not null check (length(trim(title)) > 0),
  due_date   date,                          -- null = no deadline
  done       boolean not null default false,
  created_at timestamptz not null default now()
);

create index on reminders (user_id, done, due_date);

-- Same two security layers as every other table:
-- 1. RLS: you only see your own rows.
alter table reminders enable row level security;
create policy "own rows" on reminders for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- 2. GRANT: logged-in users may use the table at all.
--    (0002's "default privileges" should cover this, but being explicit is safer.)
grant select, insert, update, delete on reminders to authenticated;
