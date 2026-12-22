import { cn } from '@/lib/utils'

const MAX_SHOWN = 9

/** How a link with a badge is read out. */
export const countLabel = (label: string, count: number) => (count ? `${label}, ${count} new` : label)

/** How many things are new. Only visual, so name the link with `countLabel`. */
export function CountBadge({ count, className }: { count: number; className?: string }) {
  if (!count) return null
  return (
    <span aria-hidden className={cn('flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-xs font-semibold text-white tabular-nums', className)}>
      {count > MAX_SHOWN ? `${MAX_SHOWN}+` : count}
    </span>
  )
}
