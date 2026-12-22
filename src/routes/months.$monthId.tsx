import { useState, useEffect } from 'react'
import { createFileRoute, useLocation, useNavigate } from '@tanstack/react-router'
import { zodValidator } from '@tanstack/zod-adapter'
import { CalendarDays, Lock, LockOpen } from 'lucide-react'
import { z } from 'zod'
import { useCloseMonth, useMonth, useMembers, useReopenMonth, useSetManager } from '@/api/hooks'
import { useAuthStore } from '@/store/auth'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { MealsGrid } from '@/components/meals-grid'
import { LedgerFeed } from '@/components/ledger-feed'
import { BazarLedger, DepositsLedger, ExpensesLedger, PreviousBalancesLedger, RentsLedger } from '@/components/ledgers'
import { QueryError } from '@/components/query-state'
import { ReportsTab } from '@/components/reports-tab'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { monthLabel } from '@/lib/format'


const monthDetailSearchSchema = z.object({
  tab: z.enum(['meals', 'bazar', 'expenses', 'deposits', 'rents', 'previous', 'ledger', 'reports']).optional(),
})

export const Route = createFileRoute('/months/$monthId')({
  validateSearch: zodValidator(monthDetailSearchSchema),
  component: MonthDetailPage,
})

function MonthDetailPage() {
  const { monthId } = Route.useParams()
  const id = Number(monthId)
  const location = useLocation()
  const tab = (location.search as { tab?: string })?.tab
  const navigate = useNavigate()

  const [activeTab, setActiveTab] = useState(tab ?? 'meals')

  useEffect(() => {
    if (tab && tab !== activeTab) {
      setActiveTab(tab)
    }
  }, [tab])

  const setTab = (newTab: string) => {
    setActiveTab(newTab)
    navigate({
      to: '/months/$monthId',
      params: { monthId: String(id) } as any,
      search: { tab: newTab } as any,
      replace: true,
    })
  }

  const { data: month, isLoading, isLoadingError, refetch } = useMonth(id)
  const { data: members } = useMembers()

  const closeMonth = useCloseMonth()
  const reopenMonth = useReopenMonth()
  const setManager = useSetManager()

  const user = useAuthStore((s) => s.user)
  const isAdmin = user?.role === 'ADMIN'

  const [closeConfirm, setCloseConfirm] = useState(false)
  const [managerConfirm, setManagerConfirm] = useState<{ memberId: number; currentManagerName: string | null } | null>(null)

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-72 w-full" />
      </div>
    )
  }

  if (isLoadingError) return <QueryError what="this month" onRetry={refetch} />

  if (!month) {
    return (
      <div className="py-16 text-center text-sm text-muted-foreground">
        This month doesn't exist. It may have been deleted.
      </div>
    )
  }

  const closed = month.closed
  const activeMemberCount = members?.filter((m) => m.active).length

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <CalendarDays className="size-5 text-muted-foreground" />
            <h1 className="text-2xl font-semibold">{monthLabel(month.year, month.monthNo)}</h1>
            {closed ? <Badge variant="destructive">Closed</Badge> : <Badge variant="secondary">Open</Badge>}
            {activeMemberCount !== undefined ? <Badge variant="outline">{activeMemberCount} members</Badge> : null}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Manager:
            <span className="ml-2 inline-block align-middle">
              <Select
                items={members?.filter((m) => m.active).map((m) => ({ value: m.id, label: m.name }))}
                value={month.managerId ?? 0}
                onValueChange={(v) => {
                  if (v === null) return
                  const currentManager = month.managerId ? members?.find((m) => m.id === month.managerId) : null
                  setManagerConfirm({
                    memberId: v,
                    currentManagerName: currentManager?.name ?? null,
                  })
                }}
                disabled={closed || !isAdmin}
              >
                <SelectTrigger size="sm" className="h-6 min-w-28 px-2 text-xs">
                  <SelectValue placeholder="Not assigned" />
                </SelectTrigger>
                <SelectContent>
                  {members
                    ?.filter((m) => m.active)
                    .map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </span>
          </p>
        </div>
        {isAdmin && (
          <Button
            variant={closed ? 'outline' : 'default'}
            onClick={() => (closed ? reopenMonth.mutate(id) : setCloseConfirm(true))}
            disabled={closeMonth.isPending || reopenMonth.isPending}
          >
            {closed ? (
              <>
                <LockOpen /> Reopen month
              </>
            ) : (
              <>
                <Lock /> Close month
              </>
            )}
          </Button>
        )}
      </div>

      {closed ? (
        <div className="flex items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-800/40 dark:bg-amber-950/50 dark:text-amber-300">
          <Lock className="size-4 flex-shrink-0" />
          <p>This month is closed, so its records can't be changed. {isAdmin ? 'Reopen it to make edits.' : 'Ask an admin to reopen it if something needs correcting.'}</p>
        </div>
      ) : null}

      <Tabs value={activeTab} onValueChange={setTab}>
        <TabsList className="w-full max-w-full justify-start overflow-x-auto">
          <TabsTrigger value="meals" className="flex-none">Meals</TabsTrigger>
          <TabsTrigger value="bazar" className="flex-none">Bazar</TabsTrigger>
          <TabsTrigger value="expenses" className="flex-none">Expenses</TabsTrigger>
          <TabsTrigger value="deposits" className="flex-none">Deposits</TabsTrigger>
          <TabsTrigger value="rents" className="flex-none">Rents</TabsTrigger>
          <TabsTrigger value="previous" className="flex-none">Prev Bal</TabsTrigger>
          <TabsTrigger value="ledger" className="flex-none">Ledger</TabsTrigger>
          <TabsTrigger value="reports" className="flex-none">Reports</TabsTrigger>
        </TabsList>
        <TabsContent value="meals">
          <MealsGrid monthId={id} year={month.year} monthNo={month.monthNo} closed={closed} managerId={month.managerId ?? null} />
        </TabsContent>
        <TabsContent value="bazar">
          <BazarLedger monthId={id} closed={closed} managerId={month.managerId ?? null} />
        </TabsContent>
        <TabsContent value="expenses">
          <ExpensesLedger monthId={id} closed={closed} managerId={month.managerId ?? null} />
        </TabsContent>
        <TabsContent value="deposits">
          <DepositsLedger monthId={id} closed={closed} managerId={month.managerId ?? null} />
        </TabsContent>
        <TabsContent value="rents">
          <RentsLedger monthId={id} closed={closed} managerId={month.managerId ?? null} />
        </TabsContent>
        <TabsContent value="previous">
          <PreviousBalancesLedger monthId={id} closed={closed} managerId={month.managerId ?? null} />
        </TabsContent>
        <TabsContent value="ledger">
          <LedgerFeed monthId={id} />
        </TabsContent>
        <TabsContent value="reports">
          <ReportsTab monthId={id} />
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={closeConfirm}
        onOpenChange={setCloseConfirm}
        title={`Close ${monthLabel(month.year, month.monthNo)}?`}
        description="Meals and money entries will be locked. Anything still pending won't count in the report, so approve or reject it first. You can reopen the month later."
        confirmLabel="Close month"
        confirmVariant="default"
        submitting={closeMonth.isPending}
        onConfirm={async () => {
          await closeMonth.mutateAsync(id)
          setCloseConfirm(false)
        }}
      />

      <ConfirmDialog
        open={managerConfirm !== null}
        onOpenChange={(v) => !v && setManagerConfirm(null)}
        title={managerConfirm?.currentManagerName ? 'Change Manager' : 'Assign Manager'}
        description={
          managerConfirm
            ? managerConfirm.currentManagerName
              ? `Change manager for ${monthLabel(month.year, month.monthNo)} from ${managerConfirm.currentManagerName} to ${members?.find((m) => m.id === managerConfirm.memberId)?.name}?`
              : `Assign ${members?.find((m) => m.id === managerConfirm.memberId)?.name} as manager for ${monthLabel(month.year, month.monthNo)}?`
            : undefined
        }
        confirmLabel={managerConfirm?.currentManagerName ? 'Change manager' : 'Assign manager'}
        confirmVariant="default"
        submitting={setManager.isPending}
        onConfirm={async () => {
          if (!managerConfirm) return
          await setManager.mutateAsync({ monthId: id, memberId: managerConfirm.memberId })
          setManagerConfirm(null)
        }}
      />
    </div>
  )
}