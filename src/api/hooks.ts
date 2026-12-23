import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { toast } from 'sonner'
import { createInvite, deleteInvite, getAppOverview, resetManagerPassword } from '@/server/admin'
import { approveBazar, createBazar, deleteBazar, rejectBazar, updateBazar } from '@/server/bazar'
import { createDeposit, deleteDeposit, updateDeposit } from '@/server/deposits'
import { approveExpense, createExpense, deleteExpense, rejectExpense, updateExpense } from '@/server/expenses'
import { getLedgerByMonth } from '@/server/ledger'
import { approveMeal, approvePendingMeals, fillDayMeals, getMealsByMonth, rejectMeal, setMeal } from '@/server/meals'
import { createMember, listMembers, resetMemberPassword, setMemberAdmin, toggleMemberActive, updateMember } from '@/server/members'
import { listChats, listMessages, markChatRead, sendMessage } from '@/server/messages'
import { closeMonth, createMonth, deleteMonth, listMonths, reopenMonth, setManager, updateMonth } from '@/server/months'
import { answerNotice, listNotifications, listSentNotices, markNotificationsRead, messageAdmins, sendAnnouncement } from '@/server/notifications'
import { setPreviousBalances } from '@/server/previousBalances'
import { setRents } from '@/server/rents'
import { getMonthlyReport } from '@/server/reports'
import { updateMess } from '@/server/mess'
import type { MealCounts } from '@/lib/meals'
import { chatTag, isNoticeTag } from '@/lib/push'
import { checkDeviceAlerts, clearDeviceAlerts, turnOffDeviceAlerts, turnOnDeviceAlerts } from '@/lib/device-alerts'
import { forgetUser, useUser } from '@/lib/session'
import type { Meal, Member, MemberPayload, MoneyEntryInput } from './types'

// ── Queries ────────────────────────────────────────────
// Everything about a month sits under ['month', id], so one call can refresh it all.

const monthKey = (monthId: number) => ['month', monthId] as const
const mealsKey = (monthId: number) => [...monthKey(monthId), 'meals'] as const

export const ledgerQuery = (monthId: number) => ({
  queryKey: [...monthKey(monthId), 'ledger'],
  queryFn: () => getLedgerByMonth({ data: { monthId } }),
})

export const reportQuery = (monthId: number) => ({
  queryKey: [...monthKey(monthId), 'report'],
  queryFn: () => getMonthlyReport({ data: { monthId } }),
})

export function useMonths() {
  return useQuery({ queryKey: ['months'], queryFn: () => listMonths({ data: {} }) })
}

export function useMembers() {
  return useQuery({ queryKey: ['members'], queryFn: () => listMembers({ data: {} }) })
}

export function useMeals(monthId: number) {
  return useQuery({ queryKey: mealsKey(monthId), queryFn: () => getMealsByMonth({ data: { monthId } }) })
}

export function useLedger(monthId: number) {
  return useQuery(ledgerQuery(monthId))
}

export function useMonthlyReport(monthId: number) {
  return useQuery(reportQuery(monthId))
}

const appKey = ['app'] as const

/** Every mess, and the usernames waiting to be used. For whoever runs the app. */
export function useAppOverview() {
  return useQuery({ queryKey: appKey, queryFn: () => getAppOverview() })
}

const notificationsKey = ['notifications'] as const

/** Checked every minute while the app is open, and again on returning to it. */
export function useNotifications() {
  return useQuery({ queryKey: notificationsKey, queryFn: () => listNotifications({ data: {} }), refetchInterval: 60_000, refetchOnWindowFocus: true })
}

export function useSentNotices() {
  return useQuery({ queryKey: [...notificationsKey, 'sent'], queryFn: () => listSentNotices({ data: {} }), staleTime: 0 })
}

const chatsKey = ['chats'] as const
const chatKey = (chatId: number) => ['chat', chatId] as const

/** Every chat with its latest message and unread count. Checked twice a minute while the app is open. */
export function useChats() {
  return useQuery({ queryKey: chatsKey, queryFn: () => listChats({ data: {} }), refetchInterval: 30_000, refetchOnWindowFocus: true })
}

/** An open chat, checked every few seconds. Earlier messages load a page at a time. */
export function useChat(chatId: number) {
  return useInfiniteQuery({
    queryKey: chatKey(chatId),
    queryFn: ({ pageParam }) => listMessages({ data: { chatId, before: pageParam } }),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (page) => (page.hasEarlier ? page.messages.at(-1)?.id : undefined),
    staleTime: 0,
    refetchInterval: 5_000,
    refetchOnWindowFocus: true,
  })
}

const deviceAlertsKey = ['device-alerts'] as const

/** Whether this device shows alerts while the app is closed. */
export function useDeviceAlerts() {
  const userId = useUser()?.id
  return useQuery({ queryKey: deviceAlertsKey, queryFn: () => checkDeviceAlerts(userId!), enabled: userId !== undefined && typeof window !== 'undefined', staleTime: Infinity })
}

/** Everything in a month that still needs approving or rejecting. */
export function useWaiting(monthId: number) {
  const meals = useMeals(monthId)
  const ledger = useLedger(monthId)
  const waitingMeals = (meals.data ?? []).filter((m) => m.status === 'pending').sort((a, b) => a.recordDate.localeCompare(b.recordDate))
  const waitingMoney = (ledger.data ?? []).filter((e) => e.status === 'pending')
  return {
    meals: waitingMeals,
    money: waitingMoney,
    count: waitingMeals.length + waitingMoney.length,
    isPending: meals.isPending || ledger.isPending,
    isLoadingError: meals.isLoadingError || ledger.isLoadingError,
    refetch: () => Promise.all([meals.refetch(), ledger.refetch()]),
  }
}

// ── Mutations ──────────────────────────────────────────

/** Runs a change, says what happened, and refreshes whatever it affected. */
function useAction<Input, Output>(options: {
  run: (input: Input) => Promise<Output>
  success: string | ((output: Output, input: Input) => string)
  refresh?: (queryClient: QueryClient) => Promise<unknown>
}) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: options.run,
    onSuccess: (output, input) => {
      toast.success(typeof options.success === 'string' ? options.success : options.success(output, input))
      void options.refresh?.(queryClient)
    },
    onError: (error: Error) => toast.error(error.message),
  })
}

const refreshMonth = (monthId: number) => (queryClient: QueryClient) => queryClient.invalidateQueries({ queryKey: monthKey(monthId) })

const refreshMonths = (queryClient: QueryClient) =>
  Promise.all([queryClient.invalidateQueries({ queryKey: ['months'] }), queryClient.invalidateQueries({ queryKey: ['month'] })])

// A member's status changes how every month is split.
const refreshMembers = (queryClient: QueryClient) =>
  Promise.all([queryClient.invalidateQueries({ queryKey: ['members'] }), queryClient.invalidateQueries({ queryKey: ['month'] })])

// ── Notifications ──────────────────────────────────────

const refreshNotifications = (queryClient: QueryClient) => queryClient.invalidateQueries({ queryKey: notificationsKey })

/** Happens by itself when the list is seen, so it says nothing. */
export function useMarkNotificationsRead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => markNotificationsRead(),
    onSuccess: () => {
      void clearDeviceAlerts(isNoticeTag)
      return refreshNotifications(queryClient)
    },
  })
}

export function useAnswerNotice() {
  return useAction({
    run: (data: Parameters<typeof answerNotice>[0]['data']) => answerNotice({ data }),
    success: (_output, { answer }) => (answer === 'agreed' ? 'Thanks, your agreement is saved' : 'Saved. The admins have been told.'),
    refresh: refreshNotifications,
  })
}

const sentTo = ({ count }: { count: number }) => `Sent to ${count} ${count === 1 ? 'person' : 'people'}`

export function useSendAnnouncement() {
  return useAction({ run: (data: Parameters<typeof sendAnnouncement>[0]['data']) => sendAnnouncement({ data }), success: sentTo, refresh: refreshNotifications })
}

export function useMessageAdmins() {
  return useAction({ run: (data: { body: string }) => messageAdmins({ data }), success: 'Sent to the admins' })
}

// ── Messages ───────────────────────────────────────────
// Sending and reading show in the chat itself, so neither needs a message of its own.

export function useSendMessage(chatId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: string) => sendMessage({ data: { chatId, body } }),
    onSuccess: () => Promise.all([queryClient.invalidateQueries({ queryKey: chatKey(chatId) }), queryClient.invalidateQueries({ queryKey: chatsKey })]),
    onError: (error: Error) => toast.error(error.message),
  })
}

export function useMarkChatRead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: Parameters<typeof markChatRead>[0]['data']) => markChatRead({ data }),
    onSuccess: (_, { chatId }) => {
      void clearDeviceAlerts((tag) => tag === chatTag(chatId))
      return queryClient.invalidateQueries({ queryKey: chatsKey })
    },
  })
}

export function useSetDeviceAlerts() {
  const queryClient = useQueryClient()
  const userId = useUser()?.id
  return useMutation({
    mutationFn: (on: boolean) => (on ? turnOnDeviceAlerts(userId!) : turnOffDeviceAlerts()),
    onSuccess: (_, on) => toast.success(on ? 'Alerts are on for this device' : 'Alerts are off for this device'),
    onError: (error: Error) => toast.error(error.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: deviceAlertsKey }),
  })
}

// ── Meals ──────────────────────────────────────────────

/** Saves in the background, so the counter responds at once and quick taps never overtake each other. */
export function useSetMeal(monthId: number, status: 'approved' | 'pending') {
  const queryClient = useQueryClient()
  const mutationKey = ['setMeal', monthId]
  return useMutation({
    mutationKey,
    scope: { id: mutationKey.join('-') },
    mutationFn: ({ member, recordDate, counts }: { member: Pick<Member, 'id' | 'name'>; recordDate: string; counts: MealCounts }) =>
      setMeal({ data: { memberId: member.id, monthId, recordDate, counts } }),
    onMutate: async ({ member, recordDate, counts }) => {
      await queryClient.cancelQueries({ queryKey: mealsKey(monthId) })
      queryClient.setQueryData<Meal[]>(mealsKey(monthId), (meals = []) => {
        const change = { counts, status }
        const isSame = (m: Meal) => m.memberId === member.id && m.recordDate === recordDate
        if (meals.some(isSame)) return meals.map((m) => (isSame(m) ? { ...m, ...change } : m))
        // Placeholder until the server's row arrives.
        return [...meals, { id: 0, memberId: member.id, memberName: member.name, monthId, recordDate, ...change } as Meal]
      })
    },
    onError: (error: Error) => toast.error(error.message),
    onSettled: () => {
      // Only the last of a run of taps refreshes, or older data would flash back in.
      if (queryClient.isMutating({ mutationKey }) === 1) void refreshMonth(monthId)(queryClient)
    },
  })
}

export function useFillDay(monthId: number) {
  return useAction({
    run: (data: { recordDate: string; copyFrom?: string }) => fillDayMeals({ data: { monthId, ...data } }),
    success: ({ count }) => (count === 0 ? 'Nothing to add' : `Meals added for ${count} ${count === 1 ? 'person' : 'people'}`),
    refresh: refreshMonth(monthId),
  })
}

export function useApproveAllMeals(monthId: number) {
  return useAction({
    run: () => approvePendingMeals({ data: { monthId } }),
    success: ({ count }) => `${count} ${count === 1 ? 'meal' : 'meals'} approved`,
    refresh: refreshMonth(monthId),
  })
}

// ── Money ──────────────────────────────────────────────

const REVIEW = {
  meal: { approve: approveMeal, reject: rejectMeal },
  bazar: { approve: approveBazar, reject: rejectBazar },
  expense: { approve: approveExpense, reject: rejectExpense },
}
const REMOVE = { bazar: deleteBazar, expense: deleteExpense, deposit: deleteDeposit }

export type ReviewableType = keyof typeof REVIEW

export function useReview(monthId: number) {
  return useAction({
    run: async ({ type, id, decision }: { type: ReviewableType; id: number; decision: 'approve' | 'reject' }) => REVIEW[type][decision]({ data: { id } }),
    success: (_output, { decision }) => (decision === 'approve' ? 'Approved' : 'Rejected'),
    refresh: refreshMonth(monthId),
  })
}

async function saveEntry(monthId: number, { type, id, memberId, amount, date, note, category, expenseType }: MoneyEntryInput): Promise<void> {
  const shared = { amount, description: note }

  if (type === 'expense') {
    const fields = { ...shared, category, expenseType, expenseDate: date, paidById: memberId }
    await (id ? updateExpense({ data: { id, ...fields } }) : createExpense({ data: { monthId, ...fields } }))
    return
  }

  if (memberId === null) throw new Error('Choose a member')
  if (type === 'bazar') {
    const fields = { ...shared, memberId, bazarDate: date }
    await (id ? updateBazar({ data: { id, ...fields } }) : createBazar({ data: { monthId, ...fields } }))
  } else {
    const fields = { ...shared, memberId, depositDate: date }
    await (id ? updateDeposit({ data: { id, ...fields } }) : createDeposit({ data: { monthId, ...fields } }))
  }
}

export function useSaveEntry(monthId: number, needsApproval: boolean) {
  return useAction({
    run: (entry: MoneyEntryInput) => saveEntry(monthId, entry),
    success: needsApproval ? 'Sent to the manager for approval' : 'Saved',
    refresh: refreshMonth(monthId),
  })
}

export function useDeleteEntry(monthId: number) {
  return useAction({
    run: async ({ type, id }: { type: MoneyEntryInput['type']; id: number }) => REMOVE[type]({ data: { id } }),
    success: 'Deleted',
    refresh: refreshMonth(monthId),
  })
}

export function useSetMemberAmounts(monthId: number, type: 'rent' | 'previous_balance') {
  return useAction({
    run: async (entries: Array<{ memberId: number; amount: number | null }>) =>
      (type === 'rent' ? setRents : setPreviousBalances)({ data: { monthId, entries } }),
    success: 'Saved',
    refresh: refreshMonth(monthId),
  })
}

// ── Members ────────────────────────────────────────────

export function useCreateMember() {
  return useAction({ run: (data: MemberPayload) => createMember({ data }), success: 'Member added', refresh: refreshMembers })
}

export function useUpdateMember() {
  return useAction({
    run: (data: { id: number; active?: boolean; banned?: boolean } & Partial<MemberPayload>) => updateMember({ data }),
    success: 'Member updated',
    refresh: refreshMembers,
  })
}

export function useToggleMemberActive() {
  return useAction({ run: (id: number) => toggleMemberActive({ data: { id } }), success: 'Member updated', refresh: refreshMembers })
}

export function useSetMemberAdmin() {
  return useAction({
    run: (data: { id: number; admin: boolean }) => setMemberAdmin({ data }),
    success: (_output, { admin }) => (admin ? 'Now an admin' : 'No longer an admin'),
    refresh: refreshMembers,
  })
}

export function useResetPassword() {
  return useAction({
    run: (data: { id: number; password: string }) => resetMemberPassword({ data }),
    success: 'Password reset',
  })
}

// ── Mess ───────────────────────────────────────────────

export function useSaveMess() {
  const router = useRouter()
  return useAction({
    run: (data: Parameters<typeof updateMess>[0]['data']) => updateMess({ data }),
    success: 'Settings saved',
    refresh: async (queryClient) => {
      // Settings travel with the signed-in user, and change how every open month is worked out.
      await forgetUser()
      await Promise.all([router.invalidate(), refreshMonths(queryClient)])
    },
  })
}

// ── Months ─────────────────────────────────────────────

export function useCreateMonth() {
  return useAction({
    run: async ({ managerId, ...month }: { year: number; monthNo: number; managerId?: number }) => {
      const created = await createMonth({ data: month })
      if (managerId) await setManager({ data: { monthId: created.id, memberId: managerId } })
      return created
    },
    success: 'Month started',
    refresh: refreshMonths,
  })
}

export function useUpdateMonth() {
  return useAction({ run: (data: { id: number; year: number; monthNo: number }) => updateMonth({ data }), success: 'Month updated', refresh: refreshMonths })
}

export function useSetMonthClosed() {
  return useAction({
    run: async ({ id, closed }: { id: number; closed: boolean }) => (closed ? closeMonth : reopenMonth)({ data: { id } }),
    success: (_output, { closed }) => (closed ? 'Month closed' : 'Month reopened'),
    refresh: refreshMonths,
  })
}

export function useSetManager() {
  return useAction({ run: (data: { monthId: number; memberId: number }) => setManager({ data }), success: 'Manager updated', refresh: refreshMonths })
}

export function useDeleteMonth() {
  return useAction({ run: (id: number) => deleteMonth({ data: { id } }), success: 'Month deleted', refresh: refreshMonths })
}

const refreshApp = (queryClient: QueryClient) => queryClient.invalidateQueries({ queryKey: appKey })

export function useCreateInvite() {
  return useAction({ run: (data: { username: string; note: string }) => createInvite({ data }), success: (_, { username }) => `"${username}" is ready to give out`, refresh: refreshApp })
}

export function useDeleteInvite() {
  return useAction({ run: (id: number) => deleteInvite({ data: { id } }), success: 'Username taken back', refresh: refreshApp })
}

export function useResetManagerPassword() {
  return useAction({ run: (data: { userId: number; password: string }) => resetManagerPassword({ data }), success: 'Password reset' })
}
