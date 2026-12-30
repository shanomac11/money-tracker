# Before calling it done

Run the **Every change** section every time. Run the whole list before friends and family use the app (and again before each new wave of users).

## Every change
- [ ] `npm run build` passes and `npm run lint` is clean.
- [ ] The changed screens look right in `preview.html?path=/...` at phone width.
- [ ] No real financial data, names or account numbers in code, docs or sample data.
- [ ] No `.env*` files or keys in `git status` / the diff.
- [ ] New table or column: migration written, RLS "own rows" policy and grants included, owner ran it BEFORE the push.
- [ ] Money stored and calculated in integer cents.
- [ ] After pushing, the live site serves the new version.

## Correct totals
Use a test account with a few made-up entries you can add up by hand.
- [ ] Hourly shift: hours × rate matches Earned. 41+ hours in one Sun–Sat week pays 1.5× on the hours past 40.
- [ ] Per-batch shift: pay, $/batch, $/stop and $/hr match a calculator. Times past midnight (11 PM → 1 AM = 2h) are handled.
- [ ] Bonus: counts in Earned and Not paid yet, but not in $/batch.
- [ ] Tax estimate applies only to W-2 jobs. 1099 pay shows in full.
- [ ] Spending: cash and debit lower "Available balance", credit raises the amount owed. A transfer to the card is NOT counted as spending.
- [ ] Expected payment doesn't change balances until "It landed".
- [ ] This week / Whole break switch changes the totals correctly. Entries on the first and last day of the range are included.
- [ ] Goal progress = take-home − gas. Tax time totals match the tax CSV.

## Add, edit, delete
For each of shift, bonus, spending, gas, transfer, payment, bill and reminder:
- [ ] Add: shows up right away on every screen that uses it.
- [ ] Edit (Log entries): the form opens filled in, Save changes updates the row in place (no duplicate), Cancel changes nothing.
- [ ] Delete: asks first, then disappears everywhere and totals update.
- [ ] Mark paid / unpaid, It landed and Mark done all toggle and stick.

## Bad input
- [ ] Empty amount, 0, negative, letters, "$1,234.56" and "12.345" are each rejected or handled sensibly, not saved as junk.
- [ ] Stops fewer than batches shows an error.
- [ ] Only one of left home / got back filled in shows an error.
- [ ] Transfer from an account to itself is blocked.
- [ ] Very long notes, emoji and quotes/commas in notes don't break the layout or the CSV.
- [ ] Network off: the save shows an error message instead of pretending it worked.

## Mobile layout (installed on iPhone)
- [ ] Nothing hides under the notch or the home bar. The header and ☰ menu work.
- [ ] Side-by-side boxes (Date/Hours, Left home/Got back) don't overlap.
- [ ] The keyboard doesn't cover the box being typed in. Number boxes open the number keyboard.
- [ ] Buttons are big enough to tap (Edit / Delete / Paid in lists).
- [ ] Nothing scrolls sideways on any screen.

## Data survives a refresh
- [ ] Add an entry, then refresh the browser or fully close and reopen the installed app: it's still there.
- [ ] Log in on a second device (laptop): the same data shows up.
- [ ] Log out and back in: data is intact, and you stay logged in across app restarts.

## User privacy (needs a second test user)
- [ ] Log in as user B: none of user A's accounts, shifts, payments, bills, reminders or settings show up anywhere, including the CSVs.
- [ ] User B's new entries never appear for user A.
- [ ] Logged out, the app shows only the login screen. Public sign-up is off in Supabase (Authentication > Sign In / Providers).
- [ ] Every table in Supabase > Table Editor shows "RLS enabled".
- [ ] Cross-user safety: an entry can't point at another user's account or job (see ROADMAP.md Phase 3). Must be fixed before inviting anyone.
- [ ] A new user can set up their accounts and jobs without SQL (Phase 3 setup screen). Must be fixed before inviting anyone.
