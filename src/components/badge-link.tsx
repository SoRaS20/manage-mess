import type { LinkProps } from '@tanstack/react-router'
import { Link } from '@tanstack/react-router'
import type { LucideIcon } from 'lucide-react'

const MAX_SHOWN = 9

/** An icon that shows how many things are new behind it. */
export function BadgeLink({ to, label, icon: Icon, count }: { to: LinkProps['to']; label: string; icon: LucideIcon; count: number }) {
  return (
    <Link
      to={to}
      activeOptions={{ includeSearch: false }}
      aria-label={count ? `${label}, ${count} new` : label}
      className="relative flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
      activeProps={{ className: 'text-primary' }}
    >
      <Icon className="size-5" />
      {count ? (
        <span aria-hidden className="absolute top-1 right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-xs font-semibold text-white tabular-nums">
          {count > MAX_SHOWN ? `${MAX_SHOWN}+` : count}
        </span>
      ) : null}
    </Link>
  )
}
