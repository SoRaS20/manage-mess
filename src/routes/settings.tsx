import { useState } from 'react'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { Loader2 } from 'lucide-react'
import { useSaveMess } from '@/api/hooks'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { FormError } from '@/components/form'
import { GeneralSettings, MealSettings, MemberRules, MoneySettings } from '@/components/mess-settings-form'
import { PageHeader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { useMess } from '@/lib/mess'
import { MESS_TYPES, dropBlankItems, messName, messSettings, type MessSettings } from '@/lib/mess-settings'
import { compareRules } from '@/lib/rules'

export const Route = createFileRoute('/settings')({
  beforeLoad: ({ context }) => {
    if (context.user?.role !== 'ADMIN') throw redirect({ to: '/' })
  },
  component: SettingsPage,
})

type Checked = { name: string; settings: MessSettings }

function SettingsPage() {
  const mess = useMess()
  const save = useSaveMess()
  const [name, setName] = useState(mess.name)
  const [settings, setSettings] = useState(mess.settings)
  const [error, setError] = useState<string>()
  const [toConfirm, setToConfirm] = useState<Checked>()
  const fields = { settings, onChange: (change: Partial<typeof settings>) => setSettings((s) => ({ ...s, ...change })) }

  const saveNow = (checked: Checked) =>
    save.mutate(checked, {
      onSuccess: () => {
        setSettings(checked.settings)
        setToConfirm(undefined)
      },
    })

  const submit = () => {
    const result = messSettings.extend({ name: messName }).safeParse({ ...dropBlankItems(settings), name })
    setError(result.error?.issues[0].message)
    if (!result.success) return
    const { name: checkedName, ...checkedSettings } = result.data
    const checked = { name: checkedName, settings: checkedSettings }
    // Changing how costs are shared changes what people owe, so the admin sees that before it happens.
    if (compareRules(mess.settings, checkedSettings).affectsCosts) setToConfirm(checked)
    else saveNow(checked)
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <PageHeader title="Settings" description={`${MESS_TYPES[mess.type].label}. Changes apply to open months. Closed months keep their figures.`} />
      <div className="space-y-10">
        <SettingsGroup title="General">
          <GeneralSettings name={name} onNameChange={setName} {...fields} />
        </SettingsGroup>
        <SettingsGroup title="Meals">
          <MealSettings {...fields} />
        </SettingsGroup>
        <SettingsGroup title="Bills and rent">
          <MoneySettings {...fields} />
        </SettingsGroup>
        <SettingsGroup title="What members can do">
          <MemberRules {...fields} />
        </SettingsGroup>
      </div>
      <div className="sticky bottom-16 z-20 -mx-4 mt-8 border-t bg-background/95 px-4 py-3 md:bottom-0 md:mx-0 md:px-0">
        <FormError message={error} />
        <Button type="submit" size="lg" className="w-full sm:w-auto sm:min-w-48" disabled={save.isPending}>
          {save.isPending ? <Loader2 className="animate-spin" /> : null}
          Save settings
        </Button>
      </div>
      {toConfirm ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setToConfirm(undefined)}
          title="Change what people owe?"
          description="These changes apply to every open month straight away. Members will be asked to read and agree to them."
          acknowledge="I understand that open balances will change"
          confirmLabel="Save and tell members"
          submitting={save.isPending}
          onConfirm={() => saveNow(toConfirm)}
        >
          <ul className="list-disc space-y-1 rounded-xl bg-muted py-3 pr-4 pl-8">
            {compareRules(mess.settings, toConfirm.settings).changes.map((change) => (
              <li key={change}>{change}</li>
            ))}
          </ul>
        </ConfirmDialog>
      ) : null}
    </form>
  )
}

function SettingsGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="max-w-2xl">
      <h2 className="mb-4 text-lg font-semibold">{title}</h2>
      {children}
    </section>
  )
}
