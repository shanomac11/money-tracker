-- Per-order gigs (Instacart, Shipt): batches, stops, time out, miles.
-- Run once in Supabase > SQL Editor.
--
-- Instacart wording: a BATCH is what you accept; it can have several STOPS
-- (customers). Example: 4 batches with 1 + 1 + 1 + 3 stops = 4 batches, 6 stops.
--
-- What 0004 called "orders" was really batches, so the column is renamed and
-- existing rows keep their numbers.

alter table shifts rename column orders to batches;
alter table shifts rename constraint shifts_hours_or_orders to shifts_hours_or_batches;

-- Stops: at least one per batch. Null on old rows means "same as batches".
alter table shifts add column stops integer check (stops > 0);
alter table shifts add constraint shifts_stops_ge_batches check (stops is null or batches is null or stops >= batches);

-- Left home for the first batch, got back home after the last one.
-- An end time earlier than the start means you got back after midnight.
-- The app also saves the length into `hours`, so totals stay simple.
alter table shifts add column start_time time;
alter table shifts add column end_time   time;
alter table shifts add constraint shifts_times_together check ((start_time is null) = (end_time is null));

-- Miles driven for the whole outing (from the Instacart app or the odometer).
-- Used for gas cost per shift and, later, the 1099 mileage deduction.
alter table shifts add column miles numeric(6, 1) check (miles >= 0);
