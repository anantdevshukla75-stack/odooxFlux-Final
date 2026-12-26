import { cn } from '../../utils/cn'

export function FormSection({ title, description, children, className }) {
  return (
    <section className={cn('space-y-4', className)}>
      {(title || description) && (
        <div className="border-b border-border-subtle/70 pb-2.5">
          {title && <h3 className="text-sm font-semibold text-charcoal">{title}</h3>}
          {description && (
            <p className="mt-0.5 text-xs text-charcoal-subtle">{description}</p>
          )}
        </div>
      )}
      {children}
    </section>
  )
}

export function FormGrid({ cols = 2, children, className }) {
  const colClass =
    cols === 1
      ? 'grid-cols-1'
      : cols === 3
        ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
        : 'grid-cols-1 sm:grid-cols-2'

  return <div className={cn('grid gap-4', colClass, className)}>{children}</div>
}

export function FormActions({ children, className }) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-end gap-2.5 border-t border-border-subtle pt-4',
        className,
      )}
    >
      {children}
    </div>
  )
}
