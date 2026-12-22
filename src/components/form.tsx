import { useId, type FormEventHandler, type ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DialogBody, DialogFooter } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

/** A form inside a Dialog, with one full-width action that is always in view. */
export function DialogForm({
  submitLabel,
  submitting,
  onSubmit,
  secondary,
  children,
}: {
  submitLabel: string
  submitting: boolean
  onSubmit: FormEventHandler<HTMLFormElement>
  /** Optional button shown before the main action, such as Delete. */
  secondary?: ReactNode
  children: ReactNode
}) {
  return (
    <form onSubmit={onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogBody>{children}</DialogBody>
      <DialogFooter>
        {secondary}
        <Button type="submit" size="lg" className="flex-1" disabled={submitting}>
          {submitting ? <Loader2 className="animate-spin" /> : null}
          {submitLabel}
        </Button>
      </DialogFooter>
    </form>
  )
}

const labelClass = 'mb-1.5 block text-sm font-medium'

function FieldError({ error }: { error?: string }) {
  return error ? (
    <p role="alert" className="mt-1.5 text-sm text-destructive">
      {error}
    </p>
  ) : null
}

/** A problem with the form as a whole, shown beside its main button. */
export function FormError({ message }: { message?: string }) {
  return message ? (
    <p role="alert" className="mb-3 rounded-lg bg-destructive/10 px-4 py-3 text-sm text-destructive">
      {message}
    </p>
  ) : null
}

/** Labels a single input. */
export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div>
      <label>
        <span className={labelClass}>{label}</span>
        {children}
      </label>
      {hint ? <p className="mt-1.5 text-sm text-muted-foreground">{hint}</p> : null}
      <FieldError error={error} />
    </div>
  )
}

/** A box to tick, such as "I understand". */
export function Acknowledge({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border bg-card px-4 py-3 has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
      <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-primary" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span className="block font-medium">{label}</span>
        {hint ? <span className="mt-0.5 block text-sm text-muted-foreground">{hint}</span> : null}
      </span>
    </label>
  )
}

/** One choice from a few, all visible at once so nobody has to open a menu. */
export function Choice<T extends string | number>({
  label,
  hideLabel,
  options,
  value,
  onChange,
  error,
  fill,
}: {
  label: string
  hideLabel?: boolean
  options: Array<{ value: T; label: ReactNode }>
  value: T | undefined
  onChange: (value: T) => void
  error?: string
  /** Share the full width equally instead of wrapping. */
  fill?: boolean
}) {
  const name = useId()
  return (
    <fieldset className="min-w-0">
      <legend className={hideLabel ? 'sr-only' : labelClass}>{label}</legend>
      <div className={cn(fill ? 'flex gap-1 rounded-xl bg-muted p-1' : 'flex flex-wrap gap-2')}>
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              'flex min-h-10 cursor-pointer items-center justify-center gap-1.5 text-sm font-medium whitespace-nowrap select-none has-focus-visible:ring-3 has-focus-visible:ring-ring/50',
              fill
                ? 'flex-1 rounded-lg px-2 text-muted-foreground has-checked:bg-card has-checked:text-foreground has-checked:shadow-sm'
                : 'rounded-full border bg-card px-4 hover:bg-muted has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground',
            )}
          >
            <input type="radio" name={name} className="sr-only" checked={value === option.value} onChange={() => onChange(option.value)} />
            {option.label}
          </label>
        ))}
      </div>
      <FieldError error={error} />
    </fieldset>
  )
}
