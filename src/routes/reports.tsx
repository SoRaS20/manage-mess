import { createFileRoute, redirect } from '@tanstack/react-router'

/** Old address, kept so saved links still work. */
export const Route = createFileRoute('/reports')({
  beforeLoad: () => {
    throw redirect({ to: '/balances' })
  },
})
