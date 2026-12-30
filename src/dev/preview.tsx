// Dev-only preview: the real app shell and screens, fed sample data instead of
// Supabase. Open /preview.html?path=/goal while `npm run dev` is running.
import { createRoot } from "react-dom/client"
import { MemoryRouter } from "react-router-dom"
import "../index.css"
import { Shell } from "../App"
import { DataContext, type AppData } from "../lib/useData"

const d = "2026-12-22"
const sample: AppData = {
  accounts: [
    { id: "cash", name: "Cash", kind: "cash", opening_balance: 10000, opening_date: d },
    { id: "chk", name: "Checking (debit)", kind: "debit", opening_balance: 100000, opening_date: d },
    { id: "cc", name: "Credit card", kind: "credit", opening_balance: 50000, opening_date: d },
    { id: "brk", name: "Brokerage", kind: "brokerage", opening_balance: 100000, opening_date: d },
  ],
  gigs: [
    { id: "amz", name: "Amazon DSP", pay_type: "hourly", hourly_rate: 2300, overtime_eligible: true, taxes_withheld: true, paycheck_amount: null, pay_schedule: null, next_payday: null, deposit_account_id: null, archived: false },
    { id: "ic", name: "Instacart", pay_type: "per_job", hourly_rate: null, overtime_eligible: false, taxes_withheld: false, paycheck_amount: null, pay_schedule: null, next_payday: null, deposit_account_id: null, archived: false },
    { id: "acct", name: "Office job", pay_type: "salary", hourly_rate: null, overtime_eligible: false, taxes_withheld: true, paycheck_amount: 120000, pay_schedule: "biweekly", next_payday: "2027-01-08", deposit_account_id: "chk", archived: false },
  ],
  shifts: [
    { id: "s1", gig_id: "amz", date: "2026-12-23", hours: 8, batches: null, stops: null, start_time: null, end_time: null, miles: null, manual_pay: null, commute_from: "waterbury", notes: "Onboarding", paid: true, bonus: false, payment_id: null },
    { id: "s2", gig_id: "amz", date: "2026-12-26", hours: 10, batches: null, stops: null, start_time: null, end_time: null, miles: null, manual_pay: null, commute_from: "hartford", notes: "", paid: false, bonus: false, payment_id: null },
    { id: "s3", gig_id: "ic", date: "2026-12-23", hours: 3.5, batches: 4, stops: 6, start_time: "10:15:00", end_time: "13:45:00", miles: 38.2, manual_pay: 6200, commute_from: null, notes: "Downtown", paid: true, bonus: false, payment_id: null },
    { id: "s4", gig_id: "ic", date: "2026-12-27", hours: null, batches: 3, stops: null, start_time: null, end_time: null, miles: null, manual_pay: 4100, commute_from: null, notes: "", paid: false, bonus: false, payment_id: null },
    { id: "s5", gig_id: "ic", date: "2026-12-26", hours: null, batches: null, stops: null, start_time: null, end_time: null, miles: null, manual_pay: 7500, commute_from: null, notes: "8/8 batches in CT", paid: false, bonus: true, payment_id: null },
  ],
  payments: [
    { id: "p1", gig_id: null, label: "Birthday cash", amount: 10000, status: "expected", expected_date: "2026-12-28", received_date: null, account_id: "cash" },
    { id: "p2", gig_id: "amz", label: "Amazon first paycheck", amount: 32000, status: "expected", expected_date: "2027-01-02", received_date: null, account_id: "chk" },
  ],
  expenses: [
    { id: "e1", date: "2026-12-23", amount: 4210, category: "gas", account_id: "cc", place: "Shell", notes: "", gallons: 13.2, odometer: 84210 },
    { id: "e2", date: "2026-12-23", amount: 1150, category: "food", account_id: "cash", place: "Dunkin", notes: "", gallons: null, odometer: null },
    { id: "e3", date: "2026-12-27", amount: 3890, category: "gas", account_id: "chk", place: "Costco", notes: "", gallons: 12.9, odometer: 84530 },
  ],
  transfers: [{ id: "t1", date: d, amount: 25000, from_account_id: "chk", to_account_id: "cc", notes: "Paid November statement" }],
  bills: [{ id: "b1", name: "Gym (1 month)", amount: 3000, due_date: "2026-12-29", paid: false }],
  reminders: [
    { id: "r1", title: "Fill gas tank before onboarding", due_date: "2026-12-23", done: false, created_at: "2026-12-22T20:00:00Z" },
    { id: "r2", title: "Ask Amazon: pay rate and first payday", due_date: "2026-12-23", done: false, created_at: "2026-12-22T20:01:00Z" },
    { id: "r3", title: "Confirm school refund amount", due_date: "2027-01-10", done: false, created_at: "2026-12-22T20:02:00Z" },
    { id: "r4", title: "Make Vercel account", due_date: null, done: false, created_at: "2026-12-22T20:03:00Z" },
    { id: "r5", title: "Pay November card statement", due_date: "2026-12-22", done: true, created_at: "2026-12-22T19:00:00Z" },
  ],
  settings: { goal: 200000, tax_rate: 0.15, break_start: "2026-12-20", break_end: "2027-01-25" },
}

const path = new URLSearchParams(location.search).get("path") ?? "/"

createRoot(document.getElementById("root")!).render(
  <DataContext.Provider value={{ data: sample, error: null, reload: async () => {} }}>
    <MemoryRouter initialEntries={[path]}>
      <Shell />
    </MemoryRouter>
  </DataContext.Provider>,
)
