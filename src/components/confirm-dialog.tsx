import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogFooter } from '@/components/ui/dialog'

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  destructive = false,
  submitting,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  confirmLabel: string
  destructive?: boolean
  submitting?: boolean
  onConfirm: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={title} description={description}>
      <DialogFooter>
        <Button type="button" variant="outline" size="lg" className="flex-1" onClick={() => onOpenChange(false)} disabled={submitting}>
          Cancel
        </Button>
        <Button type="button" variant={destructive ? 'destructive' : 'default'} size="lg" className="flex-1" onClick={onConfirm} disabled={submitting}>
          {submitting ? <Loader2 className="animate-spin" /> : null}
          {confirmLabel}
        </Button>
      </DialogFooter>
    </Dialog>
  )
}
