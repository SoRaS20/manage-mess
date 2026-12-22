import { createFileRoute, redirect } from '@tanstack/react-router'

const TAB_PAGES = { meals: '/meals', reports: '/balances' } as const

/** Old address, kept so saved links still work. */
export const Route = createFileRoute('/months_/$monthId')({
  validateSearch: (search: Record<string, unknown>): { tab?: string } => ({ tab: typeof search.tab === 'string' ? search.tab : undefined }),
  beforeLoad: ({ params, search }) => {
    const to = search.tab === undefined ? '/' : search.tab in TAB_PAGES ? TAB_PAGES[search.tab as keyof typeof TAB_PAGES] : '/money'
    throw redirect({ to, search: { month: Number(params.monthId) || undefined } })
  },
})
