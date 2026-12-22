import { useMemo, useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { CalendarRange, Plus } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  useCloseMonth,
  useCreateMonth,
  useDeleteMonth,
  useMembers,
  useMonths,
  useReopenMonth,
  useSetManager,
  useUpdateMonth,
} from '@/api/hooks'
import type { Month } from '@/api/types'
import { useAuthStore } from '@/store/auth'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Field, FormDialog } from '@/components/form-dialog'
import { QueryError } from '@/components/query-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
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
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Input } from '@/components/ui/input'
import { Lock, LockOpen, Pencil, Trash2 } from 'lucide-react'
import { MONTH_NAMES, monthLabel, monthShort } from '@/lib/format'
import { useResetOnOpen } from '@/lib/use-reset-on-open'

export const Route = createFileRoute('/months/')({
  component: MonthsPage,
})

const createMonthSchema = z.object({
  year: z
    .string()
    .trim()
    .min(1, 'Year is required')
    .refine((v) => {
      const n = Number(v)
      return Number.isInteger(n) && n >= 2000 && n <= 2100
    }, 'Year must be 2000-2100'),
  monthNo: z.string().min(1, 'Month is required'),
})

function MonthDialog({
  open,
  edit,
  onOpenChange,
}: {
  open: boolean
  edit: Month | null
  onOpenChange: (v: boolean) => void
}) {
  const createMonth = useCreateMonth()
  const updateMonth = useUpdateMonth()
  const currentYear = new Date().getFullYear()
  const form = useForm<z.infer<typeof createMonthSchema>>({
    resolver: zodResolver(createMonthSchema),
    values: edit
      ? { year: String(edit.year), monthNo: String(edit.monthNo) }
      : { year: String(currentYear), monthNo: String(new Date().getMonth() + 1) },
  })
  useResetOnOpen(form.reset, open)

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={edit ? 'Edit month' : 'Create month'}
      description={edit ? 'Update the year and month.' : 'Open a new billing month. Duplicate (year, month) returns the existing month.'}
      submitLabel={edit ? 'Save changes' : 'Create'}
      submitting={createMonth.isPending || updateMonth.isPending}
      onSubmit={form.handleSubmit(async (values) => {
        const payload = { year: Number(values.year), monthNo: Number(values.monthNo) }
        if (edit) {
          await updateMonth.mutateAsync({ id: edit.id, data: payload })
        } else {
          await createMonth.mutateAsync(payload)
        }
        form.reset()
        onOpenChange(false)
      })}
    >
      <Field label="Year" error={form.formState.errors.year?.message}>
        <Input type="number" {...form.register('year')} />
      </Field>
      <Field label="Month" error={form.formState.errors.monthNo?.message}>
        <Select
          items={MONTH_NAMES.map((name, i) => ({ value: String(i + 1), label: name }))}
          value={form.watch('monthNo')}
          onValueChange={(v) => form.setValue('monthNo', v ?? '', { shouldValidate: true })}
        >
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Month" />
          </SelectTrigger>
          <SelectContent>
            {MONTH_NAMES.map((name, i) => (
              <SelectItem key={i + 1} value={String(i + 1)}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    </FormDialog>
  )
}

function MonthsPage() {
  const { data: months, isLoading, isLoadingError, refetch } = useMonths()
  const { data: members } = useMembers()
  const user = useAuthStore((s) => s.user)
  const isAdmin = user?.role === 'ADMIN'
  const [dialog, setDialog] = useState<{ open: boolean; edit: Month | null }>({ open: false, edit: null })
  const [deleteTarget, setDeleteTarget] = useState<number | null>(null)
  const [closeTarget, setCloseTarget] = useState<{ id: number; label: string } | null>(null)
  const [managerConfirm, setManagerConfirm] = useState<{ monthId: number; memberId: number; monthLabel: string; currentManagerName: string | null } | null>(null)

  const closeMonth = useCloseMonth()
  const reopenMonth = useReopenMonth()
  const setManager = useSetManager()
  const deleteMonth = useDeleteMonth()

  const sorted = useMemo(() => {
    const list = [...(months ?? [])]
    list.sort((a, b) => b.year - a.year || b.monthNo - a.monthNo)
    return list
  }, [months])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Months</h1>
          <p className="text-sm text-muted-foreground">Open, close and manage billing months.</p>
        </div>
        {isAdmin && (
          <Button onClick={() => setDialog({ open: true, edit: null })}>
            <Plus /> New month
          </Button>
        )}
      </div>

      <Card>
        <CardContent className="pt-6">
          {isLoadingError ? (
            <QueryError what="months" onRetry={refetch} />
          ) : isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-9 w-full" />
              ))}
            </div>
          ) : sorted.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No months yet. Create one to get started.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="font-semibold">Month</TableHead>
                  <TableHead className="w-28 font-semibold">Status</TableHead>
                  <TableHead className="w-48 font-semibold">Manager</TableHead>
                  <TableHead className="w-56 text-right font-semibold">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sorted.map((m) => (
                  <TableRow key={m.id} className="transition-colors hover:bg-muted/30">
                    <TableCell>
                      <Link to="/months/$monthId" params={{ monthId: String(m.id) } as any} className="font-medium text-primary hover:underline">
                        <CalendarRange className="mr-2 inline size-3.5" />
                        {monthShort(m.year, m.monthNo)}
                      </Link>
                      <span className="ml-1 text-xs text-muted-foreground">#{m.id}</span>
                    </TableCell>
                    <TableCell>
                      {m.closed ? <Badge variant="destructive">Closed</Badge> : <Badge variant="secondary">Open</Badge>}
                    </TableCell>
                    <TableCell>
                      <Select
                        items={members?.filter((mb) => mb.active).map((mb) => ({ value: mb.id, label: mb.name }))}
                        value={m.managerId ?? undefined}
                        onValueChange={(v) => {
                          if (v === null) return
                          const currentManager = m.managerId ? members?.find((mb) => mb.id === m.managerId) : null
                          setManagerConfirm({
                            monthId: m.id,
                            memberId: v,
                            monthLabel: monthShort(m.year, m.monthNo),
                            currentManagerName: currentManager?.name ?? null,
                          })
                        }}
                        disabled={m.closed || !isAdmin}
                      >
                        <SelectTrigger size="sm" className="w-full">
                          <SelectValue placeholder="No manager" />
                        </SelectTrigger>
                        <SelectContent>
                          {members
                            ?.filter((mb) => mb.active)
                            .map((mb) => (
                              <SelectItem key={mb.id} value={mb.id}>
                                {mb.name}
                              </SelectItem>
                            ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell>
                      {isAdmin ? (
                        <div className="flex justify-end gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => (m.closed ? reopenMonth.mutate(m.id) : setCloseTarget({ id: m.id, label: monthLabel(m.year, m.monthNo) }))}
                            disabled={closeMonth.isPending || reopenMonth.isPending || setManager.isPending}
                          >
                            {m.closed ? (
                              <>
                                <LockOpen /> Reopen
                              </>
                            ) : (
                              <>
                                <Lock /> Close
                              </>
                            )}
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => setDialog({ open: true, edit: m })}>
                            <Pencil />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => setDeleteTarget(m.id)}>
                            <Trash2 className="text-destructive" />
                          </Button>
                        </div>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <MonthDialog open={dialog.open} edit={dialog.edit} onOpenChange={(v) => setDialog((d) => ({ ...d, open: v }))} />

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title="Delete month"
        description="This removes the month and its meals, bazar, expenses, deposits and rents. This cannot be undone."
        submitting={deleteMonth.isPending}
        onConfirm={async () => {
          if (deleteTarget === null) return
          await deleteMonth.mutateAsync(deleteTarget)
          setDeleteTarget(null)
        }}
      />

      <ConfirmDialog
        open={closeTarget !== null}
        onOpenChange={(v) => !v && setCloseTarget(null)}
        title={`Close ${closeTarget?.label ?? 'month'}?`}
        description="Meals and money entries will be locked. Anything still pending won't count in the report, so approve or reject it first. You can reopen the month later."
        confirmLabel="Close month"
        confirmVariant="default"
        submitting={closeMonth.isPending}
        onConfirm={async () => {
          if (!closeTarget) return
          await closeMonth.mutateAsync(closeTarget.id)
          setCloseTarget(null)
        }}
      />

      <ConfirmDialog
        open={managerConfirm !== null}
        onOpenChange={(v) => !v && setManagerConfirm(null)}
        title={managerConfirm?.currentManagerName ? 'Change Manager' : 'Assign Manager'}
        description={
          managerConfirm
            ? managerConfirm.currentManagerName
              ? `Change manager for ${managerConfirm.monthLabel} from ${managerConfirm.currentManagerName} to ${members?.find((mb) => mb.id === managerConfirm.memberId)?.name}?`
              : `Assign ${members?.find((mb) => mb.id === managerConfirm.memberId)?.name} as manager for ${managerConfirm.monthLabel}?`
            : undefined
        }
        confirmLabel={managerConfirm?.currentManagerName ? 'Change manager' : 'Assign manager'}
        confirmVariant="default"
        submitting={setManager.isPending}
        onConfirm={async () => {
          if (!managerConfirm) return
          await setManager.mutateAsync({ monthId: managerConfirm.monthId, memberId: managerConfirm.memberId })
          setManagerConfirm(null)
        }}
      />
    </div>
  )
}