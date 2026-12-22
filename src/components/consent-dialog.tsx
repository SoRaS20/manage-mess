import { useState } from 'react'
import { useAnswerNotice, useNotifications } from '@/api/hooks'
import type { Notification } from '@/api/types'
import { Acknowledge } from '@/components/form'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogFooter } from '@/components/ui/dialog'
import { formatFullDate } from '@/lib/dates'

/** Asks for each notice that needs an answer, oldest first. Closing one puts it off until the app is next opened. */
export function ConsentPrompt() {
  const { data = [] } = useNotifications()
  const [later, setLater] = useState<number[]>([])
  const next = data.filter((n) => n.needsConsent && n.answer === null && !later.includes(n.id)).at(-1)
  return next ? <ConsentDialog key={next.id} notification={next} onClose={() => setLater((ids) => [...ids, next.id])} /> : null
}

export function ConsentDialog({ notification, onClose }: { notification: Notification; onClose: () => void }) {
  const answer = useAnswerNotice()
  const [understood, setUnderstood] = useState(false)
  const reply = (value: 'agreed' | 'declined') => answer.mutate({ id: notification.id, answer: value }, { onSuccess: onClose })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title="Please read and agree" description={`From ${notification.sender}, ${formatFullDate(notification.createdAt)}`}>
      <DialogBody>
        <p className="rounded-xl bg-muted px-4 py-3 whitespace-pre-line">{notification.body}</p>
        <Acknowledge label="I have read and understood this" checked={understood} onChange={setUnderstood} />
        <p className="text-sm text-muted-foreground">Your answer and its date are saved. If you don't agree, the admins are told, so you can talk about it.</p>
      </DialogBody>
      <DialogFooter>
        {notification.answer === 'declined' ? null : (
          <Button type="button" variant="outline" size="lg" className="flex-1" disabled={answer.isPending} onClick={() => reply('declined')}>
            I don't agree
          </Button>
        )}
        <Button type="button" size="lg" className="flex-1" disabled={!understood || answer.isPending} onClick={() => reply('agreed')}>
          I agree
        </Button>
      </DialogFooter>
    </Dialog>
  )
}
