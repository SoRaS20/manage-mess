import { useState, type ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { Acknowledge } from '@/components/form'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogFooter } from '@/components/ui/dialog'

type ConfirmDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  /** For actions with consequences: what someone has to tick before they can confirm. */
  acknowledge?: string
  confirmLabel: string
  destructive?: boolean
  submitting?: boolean
  onConfirm: () => void
  /** Extra detail, such as a list of what will change. */
  children?: ReactNode
}

export function ConfirmDialog({ open, title, description, ...props }: ConfirmDialogProps) {
  return (
    <Dialog open={open} onOpenChange={props.onOpenChange} title={title} description={description}>
      <ConfirmContent {...props} />
    </Dialog>
  )
}

/** Mounts each time the dialog opens, so the tick never carries over. */
function ConfirmContent({ onOpenChange, acknowledge, confirmLabel, destructive = false, submitting, onConfirm, children }: Omit<ConfirmDialogProps, 'open' | 'title' | 'description'>) {
  const [understood, setUnderstood] = useState(false)
  return (
    <>
      {children || acknowledge ? (
        <DialogBody>
          {children}
          {acknowledge ? <Acknowledge label={acknowledge} checked={understood} onChange={setUnderstood} /> : null}
        </DialogBody>
      ) : null}
      <DialogFooter>
        <Button type="button" variant="outline" size="lg" className="flex-1" onClick={() => onOpenChange(false)} disabled={submitting}>
          Cancel
        </Button>
        <Button type="button" variant={destructive ? 'destructive' : 'default'} size="lg" className="flex-1" onClick={onConfirm} disabled={submitting || (!!acknowledge && !understood)}>
          {submitting ? <Loader2 className="animate-spin" /> : null}
          {confirmLabel}
        </Button>
      </DialogFooter>
    </>
  )
}
