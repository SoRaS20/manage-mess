import type { LucideIcon } from 'lucide-react'
import { HandCoins, History, House, ReceiptText, ShoppingBasket } from 'lucide-react'
import type { LedgerEntryType } from '@/api/types'
import type { BillCategory } from './mess-settings'

type EntryTypeInfo = {
  label: string
  icon: LucideIcon
  memberLabel: string
  notePlaceholder: string
}

/** How each kind of money entry is named and shown, everywhere in the app. */
export const ENTRY_TYPES: Record<LedgerEntryType, EntryTypeInfo> = {
  bazar: { label: 'Bazar', icon: ShoppingBasket, memberLabel: 'Who did the bazar?', notePlaceholder: 'Rice, oil, fish' },
  expense: { label: 'Bill', icon: ReceiptText, memberLabel: 'Who paid?', notePlaceholder: 'December wifi' },
  deposit: { label: 'Deposit', icon: HandCoins, memberLabel: 'Who paid?', notePlaceholder: 'Cash, bKash' },
  rent: { label: 'Rent', icon: House, memberLabel: '', notePlaceholder: '' },
  previous_balance: { label: 'Previous due', icon: History, memberLabel: '', notePlaceholder: '' },
}

export const categoryLabel = (categories: BillCategory[], key: string | undefined) => categories.find((c) => c.key === key)?.name
