import { Link } from '@tanstack/react-router'
import { Bell } from 'lucide-react'
import { useNotifications } from '@/api/hooks'
import { needsAttention } from '@/lib/notices'
import { cn } from '@/lib/utils'

const MAX_SHOWN = 9

export function NotificationBell({ className }: { className?: string }) {
  const { data = [] } = useNotifications()
  const count = data.filter(needsAttention).length
  return (
    <Link
      to="/notifications"
      aria-label={count ? `Notifications, ${count} new` : 'Notifications'}
      className={cn('relative flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground', className)}
      activeProps={{ className: 'text-primary' }}
    >
      <Bell className="size-5" />
      {count ? (
        <span aria-hidden className="absolute top-1 right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-xs font-semibold text-white tabular-nums">
          {count > MAX_SHOWN ? `${MAX_SHOWN}+` : count}
        </span>
      ) : null}
    </Link>
  )
}
