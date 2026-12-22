import { useState } from 'react'
import {
  useDailyReport,
  useMemberReport,
  useMembers,
  useMonthlyReport,
} from '@/api/hooks'
import { NetDue } from '@/components/net-due'
import { QueryError } from '@/components/query-state'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { NET_DUE_FORMULA, formatDate, formatNumber, formatTaka, todayISO } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'

type MonthlyReport = NonNullable<ReturnType<typeof useMonthlyReport>['data']>
type MemberBalance = MonthlyReport['members'][number]
type ReportField = Exclude<keyof MonthlyReport['totals'], 'netDue'>

const REPORT_COLUMNS: Array<{ field: ReportField; label: string; isTotal?: boolean }> = [
  { field: 'meals', label: 'Meals' },
  { field: 'mealCost', label: 'Meal cost' },
  { field: 'regularShare', label: 'Regular share' },
  { field: 'billableShare', label: 'Billable share' },
  { field: 'rent', label: 'Rent' },
  { field: 'previousBalance', label: 'Previous balance' },
  { field: 'totalCharges', label: 'Total charges', isTotal: true },
  { field: 'bazarContribution', label: 'Bazar paid' },
  { field: 'expenseContribution', label: 'Bills paid' },
  { field: 'deposit', label: 'Deposit' },
  { field: 'totalPaid', label: 'Total paid', isTotal: true },
]

const formatCell = (field: ReportField, value: number) => (field === 'meals' ? formatNumber(value) : formatTaka(value))

/** The report columns again, as a list for one member. */
function MemberStatement({ balance }: { balance: MemberBalance }) {
  return (
    <dl className="text-sm">
      {REPORT_COLUMNS.map((c) => (
        <div key={c.field} className={cn('flex justify-between gap-4 py-1.5', c.isTotal && 'mb-2 border-t font-semibold')}>
          <dt className={cn(!c.isTotal && 'text-muted-foreground')}>{c.label}</dt>
          <dd className="tabular-nums">{formatCell(c.field, balance[c.field])}</dd>
        </div>
      ))}
      <div className="flex items-center justify-between gap-4 rounded-lg bg-muted p-3">
        <dt className="font-semibold">Net due</dt>
        <dd><NetDue amount={balance.netDue} className="text-lg" /></dd>
      </div>
    </dl>
  )
}

export function ReportsTab({ monthId }: { monthId: number }) {
  const { data: report, isLoading, isLoadingError, refetch } = useMonthlyReport(monthId)
  const [date, setDate] = useState(todayISO())
  const [memberId, setMemberId] = useState<number | undefined>()

  const { data: daily, isLoading: dailyLoading, isLoadingError: dailyError, refetch: refetchDaily } = useDailyReport(monthId, date)
  const { data: memberReport, isLoading: memberLoading, isLoadingError: memberError, refetch: refetchMember } = useMemberReport(memberId, monthId)
  const { data: members } = useMembers()

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    )
  }

  if (isLoadingError) return <QueryError what="this month's report" onRetry={refetch} />

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Monthly report</CardTitle>
          <CardDescription>What each member was charged, what they paid, and what is left.</CardDescription>
          {report?.summary ? (
            <div className="mt-2 flex flex-wrap gap-2 text-xs">
              <Badge variant="outline">Meal rate: {formatTaka(report.summary.mealRate)}</Badge>
              <Badge variant="outline">Billable share: {formatTaka(report.summary.billableSharePerMember)}</Badge>
              <Badge variant="outline">Regular share: {formatTaka(report.summary.regularSharePerMember)}</Badge>
              <Badge variant="secondary">Expenses split between {report.summary.sharingCount} members</Badge>
            </div>
          ) : null}
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {!report || report.members.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No data for this month.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="font-semibold">Member</TableHead>
                  <TableHead className="text-right font-semibold">Net due</TableHead>
                  {REPORT_COLUMNS.map((c) => (
                    <TableHead key={c.field} className="text-right font-semibold">{c.label}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {report.members.map((m) => (
                  <TableRow key={m.memberId} className="transition-colors hover:bg-muted/30">
                    <TableCell className="font-medium">{m.memberName}</TableCell>
                    <TableCell className="text-right"><NetDue amount={m.netDue} /></TableCell>
                    {REPORT_COLUMNS.map((c) => (
                      <TableCell key={c.field} className={cn('text-right tabular-nums', c.isTotal && 'bg-muted/40 font-semibold')}>
                        {formatCell(c.field, m[c.field])}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow className="font-medium">
                  <TableCell>Totals</TableCell>
                  <TableCell className="text-right tabular-nums">{formatTaka(report.totals.netDue)}</TableCell>
                  {REPORT_COLUMNS.map((c) => (
                    <TableCell key={c.field} className="text-right tabular-nums">{formatCell(c.field, report.totals[c.field])}</TableCell>
                  ))}
                </TableRow>
                <TableRow>
                  <TableCell colSpan={REPORT_COLUMNS.length + 2} className="text-xs font-normal text-muted-foreground">{NET_DUE_FORMULA}</TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Daily report</CardTitle>
            <CardDescription>Meals and money for a single day.</CardDescription>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="max-w-44" />
          </CardHeader>
          <CardContent>
            {dailyLoading ? (
              <Skeleton className="h-28 w-full" />
            ) : dailyError ? (
              <QueryError what="the daily report" onRetry={refetchDaily} />
            ) : !daily ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Pick a date.</p>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  <Badge variant="secondary">{formatNumber(daily.dayTotals.totalMeals)} meals</Badge>
                  <Badge variant="secondary">Bazar {formatTaka(daily.dayTotals.bazarThatDay)}</Badge>
                  <Badge variant="secondary">Expenses {formatTaka(daily.dayTotals.expensesThatDay)}</Badge>
                </div>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Member</TableHead>
                      <TableHead className="text-center">B</TableHead>
                      <TableHead className="text-center">L</TableHead>
                      <TableHead className="text-center">D</TableHead>
                      <TableHead className="text-right">Count</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {daily.members.map((m) => (
                      <TableRow key={m.memberId}>
                        <TableCell className="font-medium">{m.memberName}</TableCell>
                        {[m.breakfastCount, m.lunchCount, m.dinnerCount].map((count, i) => (
                          <TableCell key={i} className="text-center">
                            <span
                              className={`inline-flex size-5 items-center justify-center rounded-full text-[10px] font-bold ${count > 0 ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground/40'}`}
                            >
                              {count > 0 ? count : '—'}
                            </span>
                          </TableCell>
                        ))}
                        <TableCell className="text-right tabular-nums">{formatNumber(m.dailyCount)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Member report</CardTitle>
            <CardDescription>One member's charges and payments for this month.</CardDescription>
            <Select items={members?.map((m) => ({ value: m.id, label: m.name }))} value={memberId} onValueChange={(v) => setMemberId(Number(v))}>
              <SelectTrigger className="max-w-56">
                <SelectValue placeholder="Select member" />
              </SelectTrigger>
              <SelectContent>
                {members?.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </CardHeader>
          <CardContent>
            {memberLoading ? (
              <Skeleton className="h-28 w-full" />
            ) : memberError ? (
              <QueryError what="the member report" onRetry={refetchMember} />
            ) : !memberReport ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Select a member.</p>
            ) : !memberReport.balance ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Nothing recorded for this member this month.</p>
            ) : (
              <div className="space-y-4">
                <MemberStatement balance={memberReport.balance} />
                {memberReport.mealsByDay.length > 0 ? (
                  <details className="text-sm">
                    <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
                      Daily meal counts ({memberReport.mealsByDay.length} days)
                    </summary>
                    <div className="mt-2 max-h-44 overflow-y-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Date</TableHead>
                            <TableHead className="text-right">Count</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {memberReport.mealsByDay.map((d) => (
                            <TableRow key={d.date}>
                              <TableCell>{formatDate(d.date)}</TableCell>
                              <TableCell className="text-right tabular-nums">{formatNumber(d.dailyCount)}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </details>
                ) : null}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
