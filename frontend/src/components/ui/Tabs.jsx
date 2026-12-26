import { cn } from '../../utils/cn'

export function Tabs({ items, active, onChange, variant = 'pill', className }) {
  if (variant === 'underline') {
    return (
      <div className={cn('flex items-center gap-1 border-b border-border-subtle overflow-x-auto', className)}>
        {items.map((item) => {
          const isActive = item.value === active
          return (
            <button
              key={item.value}
              type="button"
              onClick={() => onChange(item.value)}
              className={cn(
                'relative shrink-0 cursor-pointer px-3.5 py-2.5 text-sm font-medium whitespace-nowrap transition-colors',
                isActive
                  ? 'text-forest-800'
                  : 'text-charcoal-muted hover:text-charcoal',
              )}
            >
              <span>{item.label}</span>
              {item.count !== undefined && (
                <span
                  className={cn(
                    'ml-2 rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums',
                    isActive
                      ? 'bg-forest-100 text-forest-800'
                      : 'bg-surface-subtle text-charcoal-subtle',
                  )}
                >
                  {item.count}
                </span>
              )}
              {isActive && (
                <span className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-forest-800" />
              )}
            </button>
          )
        })}
      </div>
    )
  }

  return (
    <div
      className={cn(
        'inline-flex items-center rounded-lg border border-border-subtle bg-surface-subtle/80 p-0.5',
        className,
      )}
    >
      {items.map((item) => {
        const isActive = item.value === active
        return (
          <button
            key={item.value}
            type="button"
            onClick={() => onChange(item.value)}
            className={cn(
              'cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-all duration-150',
              isActive
                ? 'bg-surface text-forest-900 shadow-xs dark:text-[var(--dark-primary)]'
                : 'text-charcoal-muted hover:text-charcoal',
            )}
          >
            {item.label}
          </button>
        )
      })}
    </div>
  )
}
