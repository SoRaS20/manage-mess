import type { LucideIcon } from 'lucide-react'
import { HandCoins, History, House, ReceiptText, ShoppingBasket } from 'lucide-react'
import type { ExpenseCategory, LedgerEntryType } from '@/api/types'

type EntryTypeInfo = {
  label: string
  icon: LucideIcon
  managerOnly: boolean
  memberLabel: string
  notePlaceholder: string
}

/** How each kind of money entry is named and shown, everywhere in the app. */
export const ENTRY_TYPES: Record<LedgerEntryType, EntryTypeInfo> = {
  bazar: { label: 'Bazar', icon: ShoppingBasket, managerOnly: false, memberLabel: 'Who did the bazar?', notePlaceholder: 'Rice, oil, fish' },
  expense: { label: 'Bill', icon: ReceiptText, managerOnly: false, memberLabel: 'Who paid?', notePlaceholder: 'December wifi' },
  deposit: { label: 'Deposit', icon: HandCoins, managerOnly: true, memberLabel: 'Who paid?', notePlaceholder: 'Cash, bKash' },
  rent: { label: 'Rent', icon: House, managerOnly: true, memberLabel: '', notePlaceholder: '' },
  previous_balance: { label: 'Previous due', icon: History, managerOnly: true, memberLabel: '', notePlaceholder: '' },
}

export const BILL_CATEGORIES: Array<{ value: ExpenseCategory; label: string }> = [
  { value: 'electricity', label: 'Electricity' },
  { value: 'gas', label: 'Gas' },
  { value: 'water', label: 'Water' },
  { value: 'internet', label: 'Internet' },
  { value: 'other', label: 'Other' },
]

export const categoryLabel = (category: string | undefined) => BILL_CATEGORIES.find((c) => c.value === category)?.label
