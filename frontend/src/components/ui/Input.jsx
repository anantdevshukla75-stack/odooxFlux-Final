import { cn } from '../../utils/cn'
import { IconSearch, IconX } from './Icons'

export function FormField({ label, htmlFor, required, hint, error, className, children }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      {label && (
        <label
          htmlFor={htmlFor}
          className="block text-xs font-semibold tracking-wide text-charcoal"
        >
          {label}
          {required && <span className="ml-0.5 text-status-danger">*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p className="text-xs font-medium text-status-danger" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-charcoal-subtle">{hint}</p>
      ) : null}
    </div>
  )
}

const controlBase =
  'block w-full rounded-lg border border-border-subtle bg-surface px-3 text-sm text-charcoal placeholder:text-charcoal-subtle/80 transition-colors duration-150 focus:border-forest-600 focus:ring-2 focus:ring-forest-600/15 focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:text-charcoal-muted'

export function Input({ className, error, suffix, prefix, id, ...props }) {
  if (suffix || prefix) {
    return (
      <div
        className={cn(
          'flex items-center overflow-hidden rounded-lg border bg-surface transition-colors duration-150 focus-within:border-forest-600 focus-within:ring-2 focus-within:ring-forest-600/15',
          error ? 'border-status-danger' : 'border-border-subtle',
          props.disabled && 'bg-surface-subtle',
          className,
        )}
      >
        {prefix && (
          <span className="flex h-10 shrink-0 items-center border-r border-border-subtle bg-surface-subtle/70 px-3 text-xs font-medium text-charcoal-muted">
            {prefix}
          </span>
        )}
        <input
          id={id}
          className="h-10 min-w-0 flex-1 border-0 bg-transparent px-3 text-sm text-charcoal placeholder:text-charcoal-subtle/80 focus:outline-none disabled:cursor-not-allowed"
          {...props}
        />
        {suffix && (
          <span className="flex h-10 shrink-0 items-center border-l border-border-subtle bg-surface-subtle/70 px-3 text-xs font-medium text-charcoal-muted">
            {suffix}
          </span>
        )}
      </div>
    )
  }

  return (
    <input
      id={id}
      className={cn(
        controlBase,
        'h-10',
        error && 'border-status-danger focus:border-status-danger focus:ring-status-danger/15',
        className,
      )}
      {...props}
    />
  )
}

export function SearchInput({
  value,
  onChange,
  onClear,
  placeholder = 'Search…',
  className,
  ...props
}) {
  const handleClear = () => {
    if (onClear) {
      onClear()
    } else if (onChange) {
      onChange({ target: { value: '' } })
    }
  }

  return (
    <div className={cn('relative', className)}>
      <IconSearch className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-charcoal-subtle" />
      <Input
        type="search"
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        className={cn('pl-9', value && 'pr-8')}
        {...props}
      />
      {value && (
        <button
          type="button"
          onClick={handleClear}
          aria-label="Clear search"
          className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer rounded-md p-1 text-charcoal-subtle transition-colors hover:bg-surface-subtle hover:text-charcoal"
        >
          <IconX className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  )
}

export function DateTimeInput({ timezoneLabel = 'IST', ...props }) {
  return (
    <Input
      type="datetime-local"
      suffix={timezoneLabel}
      {...props}
    />
  )
}

export function Select({ className, error, children, ...props }) {
  return (
    <select
      className={cn(
        controlBase,
        'h-10 pr-8',
        error && 'border-status-danger focus:border-status-danger focus:ring-status-danger/15',
        className,
      )}
      {...props}
    >
      {children}
    </select>
  )
}

export function Textarea({ className, error, rows = 3, ...props }) {
  return (
    <textarea
      rows={rows}
      className={cn(
        controlBase,
        'py-2.5 leading-relaxed',
        error && 'border-status-danger focus:border-status-danger focus:ring-status-danger/15',
        className,
      )}
      {...props}
    />
  )
}
