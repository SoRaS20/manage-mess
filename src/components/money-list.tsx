import { Check, X } from 'lucide-react'
import { useReview, type ReviewableType } from '@/api/hooks'
import type { LedgerEntry } from '@/api/types'
import { useEntrySheet } from '@/components/entry-sheet'
import { StatusBadge } from '@/components/page'
import { Button } from '@/components/ui/button'
import { ENTRY_TYPES, categoryLabel } from '@/lib/entries'
import { useMess, useMoney } from '@/lib/mess'
import { useSelectedMonth } from '@/lib/month'
import { cn } from '@/lib/utils'

/** Approve or reject something that is waiting. */
export function ReviewButtons({ monthId, type, id, label }: { monthId: number; type: ReviewableType; id: number; label: string }) {
  const review = useReview(monthId)
  return (
    <div className="flex shrink-0 gap-2">
      <Button type="button" variant="outline" size="icon" disabled={review.isPending} aria-label={`Reject ${label}`} title="Reject" onClick={() => review.mutate({ type, id, decision: 'reject' })}>
        <X className="text-destructive" />
      </Button>
      <Button type="button" size="icon" disabled={review.isPending} aria-label={`Approve ${label}`} title="Approve" onClick={() => review.mutate({ type, id, decision: 'approve' })}>
        <Check />
      </Button>
    </div>
  )
}

/** One money entry. Managers tap it to edit. */
export function MoneyRow({ entry }: { entry: LedgerEntry }) {
  const { month, canManage } = useSelectedMonth()
  const { openEntry } = useEntrySheet()
  const money = useMoney()
  const { billCategories } = useMess().settings
  const info = ENTRY_TYPES[entry.type]
  const canEdit = canManage && !!month && !month.closed
  const canReview = canEdit && entry.status === 'pending'

  const title = entry.description || categoryLabel(billCategories, entry.category) || info.label
  const who = entry.memberName ?? 'Mess fund'
  const subtitle = [title === info.label ? null : info.label, who].filter(Boolean).join(' · ')

  const content = (
    <>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
        <info.icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{title}</span>
        <span className="flex items-center gap-2 text-sm text-muted-foreground">
          <span className="truncate">{subtitle}</span>
          {/* The approve and reject buttons already say it's waiting. */}
          {canReview ? null : <StatusBadge status={entry.status} />}
        </span>
      </span>
      <span className={cn('font-semibold tabular-nums', entry.status === 'rejected' && 'text-muted-foreground line-through')}>{money(entry.amount)}</span>
    </>
  )
  const rowClass = 'flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left'

  return (
    <li className="flex items-center border-b last:border-0">
      {canEdit ? (
        <button type="button" className={cn(rowClass, 'hover:bg-muted/60 focus-visible:bg-muted focus-visible:outline-none')} onClick={() => openEntry({ type: entry.type, entry })}>
          {content}
        </button>
      ) : (
        <div className={rowClass}>{content}</div>
      )}
      {canReview && (entry.type === 'bazar' || entry.type === 'expense') ? (
        <div className="pr-4">
          <ReviewButtons monthId={month.id} type={entry.type} id={entry.id} label={`${title}, ${money(entry.amount)}`} />
        </div>
      ) : null}
    </li>
  )
}
