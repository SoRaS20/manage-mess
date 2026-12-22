import type { ReactNode } from 'react'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

export function PageHeader({ title, description, children }: { title: string; description?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight text-balance">{title}</h1>
        {description ? <p className="mt-0.5 text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </div>
  )
}

/** A titled group. Its content sits on one white surface. */
export function Section({ title, action, className, children }: { title?: ReactNode; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className="mb-6">
      {title || action ? (
        <div className="mb-2 flex min-h-9 items-center justify-between gap-3">
          <h2 className="font-semibold">{title}</h2>
          {action}
        </div>
      ) : null}
      <div className={cn('overflow-hidden rounded-2xl border bg-card', className)}>{children}</div>
    </section>
  )
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
      <p className="font-medium">{title}</p>
      {children ? <div className="text-sm text-muted-foreground">{children}</div> : null}
    </div>
  )
}

export function LoadingRows({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-16 w-full rounded-2xl" />
      ))}
    </div>
  )
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span aria-hidden className={cn('flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-foreground', className)}>
      {name.charAt(0).toUpperCase()}
    </span>
  )
}

export function StatusBadge({ status }: { status: string | null | undefined }) {
  if (status !== 'pending' && status !== 'rejected') return null
  return (
    <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', status === 'pending' ? 'bg-warning/15 text-warning' : 'bg-destructive/10 text-destructive')}>
      {status === 'pending' ? 'Waiting' : 'Rejected'}
    </span>
  )
}
