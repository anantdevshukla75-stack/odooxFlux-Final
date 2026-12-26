import { createElement } from 'react'
import { IconAlertCircle, IconInfo, IconRefresh, IconSprout } from '../ui/Icons'
import { Button } from '../ui/Button'
import { cn } from '../../utils/cn'

export function LoadingRows({ rows = 5, className }) {
  return (
    <div className={cn('space-y-3 p-5', className)} aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4">
          <div className="skeleton-shimmer h-9 w-9 shrink-0 rounded-lg" />
          <div className="flex-1 space-y-2">
            <div className="skeleton-shimmer h-3.5 w-1/3 rounded" />
            <div className="skeleton-shimmer h-3 w-1/2 rounded" />
          </div>
          <div className="skeleton-shimmer hidden h-6 w-20 rounded-full sm:block" />
        </div>
      ))}
    </div>
  )
}

export function StatCardSkeleton({ count = 4, className }) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading metrics"
      className={cn('grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4', className)}
    >
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-xl border border-border-subtle bg-surface p-4 shadow-[var(--shadow-card)]"
        >
          <div className="flex items-start justify-between">
            <div className="skeleton-shimmer h-3 w-24 rounded" />
            <div className="skeleton-shimmer h-8 w-8 rounded-lg" />
          </div>
          <div className="skeleton-shimmer mt-3 h-7 w-28 rounded" />
          <div className="skeleton-shimmer mt-2 h-3 w-36 rounded" />
        </div>
      ))}
    </div>
  )
}

export function CardSkeleton({ lines = 3, className }) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading content"
      className={cn(
        'space-y-3 rounded-xl border border-border-subtle bg-surface p-5 shadow-[var(--shadow-card)]',
        className,
      )}
    >
      <div className="skeleton-shimmer h-4 w-1/3 rounded" />
      {Array.from({ length: lines }).map((_, i) => (
        <div
          key={i}
          className={cn('skeleton-shimmer h-3 rounded', i === lines - 1 ? 'w-2/3' : 'w-full')}
        />
      ))}
    </div>
  )
}

export function PageLoader({ label = 'Loading workspace…' }) {
  return (
    <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 p-8 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-forest-50 text-forest-700">
        <IconSprout className="h-5 w-5 animate-pulse" />
      </div>
      <p className="text-sm font-medium text-charcoal-muted">{label}</p>
    </div>
  )
}

export function ErrorState({
  title = 'Unable to load data',
  error,
  onRetry,
  className,
}) {
  const message =
    typeof error === 'string'
      ? error
      : error?.message || 'Something went wrong while contacting the server.'

  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border border-status-danger-border bg-status-danger-bg/60 px-6 py-10 text-center',
        className,
      )}
    >
      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-status-danger/10 text-status-danger">
        <IconAlertCircle className="h-5 w-5" />
      </div>
      <h3 className="mt-3 text-sm font-semibold text-charcoal">{title}</h3>
      <p className="mt-1 max-w-md text-xs leading-relaxed text-charcoal-muted">
        {message}
      </p>
      {error?.code && (
        <span className="mt-2 rounded bg-surface px-2 py-0.5 font-mono text-[11px] text-charcoal-subtle">
          {error.code}
        </span>
      )}
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry} className="mt-4">
          <IconRefresh className="h-3.5 w-3.5" />
          Try again
        </Button>
      )}
    </div>
  )
}

export function EmptyState({
  icon = IconInfo,
  title = 'No records yet',
  description,
  action,
  className,
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center px-6 py-12 text-center',
        className,
      )}
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-border-subtle bg-canvas text-charcoal-subtle">
        {createElement(icon, { className: 'h-5 w-5' })}
      </div>
      <h3 className="mt-3 text-sm font-semibold text-charcoal">{title}</h3>
      {description && (
        <p className="mt-1 max-w-sm text-xs leading-relaxed text-charcoal-subtle">
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
