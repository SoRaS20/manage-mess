import { createFileRoute, useHydrated, useLocation, useNavigate } from '@tanstack/react-router'
import { zodValidator } from '@tanstack/zod-adapter'
import { useState } from 'react'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { ShieldUser, Loader2 } from 'lucide-react'
import { queryClient } from '@/lib/query'
import { loginServerFn } from '@/server/auth'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/form-dialog'
import { Separator } from '@/components/ui/separator'

const loginSearchSchema = z.object({
  redirect: z.string().catch('/'),
})

export const Route = createFileRoute('/login')({
  validateSearch: zodValidator(loginSearchSchema),
  component: LoginPage,
})

const loginSchema = z.object({
  username: z.string().min(1, 'Username is required'),
  password: z.string().min(1, 'Password is required'),
})

function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const searchRedirect = (location.search as { redirect?: string })?.redirect
  const hydrated = useHydrated()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const form = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: '', password: '' },
  })

  const onSubmit = async (values: z.infer<typeof loginSchema>) => {
    setError('')
    setLoading(true)
    try {
      await loginServerFn({ data: values })
      // Drop anything cached for whoever was signed in before.
      queryClient.clear()
      // Only follow paths within the app.
      const isAppPath = !!searchRedirect && /^\/(?![/\\])/.test(searchRedirect) && searchRedirect !== '/login'
      const targetPath = isAppPath ? searchRedirect : '/'
      await navigate({ to: targetPath as `/` })
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Login failed'
      setError(message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex h-svh w-full items-center justify-center bg-linear-to-br from-primary/5 via-background to-primary/10 p-6 md:p-10">
      <Card className="w-full max-w-sm shadow-xl">
        <CardHeader className="space-y-1 pb-2">
          <div className="flex justify-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-md">
              <ShieldUser className="size-6" />
            </div>
          </div>
          <CardTitle className="text-center text-xl">Welcome back</CardTitle>
          <p className="text-center text-sm text-muted-foreground">Sign in to Mess Manager</p>
        </CardHeader>
        <Separator />
        <CardContent className="pt-6">
          {/* Before hydration the browser would submit this itself; never as a GET, which puts the password in the URL. */}
          <form method="post" onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
            {error && (
              <div className="rounded-lg border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div>
            )}

            <Field label="Username" error={form.formState.errors.username?.message}>
              <Input
                {...form.register('username')}
                placeholder="admin"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                disabled={loading}
                className="h-11"
              />
            </Field>

            <Field label="Password" error={form.formState.errors.password?.message}>
              <Input type="password" {...form.register('password')} autoComplete="current-password" placeholder="••••••••" disabled={loading} className="h-11" />
            </Field>

            <Button type="submit" className="h-11 w-full text-sm font-medium" disabled={loading || !hydrated}>
              {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Sign In
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
