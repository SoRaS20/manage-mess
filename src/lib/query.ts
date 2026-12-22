import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import { SIGNED_OUT } from './auth-messages'

function redirectIfSignedOut(error: Error) {
  if (typeof window === 'undefined' || error.message !== SIGNED_OUT) return
  if (window.location.pathname === '/login') return
  window.location.assign(`/login?redirect=${encodeURIComponent(window.location.pathname)}`)
}

export const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: redirectIfSignedOut }),
  mutationCache: new MutationCache({ onError: redirectIfSignedOut }),
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 1, // 1 min
      gcTime: 1000 * 60 * 60 * 24, // 24h
      retry: (failures, error) => error.message !== SIGNED_OUT && failures < 1,
      refetchOnWindowFocus: false,
    },
  },
})
