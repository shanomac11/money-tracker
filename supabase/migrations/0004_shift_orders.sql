-- Per-order gigs (Instacart, Shipt): track ORDERS instead of hours.
-- Run once in Supabase > SQL Editor.
--
-- Hourly jobs (Amazon) still need hours. Per-order jobs log orders instead,
-- so hours becomes optional and every shift needs at least one of the two.

alter table shifts add column orders integer check (orders > 0);
alter table shifts alter column hours drop not null;
alter table shifts add constraint shifts_hours_or_orders check (hours is not null or orders is not null);
