import { useEffect } from 'react'
import { HeadContent, Outlet, Scripts, createRootRoute, redirect, retainSearchParams, useLocation } from '@tanstack/react-router'
import { QueryClientProvider } from '@tanstack/react-query'
import { AppShell } from '@/components/app-shell'
import { Toaster } from '@/components/ui/sonner'
import { queryClient } from '@/lib/query'
import { loadUser, seedUser, useUser } from '@/lib/session'
import { ThemeProvider } from '@/providers/theme-provider'
import appCss from '@/index.css?url'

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
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
    ],
  }),
  beforeLoad: async ({ location }) => {
    const user = await loadUser()
    const onLogin = location.pathname === '/login'
    if (!user && !onLogin) throw redirect({ to: '/login', search: { redirect: location.pathname } })
    if (user && onLogin) throw redirect({ to: '/' })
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
        {pathname === '/login' ? (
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
