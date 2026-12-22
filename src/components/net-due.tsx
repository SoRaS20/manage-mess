import { formatTaka } from '@/lib/format'
import { cn } from '@/lib/utils'

/** A member's final amount, in words so nobody has to work out what a minus sign means. */
export function NetDue({ amount, className }: { amount: number; className?: string }) {
  if (amount === 0) return <span className={cn('font-bold text-muted-foreground', className)}>Settled</span>

  const owes = amount > 0
  return (
    <span className={cn('whitespace-nowrap font-bold tabular-nums', owes ? 'text-destructive' : 'text-emerald-600', className)}>
      {owes ? 'Owes' : 'Gets back'} {formatTaka(Math.abs(amount))}
    </span>
  )
}
