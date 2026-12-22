import type { MemberBalance, MonthlyReport } from '@/api/types'
import { formatNumber, formatTaka } from '@/lib/format'

/** How one member's final amount is worked out, as plain additions. */
export function Statement({ balance, summary }: { balance: MemberBalance; summary: MonthlyReport['summary'] }) {
  return (
    <div className="grid gap-x-10 gap-y-5 text-sm sm:grid-cols-2">
      <StatementGroup
        title="Charges"
        total={balance.totalCharges}
        lines={[
          [`Meals (${formatNumber(balance.meals)} × ${formatTaka(summary.mealRate)})`, balance.mealCost],
          ['Share of bills', balance.expenseShare],
          ['Rent', balance.rent],
          ['Previous due', balance.previousBalance],
        ]}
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

function StatementGroup({ title, lines, total }: { title: string; lines: Array<[label: string, amount: number]>; total: number }) {
  return (
    <dl className="flex flex-col">
      {lines.map(([label, amount]) => (
        <div key={label} className="flex justify-between gap-4 py-1">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="tabular-nums">{formatTaka(amount)}</dd>
        </div>
      ))}
      <div className="mt-auto flex justify-between gap-4 border-t pt-2 font-semibold">
        <dt>{title}</dt>
        <dd className="tabular-nums">{formatTaka(total)}</dd>
      </div>
    </dl>
  )
}
