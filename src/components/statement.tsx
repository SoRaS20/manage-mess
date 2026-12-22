import type { MemberBalance, MonthlyReport } from '@/api/types'
import { formatNumber } from '@/lib/format'
import { useMess, useMoney } from '@/lib/mess'

/** How one member's final amount is worked out, as plain additions. */
export function Statement({ balance, summary }: { balance: MemberBalance; summary: MonthlyReport['summary'] }) {
  const money = useMoney()
  const { usesRent, usesPreviousDues } = useMess().settings
  const charges: StatementLine[] = [
    [`Meals (${formatNumber(balance.meals)} × ${money(summary.mealRate)})`, balance.mealCost],
    ['Share of bills', balance.expenseShare],
  ]
  // Switched off, but still shown if the month has some.
  if (usesRent || balance.rent) charges.push(['Rent', balance.rent])
  if (usesPreviousDues || balance.previousBalance) charges.push(['Previous due', balance.previousBalance])

  return (
    <div className="grid gap-x-10 gap-y-5 text-sm sm:grid-cols-2">
      <StatementGroup
        title="Charges"
        total={balance.totalCharges}
        lines={charges}
      />
      <StatementGroup
        title="Paid"
        total={balance.totalPaid}
        lines={[
          ['Bazar', balance.bazarContribution],
          ['Bills', balance.expenseContribution],
          ['Deposits', balance.deposit],
        ]}
      />
    </div>
  )
}

type StatementLine = [label: string, amount: number]

function StatementGroup({ title, lines, total }: { title: string; lines: StatementLine[]; total: number }) {
  const money = useMoney()
  return (
    <dl className="flex flex-col">
      {lines.map(([label, amount]) => (
        <div key={label} className="flex justify-between gap-4 py-1">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="tabular-nums">{money(amount)}</dd>
        </div>
      ))}
      <div className="mt-auto flex justify-between gap-4 border-t pt-2 font-semibold">
        <dt>{title}</dt>
        <dd className="tabular-nums">{money(total)}</dd>
      </div>
    </dl>
  )
}
