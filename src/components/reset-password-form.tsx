import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { DialogForm, Field } from '@/components/form'
import { Input } from '@/components/ui/input'
import { password } from '@/lib/account-rules'

const resetSchema = z.object({ password })

/** Sets someone else's password. It shows as it is typed, because whoever sets it has to pass it on. */
export function ResetPasswordForm({ submitting, onReset }: { submitting: boolean; onReset: (password: string) => void }) {
  const form = useForm<z.infer<typeof resetSchema>>({ resolver: zodResolver(resetSchema), defaultValues: { password: '' } })
  const error = form.formState.errors.password?.message

  return (
    <DialogForm submitLabel="Reset password" submitting={submitting} onSubmit={form.handleSubmit((values) => onReset(values.password))}>
      <Field label="New password" hint="They'll be signed out everywhere. Share it with them, and they can change it in Account." error={error}>
        <Input autoFocus autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-invalid={!!error} {...form.register('password')} />
      </Field>
    </DialogForm>
  )
}
