import { useId, useState, type ReactNode } from 'react'
import { useHydrated } from '@tanstack/react-router'
import { Plus, X } from 'lucide-react'
import { Choice, Field } from '@/components/form'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { BillCategory, BillSplit, MealType, MessSettings } from '@/lib/mess-settings'

/** The setup screens and the Settings page edit the same settings with the same fields. */
export type SettingsSectionProps = {
  settings: MessSettings
  onChange: (change: Partial<MessSettings>) => void
}

const KIND_OPTIONS: Array<{ value: BillCategory['kind']; label: string }> = [
  { value: 'billable', label: 'Monthly bill' },
  { value: 'regular', label: 'Daily cost' },
]

const SPLIT_OPTIONS: Array<{ value: BillSplit['billable']; label: string }> = [
  { value: 'equal', label: 'Equally' },
  { value: 'meals', label: 'By meals eaten' },
]

const NOTICE_OPTIONS = [
  { value: 0, label: 'Same day' },
  { value: 1, label: '1 day before' },
  { value: 2, label: '2 days before' },
  { value: 3, label: '3 days before' },
]

export function GeneralSettings({ name, onNameChange, settings, onChange }: SettingsSectionProps & { name: string; onNameChange: (name: string) => void }) {
  return (
    <div className="space-y-5">
      <Field label="Name of the mess">
        <Input value={name} onChange={(e) => onNameChange(e.target.value)} placeholder="Green Road Mess" autoComplete="off" />
      </Field>
      <Field label="Currency symbol" hint="Shown before every amount.">
        <Input value={settings.currency} onChange={(e) => onChange({ currency: e.target.value })} className="w-28" autoComplete="off" />
      </Field>
      <TimeZoneField value={settings.timeZone} onChange={(timeZone) => onChange({ timeZone })} />
    </div>
  )
}

function TimeZoneField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  // The server and each browser know slightly different lists, so only the browser's is shown.
  const zones = useHydrated() ? Intl.supportedValuesOf('timeZone') : []
  return (
    <Field label="Time zone" hint="Decides when a new day starts.">
      <select value={value} onChange={(e) => onChange(e.target.value)} className="h-11 w-full rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50">
        {zones.includes(value) ? null : <option value={value}>{value}</option>}
        {zones.map((zone) => (
          <option key={zone} value={zone}>
            {zone.replaceAll('_', ' ')}
          </option>
        ))}
      </select>
    </Field>
  )
}

export function MealSettings({ settings, onChange }: SettingsSectionProps) {
  return (
    <div className="space-y-6">
      <ItemList<MealType>
        title="Meals you serve"
        hint="“Counts as” sets the share of the bazar cost. A breakfast that counts as 0.5 costs half a lunch. “Usual” is what one tap fills in for everyone."
        itemLabel="Meal"
        items={settings.mealTypes}
        onChange={(mealTypes) => onChange({ mealTypes })}
        create={(item) => ({ ...item, weight: 1, defaultCount: 0 })}
      >
        {(item, update) => (
          <>
            <NumberInput label={`${item.name || 'Meal'} counts as`} caption="Counts as" step="0.25" value={item.weight} onChange={(weight) => update({ weight })} />
            <NumberInput label={`Usual ${item.name || 'meal'}`} caption="Usual" step="1" value={item.defaultCount} onChange={(defaultCount) => update({ defaultCount })} />
          </>
        )}
      </ItemList>
      <Choice label="How early must members change their own meals?" options={NOTICE_OPTIONS} value={settings.mealNoticeDays} onChange={(mealNoticeDays) => onChange({ mealNoticeDays })} />
      <div className="flex items-center justify-between gap-4">
        <span className="font-medium">Most of one meal per person a day</span>
        <NumberInput label="Most of one meal per person a day" step="1" value={settings.maxPerMeal} onChange={(maxPerMeal) => onChange({ maxPerMeal })} />
      </div>
    </div>
  )
}

export function MoneySettings({ settings, onChange }: SettingsSectionProps) {
  const setSplit = (change: Partial<BillSplit>) => onChange({ billSplit: { ...settings.billSplit, ...change } })
  return (
    <div className="space-y-6">
      <ItemList<BillCategory>
        title="Bills you pay"
        hint="Bazar isn't a bill. It is always shared by meals eaten."
        itemLabel="Bill"
        items={settings.billCategories}
        onChange={(billCategories) => onChange({ billCategories })}
        create={(item) => ({ ...item, kind: 'billable' })}
      >
        {(item, update) => <Choice label={`Type of ${item.name || 'bill'}`} hideLabel fill options={KIND_OPTIONS} value={item.kind} onChange={(kind) => update({ kind })} />}
      </ItemList>
      <Choice label="How are monthly bills shared?" options={SPLIT_OPTIONS} value={settings.billSplit.billable} onChange={(billable) => setSplit({ billable })} />
      <Choice label="How are daily costs shared?" options={SPLIT_OPTIONS} value={settings.billSplit.regular} onChange={(regular) => setSplit({ regular })} />
      <ToggleGroup>
        <Toggle label="Members pay rent" checked={settings.usesRent} onChange={(usesRent) => onChange({ usesRent })} />
        <Toggle label="Carry over dues from earlier months" checked={settings.usesPreviousDues} onChange={(usesPreviousDues) => onChange({ usesPreviousDues })} />
      </ToggleGroup>
    </div>
  )
}

export function MemberRules({ settings, onChange }: SettingsSectionProps) {
  return (
    <ToggleGroup>
      <Toggle label="Members can add bazar" checked={settings.membersAddBazar} onChange={(membersAddBazar) => onChange({ membersAddBazar })} />
      <Toggle label="Members can add bills" checked={settings.membersAddBills} onChange={(membersAddBills) => onChange({ membersAddBills })} />
      <Toggle label="The manager approves members' bazar and bills" checked={settings.approveMoney} onChange={(approveMoney) => onChange({ approveMoney })} />
      <Toggle label="The manager approves members' meal changes" checked={settings.approveMeals} onChange={(approveMeals) => onChange({ approveMeals })} />
    </ToggleGroup>
  )
}

// ── Parts ──────────────────────────────────────────────

const ToggleGroup = ({ children }: { children: ReactNode }) => <div className="divide-y rounded-xl border bg-card">{children}</div>

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex min-h-13 cursor-pointer items-center justify-between gap-4 px-4 py-2 font-medium">
      {label}
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-5 shrink-0 accent-primary" />
    </label>
  )
}

/** Keeps the text as typed, so "0." isn't rewritten halfway through "0.5". */
function NumberInput({ label, caption, step, value, onChange }: { label: string; caption?: string; step: string; value: number; onChange: (value: number) => void }) {
  const [text, setText] = useState(String(value))
  return (
    <label className="flex items-center gap-2 text-sm text-muted-foreground">
      {caption}
      <Input
        type="number"
        inputMode="decimal"
        min={0}
        step={step}
        aria-label={label}
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          onChange(e.target.value === '' ? Number.NaN : Number(e.target.value))
        }}
        className="w-18 px-2 text-center text-foreground tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
      />
    </label>
  )
}

type Item = { key: string; name: string; archived: boolean }

const newKey = () => Math.random().toString(36).slice(2, 12)

/** A short list of named things. Removed ones can be brought back, because old entries may still use them. */
function ItemList<T extends Item>({
  title,
  hint,
  itemLabel,
  items,
  onChange,
  create,
  children,
}: {
  title: string
  hint: string
  itemLabel: string
  items: T[]
  onChange: (items: T[]) => void
  create: (item: Item) => T
  children: (item: T, update: (change: Partial<T>) => void) => ReactNode
}) {
  const titleId = useId()
  const update = (key: string, change: Partial<T>) => onChange(items.map((item) => (item.key === key ? { ...item, ...change } : item)))
  const removed = items.filter((item) => item.archived && item.name)

  return (
    <div role="group" aria-labelledby={titleId}>
      <p id={titleId} className="font-medium">
        {title}
      </p>
      <p className="mt-0.5 mb-3 text-sm text-muted-foreground">{hint}</p>
      <ul className="space-y-2">
        {items
          .filter((item) => !item.archived)
          .map((item) => (
            <li key={item.key} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border bg-card p-3">
              <div className="flex min-w-full flex-1 items-center gap-1 sm:min-w-48">
                <Input
                  aria-label={`${itemLabel} name`}
                  value={item.name}
                  placeholder={`${itemLabel} name`}
                  maxLength={30}
                  autoComplete="off"
                  // A blank row is one just added.
                  autoFocus={item.name === ''}
                  onChange={(e) => update(item.key, { name: e.target.value } as Partial<T>)}
                />
                <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${item.name || itemLabel.toLowerCase()}`} onClick={() => update(item.key, { archived: true } as Partial<T>)}>
                  <X />
                </Button>
              </div>
              {children(item, (change) => update(item.key, change))}
            </li>
          ))}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => onChange([...items, create({ key: newKey(), name: '', archived: false })])}>
          <Plus /> Add {itemLabel.toLowerCase()}
        </Button>
        {removed.map((item) => (
          <Button key={item.key} type="button" variant="ghost" size="sm" onClick={() => update(item.key, { archived: false } as Partial<T>)}>
            Bring back {item.name}
          </Button>
        ))}
      </div>
    </div>
  )
}
