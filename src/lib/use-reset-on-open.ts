import { useEffect } from 'react'

/**
 * Form dialogs stay mounted while closed, and react-hook-form only resets when
 * its `values` change. Without this, "Add" reopens with the last entry's input.
 */
export function useResetOnOpen(reset: () => void, open: boolean) {
  useEffect(() => {
    if (open) reset()
  }, [open, reset])
}
