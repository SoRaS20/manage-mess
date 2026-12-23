import { useState, useSyncExternalStore } from 'react'
import { Link, createFileRoute, useNavigate, useRouter } from '@tanstack/react-router'
import { useMutation, useQuery } from '@tanstack/react-query'
import { CalendarRange, ChevronRight, KeyRound, LogOut, MonitorSmartphone, Settings, ShieldCheck, Users } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMembers, useMonthlyReport } from '@/api/hooks'
import type { Month } from '@/api/types'
import { DeviceAlertsSetting } from '@/components/device-alerts'
import { Choice, DialogForm, Field } from '@/components/form'
import { NetDue } from '@/components/net-due'
import { Avatar, LoadingRows, PageHeader, Section } from '@/components/page'
import { QueryError } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { forgetDevice } from '@/lib/device-alerts'
import { monthLabel } from '@/lib/format'
import { sortMonths, useSelectedMonth } from '@/lib/month'
import { queryClient } from '@/lib/query'
import { useUser } from '@/lib/session'
import { playSound, setSoundsOn, soundsOn, subscribeToSounds } from '@/lib/sounds'
import { useTheme } from '@/providers/theme-provider'
import { changePasswordServerFn, listSessionsServerFn, logoutServerFn, revokeOtherSessionsServerFn, revokeSessionServerFn } from '@/server/auth'

export const Route = createFileRoute('/account')({
  component: AccountPage,
})

const rowClass = 'flex min-h-14 w-full items-center gap-3 border-b px-4 text-left font-medium last:border-0 hover:bg-muted/60 focus-visible:bg-muted focus-visible:outline-none [&>svg]:size-5 [&>svg]:shrink-0 [&>svg]:text-muted-foreground'

function AccountPage() {
  const user = useUser()
  const router = useRouter()
  const { theme, setTheme } = useTheme()
  const sounds = useSyncExternalStore(subscribeToSounds, soundsOn, () => true)
  const { data: members } = useMembers()
  const [dialog, setDialog] = useState<'password' | 'devices' | null>(null)
  const member = members?.find((m) => m.id === user?.memberId)

  const signOut = useMutation({
    mutationFn: async () => {
      await logoutServerFn()
      await forgetDevice().catch(() => {})
    },
    onSuccess: async () => {
      queryClient.clear()
      await router.navigate({ to: '/login', search: { redirect: '/' } })
    },
    onError: () => toast.error("Couldn't sign out. Check your connection and try again."),
  })

  return (
    <>
      <PageHeader title="Account" />
      <Section>
        <div className="flex items-center gap-4 px-4 py-4">
          <Avatar name={member?.name ?? user?.username ?? '?'} className="size-12 text-lg" />
          <div className="min-w-0">
            <p className="truncate font-semibold">{member?.name ?? user?.username}</p>
            <p className="truncate text-sm text-muted-foreground">
              {[`Signed in as ${user?.username}`, user?.role === 'ADMIN' ? 'Admin' : null, user?.mess.name].filter(Boolean).join(' · ')}
            </p>
          </div>
        </div>
      </Section>

      <Section className="md:hidden">
        <Link to="/members" className={rowClass}>
          <Users /> <span className="flex-1">Members</span> <ChevronRight />
        </Link>
        <Link to="/months" className={rowClass}>
          <CalendarRange /> <span className="flex-1">Months</span> <ChevronRight />
        </Link>
        {user?.role === 'ADMIN' ? (
          <Link to="/settings" className={rowClass}>
            <Settings /> <span className="flex-1">Settings</span> <ChevronRight />
          </Link>
        ) : null}
        {user?.isAppAdmin ? (
          <Link to="/admin" className={rowClass}>
            <ShieldCheck /> <span className="flex-1">Admin dashboard</span> <ChevronRight />
          </Link>
        ) : null}
      </Section>

      {member ? <MyMonths memberId={member.id} /> : null}

      <div className="mb-6 space-y-5">
        <Choice
          label="Appearance"
          fill
          options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'system', label: 'Same as device' }]}
          value={theme}
          onChange={setTheme}
        />
        <Choice
          label="Sound for new messages and notifications"
          fill
          options={[{ value: 'on', label: 'On' }, { value: 'off', label: 'Off' }]}
          value={sounds ? 'on' : 'off'}
          onChange={(v) => {
            setSoundsOn(v === 'on')
            playSound('notification')
          }}
        />
        <DeviceAlertsSetting />
      </div>

      <Section>
        <button type="button" className={rowClass} onClick={() => setDialog('password')}>
          <KeyRound /> <span className="flex-1">Change password</span> <ChevronRight />
        </button>
        <button type="button" className={rowClass} onClick={() => setDialog('devices')}>
          <MonitorSmartphone /> <span className="flex-1">Where you're signed in</span> <ChevronRight />
        </button>
        <button type="button" className={rowClass} onClick={() => signOut.mutate()} disabled={signOut.isPending}>
          <LogOut /> Sign out
        </button>
      </Section>

      <Dialog open={dialog === 'password'} onOpenChange={(open) => !open && setDialog(null)} title="Change password" description="You'll be signed out on your other devices.">
        <PasswordForm onDone={() => setDialog(null)} />
      </Dialog>
      <Dialog open={dialog === 'devices'} onOpenChange={(open) => !open && setDialog(null)} title="Where you're signed in">
        <Devices />
      </Dialog>
    </>
  )
}

function MyMonths({ memberId }: { memberId: number }) {
  const { months } = useSelectedMonth()
  if (!months?.length) return null
  return (
    <Section title="My months">
      <ul>
        {sortMonths(months).map((month) => (
          <MyMonth key={month.id} month={month} memberId={memberId} />
        ))}
      </ul>
    </Section>
  )
}

function MyMonth({ month, memberId }: { month: Month; memberId: number }) {
  const navigate = useNavigate()
  const { data: report, isLoadingError } = useMonthlyReport(month.id)
  const mine = report?.members.find((m) => m.memberId === memberId)
  if (report && !mine) return null

  return (
    <li className="border-b last:border-0">
      <button type="button" className={rowClass} onClick={() => void navigate({ to: '/balances', search: { month: month.id } })}>
        <span className="flex-1">{monthLabel(month)}</span>
        {mine ? <NetDue amount={mine.netDue} /> : isLoadingError ? <span className="text-sm text-muted-foreground">Couldn't load</span> : <Skeleton className="h-5 w-24" />}
        <ChevronRight />
      </button>
    </li>
  )
}

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword: z.string().min(6, 'Use at least 6 characters'),
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, { message: "This doesn't match the new password", path: ['confirmPassword'] })

function PasswordForm({ onDone }: { onDone: () => void }) {
  const form = useForm<z.infer<typeof passwordSchema>>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  })
  const { errors, isSubmitting } = form.formState

  return (
    <DialogForm
      submitLabel="Change password"
      submitting={isSubmitting}
      onSubmit={form.handleSubmit(async ({ currentPassword, newPassword }) => {
        try {
          await changePasswordServerFn({ data: { currentPassword, newPassword } })
        } catch (error) {
          return form.setError('currentPassword', { message: error instanceof Error ? error.message : "Couldn't change the password. Try again." })
        }
        toast.success('Password changed')
        onDone()
      })}
    >
      <Field label="Current password" error={errors.currentPassword?.message}>
        <Input type="password" autoComplete="current-password" {...form.register('currentPassword')} />
      </Field>
      <Field label="New password" error={errors.newPassword?.message}>
        <Input type="password" autoComplete="new-password" {...form.register('newPassword')} />
      </Field>
      <Field label="New password again" error={errors.confirmPassword?.message}>
        <Input type="password" autoComplete="new-password" {...form.register('confirmPassword')} />
      </Field>
    </DialogForm>
  )
}

function deviceName(userAgent: string | null): string {
  if (!userAgent) return 'Unknown device'
  const device = /iphone|ipad/i.test(userAgent) ? 'iPhone or iPad' : /android/i.test(userAgent) ? 'Android phone' : /windows/i.test(userAgent) ? 'Windows' : /mac os/i.test(userAgent) ? 'Mac' : 'Other device'
  const browser = [['Edge', /edg/i], ['Chrome', /chrome|crios/i], ['Firefox', /firefox|fxios/i], ['Safari', /safari/i]] as const
  return [browser.find(([, pattern]) => pattern.test(userAgent))?.[0], device].filter(Boolean).join(' on ')
}

function Devices() {
  const { data: sessions, isError, refetch } = useQuery({ queryKey: ['devices'], queryFn: () => listSessionsServerFn(), staleTime: 0 })
  const signOutDevice = useMutation({
    mutationFn: async (sessionId: number | 'others') => (sessionId === 'others' ? revokeOtherSessionsServerFn() : revokeSessionServerFn({ data: { sessionId } })),
    onSuccess: () => {
      toast.success('Signed out')
      void refetch()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  if (isError) return <DialogBody><QueryError what="your devices" onRetry={refetch} /></DialogBody>
  if (!sessions) return <DialogBody><LoadingRows rows={2} /></DialogBody>

  return (
    <DialogBody>
      <ul>
        {sessions.map((s) => (
          <li key={s.id} className="flex items-center gap-3 border-b py-3 last:border-0">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{deviceName(s.userAgent)}</p>
              <p className="text-sm text-muted-foreground">{s.isCurrent ? 'This device' : `Last used ${new Date(s.lastActiveAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`}</p>
            </div>
            {s.isCurrent ? null : (
              <Button variant="outline" size="sm" disabled={signOutDevice.isPending} onClick={() => signOutDevice.mutate(s.id)}>
                Sign out
              </Button>
            )}
          </li>
        ))}
      </ul>
      {sessions.length > 2 ? (
        <Button variant="destructive" className="w-full" disabled={signOutDevice.isPending} onClick={() => signOutDevice.mutate('others')}>
          Sign out everywhere else
        </Button>
      ) : null}
    </DialogBody>
  )
}
