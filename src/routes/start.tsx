import { useState, type ReactNode } from 'react'
import { Link, createFileRoute, useHydrated, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, Loader2 } from 'lucide-react'
import { z } from 'zod'
import { Field, FormError } from '@/components/form'
import { GeneralSettings, MealSettings, MemberRules, MoneySettings } from '@/components/mess-settings-form'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { contact, password, personName } from '@/lib/account-rules'
import { MESS_TYPES, MESS_TYPE_KEYS, dropBlankItems, isTimeZone, messName, messSettings, type MessSettings, type MessType } from '@/lib/mess-settings'
import { queryClient } from '@/lib/query'
import { checkUsername, createMess } from '@/server/mess'

export const Route = createFileRoute('/start')({
  component: StartPage,
})

/** Starts from the type's usual settings, in the time zone of whoever is setting it up. */
function settingsFor(type: MessType): MessSettings {
  const { settings } = MESS_TYPES[type]
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions()
  return isTimeZone(timeZone) ? { ...settings, timeZone } : settings
}

const STEPS = ['username', 'login', 'type', 'general', 'meals', 'money'] as const
type Step = (typeof STEPS)[number]

const TITLES: Record<Step, string> = {
  username: 'Your username',
  login: 'Your login',
  type: 'What kind of mess is it?',
  general: 'About your mess',
  meals: 'Meals',
  money: 'Bills and rules',
}

const HINTS: Partial<Record<Step, string>> = {
  username: "Enter the one the app's admin gave you.",
  login: "You'll be the admin and this month's manager.",
  type: 'This fills in the usual settings. You can change every one of them.',
}

const ownerDetails = z.object({ name: personName, contact, password })
const NO_OWNER = { username: '', name: '', contact: '', password: '' }
type Owner = typeof NO_OWNER

// Each step checks only what it shows, so a problem is never reported on a screen you can't see.
const CHECKS: Partial<Record<Step, (form: { settings: MessSettings; name: string; owner: Owner }) => string | undefined>> = {
  login: ({ owner }) => ownerDetails.safeParse(owner).error?.issues[0].message,
  general: ({ settings, name }) => (messName.safeParse(name).error ?? messSettings.pick({ currency: true, timeZone: true }).safeParse(settings).error)?.issues[0].message,
  meals: ({ settings }) => messSettings.pick({ mealTypes: true, maxPerMeal: true, mealNoticeDays: true }).safeParse(settings).error?.issues[0].message,
  money: ({ settings }) => messSettings.pick({ billCategories: true }).safeParse(settings).error?.issues[0].message,
}


function StartPage() {
  const navigate = useNavigate()
  const hydrated = useHydrated()
  const [stepIndex, setStepIndex] = useState(0)
  const [type, setType] = useState<MessType>()
  const [name, setName] = useState('')
  const [settings, setSettings] = useState<MessSettings>(MESS_TYPES.other.settings)
  const [owner, setOwner] = useState(NO_OWNER)
  const [error, setError] = useState<string>()
  const [submitting, setSubmitting] = useState(false)

  const step = STEPS[stepIndex]
  const isLast = stepIndex === STEPS.length - 1
  const changeOwner = (change: Partial<Owner>) => setOwner((o) => ({ ...o, ...change }))
  const fields = { settings, onChange: (change: Partial<MessSettings>) => setSettings((s) => ({ ...s, ...change })) }

  const goTo = (index: number) => {
    setError(undefined)
    setStepIndex(index)
    window.scrollTo(0, 0)
  }

  const chooseType = (next: MessType) => {
    // Going back to look at the type shouldn't undo changes made since.
    if (next !== type) setSettings(settingsFor(next))
    setType(next)
    goTo(stepIndex + 1)
  }

  const submit = async () => {
    const cleaned = dropBlankItems(settings)
    const problem = CHECKS[step]?.({ settings: cleaned, name, owner })
    setError(problem)
    if (problem) return

    setSubmitting(true)
    try {
      if (step === 'username') {
        const { username } = await checkUsername({ data: { username: owner.username } })
        changeOwner({ username })
      }
      if (!isLast) {
        setSettings(cleaned)
        return goTo(stepIndex + 1)
      }
      if (!type) return goTo(STEPS.indexOf('type'))
      await createMess({ data: { name, type, settings: cleaned, owner } })
      queryClient.clear()
      await navigate({ to: '/' })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That didn\'t work. Try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const content: Record<Step, ReactNode> = {
    username: (
      <Field label="Username" hint="You'll sign in with this.">
        <Input name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={owner.username} onChange={(e) => changeOwner({ username: e.target.value })} />
      </Field>
    ),
    login: <OwnerFields owner={owner} onChange={changeOwner} />,
    type: <TypePicker selected={type} onSelect={chooseType} />,
    general: <GeneralSettings name={name} onNameChange={setName} {...fields} />,
    meals: <MealSettings {...fields} />,
    money: (
      <div className="space-y-6">
        <MoneySettings {...fields} />
        <MemberRules {...fields} />
      </div>
    ),
  }

  return (
    <main className="mx-auto min-h-svh w-full max-w-xl px-5 pt-8 pb-10">
      <p className="text-sm text-muted-foreground">
        Step {stepIndex + 1} of {STEPS.length}
      </p>
      <progress className="sr-only" value={stepIndex + 1} max={STEPS.length} aria-label="Setup progress" />
      <h1 className="mt-1 text-2xl font-bold tracking-tight">{TITLES[step]}</h1>
      <p className="mt-1 mb-6 text-muted-foreground">
        {HINTS[step] ?? 'You can change this later in Settings.'}
      </p>

      {/* As on the sign-in page: never a GET, which would put the password in the URL. */}
      <form
        method="post"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        {content[step]}
        <div className="mt-8">
          <FormError message={error} />
          <div className="flex gap-2">
            {stepIndex > 0 ? (
              <Button type="button" variant="outline" size="lg" onClick={() => goTo(stepIndex - 1)} disabled={submitting}>
                <ArrowLeft /> Back
              </Button>
            ) : null}
            {/* Choosing a type moves on by itself. */}
            {step === 'type' ? null : (
              <Button type="submit" size="lg" className="flex-1" disabled={submitting || !hydrated}>
                {submitting ? <Loader2 className="animate-spin" /> : null}
                {isLast ? 'Create mess' : 'Next'}
              </Button>
            )}
          </div>
        </div>
      </form>

      {step === 'username' ? (
        <p className="mt-8 text-sm text-muted-foreground">
          Already have a login?{' '}
          <Link to="/login" search={{ redirect: '/' }} className="font-medium text-primary underline underline-offset-2">
            Sign in
          </Link>
        </p>
      ) : null}
    </main>
  )
}

function TypePicker({ selected, onSelect }: { selected: MessType | undefined; onSelect: (type: MessType) => void }) {
  return (
    <ul className="space-y-3">
      {MESS_TYPE_KEYS.map((key) => (
        <li key={key}>
          <button
            type="button"
            aria-current={selected === key || undefined}
            onClick={() => onSelect(key)}
            className="w-full rounded-2xl border bg-card px-5 py-4 text-left hover:border-primary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none aria-[current]:border-primary aria-[current]:bg-accent"
          >
            <span className="block font-semibold">{MESS_TYPES[key].label}</span>
            <span className="mt-0.5 block text-sm text-muted-foreground">{MESS_TYPES[key].description}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

function OwnerFields({ owner, onChange }: { owner: Owner; onChange: (change: Partial<Owner>) => void }) {
  return (
    <div className="space-y-5">
      <Field label="Your name">
        <Input autoComplete="name" value={owner.name} onChange={(e) => onChange({ name: e.target.value })} />
      </Field>
      <Field label="Phone or email" hint="So the app's admin can reach you.">
        <Input name="contact" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={owner.contact} onChange={(e) => onChange({ contact: e.target.value })} />
      </Field>
      <Field label="Password" hint={`At least 6 characters. You'll sign in as ${owner.username}.`}>
        <Input name="password" type="password" autoComplete="new-password" value={owner.password} onChange={(e) => onChange({ password: e.target.value })} />
      </Field>
    </div>
  )
}
