import { Link, useRouter } from '@tanstack/react-router'
import { RotateCw, TriangleAlert } from 'lucide-react'
import { Button, buttonVariants } from '@/components/ui/button'

/** Shown when a query fails before any data has loaded, so a failure never looks like an empty list. */
export function QueryError({ what, onRetry }: { what: string; onRetry: () => unknown }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 px-4 py-10 text-center text-sm">
      <TriangleAlert className="size-5 text-destructive" />
      <div>
        <p className="font-medium">Couldn't load {what}</p>
        <p className="mt-1 text-muted-foreground">Check your connection and try again.</p>
      </div>
      <Button type="button" variant="outline" size="sm" onClick={() => void onRetry()}>
        <RotateCw /> Retry
      </Button>
    </div>
  )
}

export function RouteError({ reset }: { reset: () => void }) {
  const router = useRouter()
  return (
    <div role="alert" className="flex flex-col items-center gap-4 py-16 text-center">
      <TriangleAlert className="size-6 text-destructive" />
      <div>
        <h1 className="text-xl font-semibold">Something went wrong</h1>
        <p className="mt-1 text-sm text-muted-foreground">This page couldn't be shown. Try again, or go back to the dashboard.</p>
      </div>
      <div className="flex gap-2">
        <Button
          type="button"
          onClick={() => {
            reset()
            void router.invalidate()
          }}
        >
          Try again
        </Button>
        <Link to="/" className={buttonVariants({ variant: 'outline' })}>
          Go to dashboard
        </Link>
      </div>
    </div>
  )
}

export function RouteNotFound() {
  return (
    <div className="flex flex-col items-center gap-4 py-16 text-center">
      <div>
        <h1 className="text-xl font-semibold">Page not found</h1>
        <p className="mt-1 text-sm text-muted-foreground">The link may be old or mistyped.</p>
      </div>
      <Link to="/" className={buttonVariants({ variant: 'outline' })}>
        Go to dashboard
      </Link>
    </div>
  )
}
