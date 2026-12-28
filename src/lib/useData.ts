import { createContext, useContext } from "react"
import type { Account, Bill, Expense, Gig, Payment, Reminder, Settings, Shift, Transfer } from "../types"

export type AppData = {
  accounts: Account[]
  gigs: Gig[]
  shifts: Shift[]
  payments: Payment[]
  expenses: Expense[]
  transfers: Transfer[]
  bills: Bill[]
  reminders: Reminder[]
  settings: Settings | null
}

export type DataState = { data: AppData | null; error: string | null; reload: () => Promise<void> }


export const DataContext = createContext<DataState | null>(null)

export function useData(): DataState {
  const ctx = useContext(DataContext)
  if (!ctx) throw new Error("useData must be used inside <DataProvider>")
  return ctx
}

