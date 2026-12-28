-- W-2 vs 1099: does this job take taxes out of your pay?
-- Run once in Supabase > SQL Editor.
--
-- W-2 jobs (Amazon DSP) withhold taxes, so the app subtracts the estimated
-- tax rate to show take-home. 1099 / gig jobs (Instacart, Shipt) pay the full
-- amount, so the app shows it as-is and leaves taxes for tax time.
-- Nothing already logged changes: shifts keep their gross pay.

alter table gigs add column taxes_withheld boolean not null default false;

-- Your existing hourly job (Amazon) is W-2. Change it any time on the Taxes page.
update gigs set taxes_withheld = true where pay_type = 'hourly';
