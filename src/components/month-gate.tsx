import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import type { Month } from '@/api/types'
import { EmptyState, LoadingRows, Section } from '@/components/page'
import { QueryError } from '@/components/query-state'
import { buttonVariants } from '@/components/ui/button'
import { useSelectedMonth } from '@/lib/month'
import { useUser } from '@/lib/session'

/** Shows a page only once there is a month to show, and explains what to do when there isn't. */
export function MonthGate({ children }: { children: (month: Month) => ReactNode }) {
  const { month, isLoadingError, isPending, refetch } = useSelectedMonth()
  const isAdmin = useUser()?.role === 'ADMIN'

  if (isLoadingError) return <Section><QueryError what="your months" onRetry={refetch} /></Section>
  if (isPending) return <LoadingRows />
  if (month) return children(month)

  return (
    <Section>
      <EmptyState title="No month has been started yet">
        {isAdmin ? (
          <Link to="/months" className={buttonVariants({ size: 'lg' })}>
            Start the first month
          </Link>
        ) : (
          'Ask an admin to start one.'
        )}
      </EmptyState>
    </Section>
  )
}
