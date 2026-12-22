import { useEffect } from 'react'
import { HeadContent, Outlet, Scripts, createRootRoute, redirect, retainSearchParams, useLocation } from '@tanstack/react-router'
import { QueryClientProvider } from '@tanstack/react-query'
import { AppShell } from '@/components/app-shell'
import { Toaster } from '@/components/ui/sonner'
import { queryClient } from '@/lib/query'
import { loadUser, seedUser, useUser } from '@/lib/session'
import { ThemeProvider } from '@/providers/theme-provider'
import appCss from '@/index.css?url'

// Reachable only while signed out, and shown without the app around them.
const PUBLIC_PATHS = ['/login', '/start']

type RootSearch = { month?: number }

export const Route = createRootRoute({
  validateSearch: (search: Record<string, unknown>): RootSearch => ({ month: Number(search.month) || undefined }),
  // Keeps the chosen month while moving between pages.
  search: { middlewares: [retainSearchParams<RootSearch>(['month'])] },
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
      { title: 'Mess Manager' },
      { name: 'theme-color', content: '#0f4ea3' },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
      { rel: 'apple-touch-icon', href: '/icon-192.png' },
      { rel: 'manifest', href: '/manifest.json' },
    ],
  }),
  beforeLoad: async ({ location }) => {
    const user = await loadUser()
    const isPublic = PUBLIC_PATHS.includes(location.pathname)
    if (!user && !isPublic) throw redirect({ to: '/login', search: { redirect: location.pathname } })
    if (user && isPublic) throw redirect({ to: '/' })
    return { user }
  },
  // Kept apart from the component so error pages still get a full HTML document.
  shellComponent: RootDocument,
  component: RootComponent,
})

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body className="overscroll-none">
        {children}
        <Scripts />
      </body>
    </html>
  )
}

function RootComponent() {
  const { pathname } = useLocation()
  const user = useUser()

  useEffect(() => seedUser(user), [user])

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider defaultTheme="system" storageKey="vite-ui-theme">
        {PUBLIC_PATHS.includes(pathname) ? (
          <Outlet />
        ) : (
          <AppShell>
            <Outlet />
          </AppShell>
        )}
        <Toaster richColors position="top-center" />
      </ThemeProvider>
    </QueryClientProvider>
  )
}
