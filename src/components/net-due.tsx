import { useMoney } from '@/lib/mess'
import { cn } from '@/lib/utils'

/** A member's final amount, in words so nobody has to work out what a minus sign means. */
export function NetDue({ amount, className }: { amount: number; className?: string }) {
  const money = useMoney()
  if (amount === 0) return <span className={cn('font-semibold text-muted-foreground', className)}>Settled</span>

  const owes = amount > 0
  return (
    <span className={cn('font-semibold whitespace-nowrap tabular-nums', owes ? 'text-destructive' : 'text-success', className)}>
      {owes ? 'Owes' : 'Gets back'} {money(Math.abs(amount))}
    </span>
  )
}
