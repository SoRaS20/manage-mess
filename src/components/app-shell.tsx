import type { ReactNode } from 'react'
import { Link, useLocation } from '@tanstack/react-router'
import { Bell, CalendarRange, CircleUserRound, House, Lock, MessageCircle, Plus, Scale, Settings, ShieldCheck, Users, Utensils, Wallet, type LucideIcon } from 'lucide-react'
import { useChats, useDeviceAlerts, useNotifications } from '@/api/hooks'
import { AlertSounds } from '@/components/alert-sounds'
import { ConsentPrompt } from '@/components/consent-dialog'
import { CountBadge, countLabel } from '@/components/count-badge'
import { EntrySheetProvider, useEntrySheet } from '@/components/entry-sheet'
import { MonthSelect } from '@/components/month-select'
import { Button } from '@/components/ui/button'
import { monthLabel } from '@/lib/format'
import { needsAttention } from '@/lib/notices'
import { useMess } from '@/lib/mess'
import { useSelectedMonth } from '@/lib/month'
import { useUser } from '@/lib/session'
import { cn } from '@/lib/utils'
import type { SessionUser } from '@/server/session'

type NavItem = {
  to: '/' | '/meals' | '/money' | '/balances' | '/messages' | '/notifications' | '/members' | '/months' | '/settings' | '/admin' | '/account'
  label: string
  icon: LucideIcon
  /** Left out for everyone. */
  visibleTo?: (user: SessionUser | null) => boolean
}

// Everyday pages, all about the selected month.
const MAIN: NavItem[] = [
  { to: '/', label: 'Home', icon: House },
  { to: '/meals', label: 'Meals', icon: Utensils },
  { to: '/money', label: 'Money', icon: Wallet },
  { to: '/balances', label: 'Balances', icon: Scale },
]

// On phones the first is in the bottom bar and the second is the bell at the top.
const INBOX: NavItem[] = [
  { to: '/messages', label: 'Messages', icon: MessageCircle },
  { to: '/notifications', label: 'Notifications', icon: Bell },
]

// Occasional pages. On phones these are reached from Account.
const SETUP: NavItem[] = [
  { to: '/members', label: 'Members', icon: Users },
  { to: '/months', label: 'Months', icon: CalendarRange },
  { to: '/settings', label: 'Settings', icon: Settings, visibleTo: (user) => user?.role === 'ADMIN' },
  { to: '/admin', label: 'Admin dashboard', icon: ShieldCheck, visibleTo: (user) => !!user?.isAppAdmin },
  { to: '/account', label: 'Account', icon: CircleUserRound },
]

// Balances isn't here: on phones it opens from Home and Money.
const BOTTOM_BAR: NavItem[] = [MAIN[0], MAIN[1], MAIN[2], { ...INBOX[0], label: 'Chat' }]

/** How many things are new behind each menu item. */
function useNewCounts(): Partial<Record<NavItem['to'], number>> {
  const { data: chats = [] } = useChats()
  const { data: notifications = [] } = useNotifications()
  return {
    '/messages': chats.reduce((sum, chat) => sum + chat.unread, 0),
    '/notifications': notifications.filter(needsAttention).length,
  }
}

export function AppShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const showsMonth = MAIN.some((item) => item.to === pathname)
  // Checked whenever the app opens, so alerts carry on after signing in again.
  useDeviceAlerts()

  return (
    <EntrySheetProvider>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-card focus:px-4 focus:py-2">
        Skip to content
      </a>
      <Sidebar />
      <TopBar showsMonth={showsMonth} />
      <main id="main" className="px-4 pt-4 pb-28 md:ml-60 md:px-8 md:pt-8 md:pb-12">
        <div className="mx-auto w-full max-w-4xl">
          {showsMonth ? <ClosedNotice /> : null}
          {children}
        </div>
      </main>
      <BottomBar />
      <ConsentPrompt />
      <AlertSounds />
    </EntrySheetProvider>
  )
}

function Sidebar() {
  const { canAdd, openEntry } = useEntrySheet()
  const mess = useMess()
  const user = useUser()
  const newCounts = useNewCounts()
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col gap-4 overflow-y-auto border-r bg-card p-4 md:flex">
      <p className="shrink-0 truncate px-3 pt-1 text-lg font-bold tracking-tight" title={mess.name}>
        {mess.name}
      </p>
      <MonthPicker className="w-full" />
      <Button size="lg" onClick={() => openEntry()} disabled={!canAdd}>
        <Plus /> Add
      </Button>
      <nav aria-label="Main" className="flex flex-1 flex-col gap-1">
        {[...MAIN, ...INBOX].map((item) => (
          <SidebarLink key={item.to} item={item} count={newCounts[item.to]} />
        ))}
        <div className="mt-auto flex flex-col gap-1 border-t pt-4">
          {SETUP.filter((item) => item.visibleTo?.(user) ?? true).map((item) => (
            <SidebarLink key={item.to} item={item} />
          ))}
        </div>
      </nav>
    </aside>
  )
}

function SidebarLink({ item: { to, label, icon: Icon }, count = 0 }: { item: NavItem; count?: number }) {
  return (
    <Link
      to={to}
      activeOptions={{ exact: to === '/', includeSearch: false }}
      aria-label={countLabel(label, count)}
      className="flex min-h-10 shrink-0 items-center gap-3 rounded-lg px-3 font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
      activeProps={{ className: 'bg-accent text-accent-foreground hover:bg-accent hover:text-accent-foreground' }}
    >
      <Icon className="size-5" />
      {label}
      <CountBadge count={count} className="ml-auto" />
    </Link>
  )
}

function TopBar({ showsMonth }: { showsMonth: boolean }) {
  const user = useUser()
  const mess = useMess()
  const newCount = useNewCounts()['/notifications'] ?? 0
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b bg-card px-4 md:hidden">
      {showsMonth ? (
        <MonthPicker className="-ml-2 border-transparent text-base font-semibold" />
      ) : (
        <Link to="/" className="truncate font-bold tracking-tight">
          {mess.name}
        </Link>
      )}
      <div className="-mr-1 flex shrink-0 items-center gap-1">
        <Link
          to="/notifications"
          aria-label={countLabel('Notifications', newCount)}
          className="relative flex size-11 items-center justify-center rounded-full text-muted-foreground"
          activeProps={{ className: 'text-primary' }}
        >
          <Bell className="size-5" />
          <CountBadge count={newCount} className="absolute top-1 right-0.5" />
        </Link>
        <Link to="/account" aria-label="Account, members and months" className="flex size-11 items-center justify-center rounded-full">
          <span className="flex size-9 items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-foreground">{user?.username.charAt(0).toUpperCase()}</span>
        </Link>
      </div>
    </header>
  )
}

function BottomBar() {
  const { canAdd, openEntry } = useEntrySheet()
  const newCounts = useNewCounts()
  const [home, meals, money, chat] = BOTTOM_BAR.map((item) => <BottomLink key={item.to} item={item} count={newCounts[item.to]} />)
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
      {home}
      {meals}
      <button type="button" onClick={() => openEntry()} disabled={!canAdd} aria-label="Add bazar, bill or payment" className="group flex h-16 items-center justify-center disabled:opacity-40">
        <span className="flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground group-active:scale-95">
          <Plus className="size-6" />
        </span>
      </button>
      {money}
      {chat}
    </nav>
  )
}

function BottomLink({ item: { to, label, icon: Icon }, count = 0 }: { item: NavItem; count?: number }) {
  return (
    <Link
      to={to}
      activeOptions={{ exact: to === '/', includeSearch: false }}
      aria-label={countLabel(label, count)}
      className="flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium text-muted-foreground"
      activeProps={{ className: 'text-primary' }}
    >
      <span className="relative">
        <Icon className="size-5" />
        <CountBadge count={count} className="absolute -top-2 left-3" />
      </span>
      {label}
    </Link>
  )
}

function MonthPicker({ className }: { className?: string }) {
  const { months, month } = useSelectedMonth()
  if (!months?.length || !month) return <span className={cn('h-11', className)} />
  return <MonthSelect months={months} value={month.id} className={className} />
}

function ClosedNotice() {
  const { month } = useSelectedMonth()
  const isAdmin = useUser()?.role === 'ADMIN'
  if (!month?.closed) return null
  return (
    <p className="mb-5 flex items-center gap-3 rounded-2xl bg-warning/15 px-4 py-3 text-sm text-warning">
      <Lock className="size-4 shrink-0" />
      <span>
        {monthLabel(month)} is closed, so nothing can be changed.{' '}
        {isAdmin ? (
          <Link to="/months" className="font-semibold underline underline-offset-2">
            Reopen it in Months
          </Link>
        ) : (
          'Ask an admin if something needs correcting.'
        )}
      </span>
    </p>
  )
}
