import { useState } from 'react'
import { BellRing, Loader2 } from 'lucide-react'
import { useDeviceAlerts, useSetDeviceAlerts } from '@/api/hooks'
import { Choice } from '@/components/form'
import { Button } from '@/components/ui/button'

const DISMISSED_KEY = 'alerts-prompt-dismissed'
const LABEL = 'Alerts when the app is closed'

function InstallSteps() {
  return <>First add this app to your Home Screen: tap Share, then Add to Home Screen. Open it from there, sign in, and turn alerts on.</>
}

/** Offers alerts above the chats and notifications until someone turns them on or says no. */
export function DeviceAlertsPrompt() {
  const { data: alerts } = useDeviceAlerts()
  const setAlerts = useSetDeviceAlerts()
  const [dismissed, setDismissed] = useState(false)
  if (dismissed || (alerts !== 'off' && alerts !== 'install') || localStorage.getItem(DISMISSED_KEY)) return null

  const dismiss = () => {
    localStorage.setItem(DISMISSED_KEY, 'yes')
    setDismissed(true)
  }
  return (
    <section aria-label="Phone alerts" className="mb-5 rounded-2xl bg-accent px-4 py-4 text-accent-foreground">
      <p className="flex items-center gap-2 font-medium">
        <BellRing className="size-5 shrink-0" /> Get alerts when the app is closed
      </p>
      <p className="mt-1 text-sm">{alerts === 'install' ? <InstallSteps /> : 'This device shows new messages and notifications, such as approvals.'}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {alerts === 'off' ? (
          <Button disabled={setAlerts.isPending} onClick={() => setAlerts.mutate(true)}>
            {setAlerts.isPending ? <Loader2 className="animate-spin" /> : null}
            {setAlerts.isPending ? 'Turning on…' : 'Turn on alerts'}
          </Button>
        ) : null}
        <Button variant={alerts === 'off' ? 'ghost' : 'outline'} onClick={dismiss}>
          {alerts === 'off' ? 'Not now' : 'Got it'}
        </Button>
      </div>
    </section>
  )
}

/** The same choice under Account, where it can also be turned off. */
export function DeviceAlertsSetting() {
  const { data: alerts } = useDeviceAlerts()
  const setAlerts = useSetDeviceAlerts()
  if (!alerts || alerts === 'unavailable') return null

  if (alerts === 'on' || alerts === 'off') {
    return (
      <Choice
        label={LABEL}
        fill
        options={[{ value: 'on', label: 'On' }, { value: 'off', label: 'Off' }]}
        // A browser's first time can take half a minute, so show the choice straight away.
        value={setAlerts.isPending ? (setAlerts.variables ? 'on' : 'off') : alerts}
        onChange={(v) => {
          if (!setAlerts.isPending) setAlerts.mutate(v === 'on')
        }}
      />
    )
  }
  return (
    <div>
      <p className="mb-1.5 text-sm font-medium">{LABEL}</p>
      <p className="text-sm text-muted-foreground">{alerts === 'install' ? <InstallSteps /> : 'Blocked. Allow notifications for this site in your browser or phone settings, then open this page again.'}</p>
    </div>
  )
}
