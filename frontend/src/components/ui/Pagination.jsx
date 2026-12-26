import { Button } from './Button'
import { IconChevronLeft, IconChevronRight } from './Icons'
import { cn } from '../../utils/cn'

/**
 * Reusable limit/offset pagination control aligned with PLAN.md Section 5.1.
 */
export function Pagination({
  offset = 0,
  limit = 20,
  count = 0,
  total = null,
  onChange,
  className,
}) {
  const page = Math.floor(offset / limit) + 1
  const hasPrev = offset > 0
  const hasNext = total !== null ? offset + limit < total : count >= limit

  if (!hasPrev && !hasNext && (total === null || total <= limit)) {
    return null
  }

  const startItem = count === 0 ? 0 : offset + 1
  const endItem = offset + count

  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle px-4 py-3 text-xs text-charcoal-muted',
        className,
      )}
    >
      <p className="tabular-nums">
        Showing <span className="font-semibold text-charcoal">{startItem}</span>–
        <span className="font-semibold text-charcoal">{endItem}</span>
        {total !== null && (
          <>
            {' '}
            of <span className="font-semibold text-charcoal">{total}</span>
          </>
        )}
      </p>

      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="xs"
          disabled={!hasPrev}
          onClick={() => onChange?.(Math.max(0, offset - limit))}
        >
          <IconChevronLeft className="h-3.5 w-3.5" />
          Previous
        </Button>
        <span className="px-1.5 font-medium text-charcoal tabular-nums">
          Page {page}
        </span>
        <Button
          variant="outline"
          size="xs"
          disabled={!hasNext}
          onClick={() => onChange?.(offset + limit)}
        >
          Next
          <IconChevronRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  )
}
