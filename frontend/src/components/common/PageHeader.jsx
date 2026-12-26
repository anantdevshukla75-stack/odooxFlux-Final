import { Link } from 'react-router-dom'
import { IconArrowLeft } from '../ui/Icons'
import { Breadcrumb } from './Breadcrumb'
import { cn } from '../../utils/cn'

export function PageHeader({
  title,
  description,
  backTo,
  backLabel = 'Back',
  breadcrumbs,
  badge,
  actions,
  className,
}) {
  return (
    <div className={cn('mb-6 flex flex-col gap-2.5', className)}>
      {breadcrumbs?.length ? (
        <Breadcrumb items={breadcrumbs} />
      ) : backTo ? (
        <Link
          to={backTo}
          className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-charcoal-muted transition-colors hover:text-forest-800"
        >
          <IconArrowLeft className="h-3.5 w-3.5" />
          {backLabel}
        </Link>
      ) : null}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-xl font-bold tracking-tight text-charcoal sm:text-2xl">
              {title}
            </h1>
            {badge}
          </div>
          {description && (
            <p className="mt-1 max-w-2xl text-sm text-charcoal-muted">
              {description}
            </p>
          )}
        </div>
        {actions && (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {actions}
          </div>
        )}
      </div>
    </div>
  )
}
