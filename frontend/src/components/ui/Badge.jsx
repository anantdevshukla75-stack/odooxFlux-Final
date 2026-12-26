import { STATUS_META } from '../../constants/domain'
import { cn } from '../../utils/cn'

const TONE_CLASSES = {
  forest: 'bg-forest-50 text-forest-800 border-forest-100',
  amber: 'bg-amber-50 text-amber-700 border-amber-100',
  info: 'bg-status-info-bg text-status-info border-status-info-border',
  danger: 'bg-status-danger-bg text-status-danger border-status-danger-border',
  neutral: 'bg-surface-subtle text-charcoal-muted border-border-subtle',
}

const DOT_CLASSES = {
  forest: 'bg-forest-600',
  amber: 'bg-amber-500',
  info: 'bg-status-info',
  danger: 'bg-status-danger',
  neutral: 'bg-charcoal-subtle',
}

export function Badge({ tone = 'neutral', dot = false, className, children }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        TONE_CLASSES[tone] || TONE_CLASSES.neutral,
        className,
      )}
    >
      {dot && (
        <span
          className={cn('h-1.5 w-1.5 rounded-full', DOT_CLASSES[tone] || DOT_CLASSES.neutral)}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  )
}

export function StatusBadge({ status, dot = true, className }) {
  const meta = STATUS_META[status] || {
    label: status ? String(status).replace(/_/g, ' ') : 'Unknown',
    tone: 'neutral',
  }
  return (
    <Badge tone={meta.tone} dot={dot} className={className}>
      {meta.label}
    </Badge>
  )
}
