import { Link } from 'react-router-dom'
import { IconChevronRight } from '../ui/Icons'
import { cn } from '../../utils/cn'

/**
 * Accessible breadcrumb trail for operational sub-pages.
 * items: [{ label: string, to?: string }]
 */
export function Breadcrumb({ items = [], className }) {
  if (!items.length) return null

  return (
    <nav aria-label="Breadcrumb" className={cn('flex items-center overflow-x-auto', className)}>
      <ol className="flex items-center gap-1.5 text-xs whitespace-nowrap text-charcoal-subtle">
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1
          return (
            <li key={`${item.label}-${idx}`} className="flex items-center gap-1.5">
              {idx > 0 && (
                <IconChevronRight className="h-3.5 w-3.5 shrink-0 text-border-strong" />
              )}
              {isLast || !item.to ? (
                <span
                  aria-current={isLast ? 'page' : undefined}
                  className={cn(isLast ? 'font-semibold text-charcoal' : 'text-charcoal-subtle')}
                >
                  {item.label}
                </span>
              ) : (
                <Link
                  to={item.to}
                  className="transition-colors hover:text-forest-800"
                >
                  {item.label}
                </Link>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
