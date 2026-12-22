import { createIsomorphicFn } from '@tanstack/react-start'
import { useRouteContext } from '@tanstack/react-router'
import { getCurrentUserFn } from '@/server/auth'
import type { SessionUser } from '@/server/session'
import { queryClient } from './query'

const sessionKey = ['session']

/**
 * The signed-in user, for route guards. The browser caches it for a minute; the server
 * never does, because its query client is shared between everyone's requests.
 */
export const loadUser = createIsomorphicFn()
  .server((): Promise<SessionUser | null> => getCurrentUserFn())
  .client(async (): Promise<SessionUser | null> => {
    try {
      return await queryClient.fetchQuery({ queryKey: sessionKey, queryFn: () => getCurrentUserFn(), staleTime: 60_000 })
    } catch (error) {
      // Offline: keep the last known user so pages can show their own errors.
      const cached = queryClient.getQueryData<SessionUser | null>(sessionKey)
      if (cached !== undefined) return cached
      throw error
    }
  })

/** Browser only: reuse the user the server already sent with the page. */
export function seedUser(user: SessionUser | null) {
  if (queryClient.getQueryData(sessionKey) === undefined) queryClient.setQueryData(sessionKey, user)
}

/** After changing something the user carries with them, such as the mess's settings. */
export const forgetUser = () => queryClient.invalidateQueries({ queryKey: sessionKey, refetchType: 'none' })

export function useUser(): SessionUser | null {
  return useRouteContext({ from: '__root__', select: (context) => context.user })
}

/** Controls what the UI offers. The server makes the real decision. */
export function useCanManage(managerId: number | null): boolean {
  const user = useUser()
  return !!user && (user.role === 'ADMIN' || (user.memberId !== null && user.memberId === managerId))
}
