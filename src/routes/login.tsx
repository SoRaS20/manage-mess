import { Link, createFileRoute, useHydrated, useLocation, useNavigate } from '@tanstack/react-router'
import { zodValidator } from '@tanstack/zod-adapter'
import { useState } from 'react'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Loader2 } from 'lucide-react'
import { queryClient } from '@/lib/query'
import { loginServerFn } from '@/server/auth'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field, FormError } from '@/components/form'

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

  const { errors } = form.formState

  return (
    <main className="flex min-h-svh items-center justify-center px-5 py-10">
      <div className="w-full max-w-sm">
        <h1 className="text-3xl font-bold tracking-tight">Mess Manager</h1>
        <p className="mt-1 text-muted-foreground">Sign in to see your meals and balance.</p>
        {/* Before hydration the browser would submit this itself; never as a GET, which puts the password in the URL. */}
        <form method="post" noValidate onSubmit={form.handleSubmit(onSubmit)} className="mt-8 space-y-5">
          <Field label="Username" error={errors.username?.message}>
            <Input
              {...form.register('username')}
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              aria-invalid={!!errors.username}
              className="h-12"
            />
          </Field>
          <Field label="Password" error={errors.password?.message}>
            <Input type="password" {...form.register('password')} autoComplete="current-password" aria-invalid={!!errors.password} className="h-12" />
          </Field>
          <FormError message={error} />
          <Button type="submit" size="lg" className="w-full" disabled={loading || !hydrated}>
            {loading ? <Loader2 className="animate-spin" /> : null}
            Sign in
          </Button>
        </form>
        <p className="mt-6 text-sm text-muted-foreground">Joining a mess? Ask its admin for a login.</p>
        <p className="mt-2 text-sm text-muted-foreground">
          Running one?{' '}
          <Link to="/start" className="font-medium text-primary underline underline-offset-2">
            Set up a new mess
          </Link>
        </p>
      </div>
    </main>
  )
}
