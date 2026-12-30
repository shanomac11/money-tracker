-- Paying a shift records a real deposit.
-- Run once in Supabase > SQL Editor.
--
-- Until now "Paid" on a shift was only a label; the money never reached an
-- account. Now marking shifts paid records ONE received payment (the payout,
-- into Cash, Checking, ...) and each shift remembers which payout paid it.
-- One payout can cover several shifts (e.g. a week of Amazon, or three
-- Instacart outings in one cash-out).

alter table payments add constraint payments_id_user_unique unique (id, user_id);

alter table shifts add column payment_id uuid;

-- Same-user reference. Deleting the payout clears the link on its shifts
-- (only payment_id is cleared; user_id stays).
alter table shifts add constraint shifts_payment_same_user
  foreign key (payment_id, user_id) references payments (id, user_id)
  on delete set null (payment_id);

-- When a shift loses its payout (payout deleted), it goes back to "not paid yet".
create or replace function shifts_unpaid_without_payout() returns trigger
language plpgsql as $$
begin
  if old.payment_id is not null and new.payment_id is null then
    new.paid := false;
  end if;
  return new;
end $$;

create trigger shifts_unpaid_without_payout
  before update of payment_id on shifts
  for each row execute function shifts_unpaid_without_payout();

-- Shifts marked paid before this change have no deposit behind them, so their
-- money never reached a balance. Set them back to "not paid yet" so each
-- payout can be recorded once, into the right account.
update shifts set paid = false where paid and payment_id is null;

create index on shifts (payment_id);
