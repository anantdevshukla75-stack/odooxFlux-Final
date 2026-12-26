import { cn } from '../../utils/cn'

const VARIANTS = {
  primary:
    'bg-forest-800 text-white hover:bg-forest-700 active:bg-forest-900 border-transparent shadow-xs',
  secondary:
    'bg-sage-100 text-forest-900 hover:bg-sage-200 border-sage-200',
  outline:
    'bg-surface text-charcoal border-border-subtle hover:bg-surface-subtle hover:border-border-strong',
  ghost:
    'bg-transparent text-charcoal-muted border-transparent hover:bg-surface-subtle hover:text-charcoal',
  amber:
    'bg-amber-600 text-white hover:bg-amber-700 border-transparent shadow-xs',
  danger:
    'bg-status-danger text-white hover:bg-[#912018] border-transparent shadow-xs',
  dangerOutline:
    'bg-surface text-status-danger border-status-danger-border hover:bg-status-danger-bg',
}

const SIZES = {
  xs: 'h-7 px-2.5 text-xs rounded-md gap-1.5',
  sm: 'h-8.5 px-3 text-xs font-medium rounded-lg gap-1.5',
  md: 'h-10 px-4 text-sm font-medium rounded-lg gap-2',
  lg: 'h-11.5 px-5 text-sm font-semibold rounded-xl gap-2',
  icon: 'h-9 w-9 rounded-lg justify-center',
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  type = 'button',
  className,
  children,
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cn(
        'interactive-press inline-flex shrink-0 cursor-pointer items-center justify-center border font-medium whitespace-nowrap focus-visible:ring-2 focus-visible:ring-forest-600/35 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-55',
        VARIANTS[variant] || VARIANTS.primary,
        SIZES[size] || SIZES.md,
        className,
      )}
      {...props}
    >
      {loading && (
        <span
          className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
          aria-hidden="true"
        />
      )}
      {children}
    </button>
  )
}

const ICON_SIZES = {
  xs: 'h-7 w-7 rounded-md',
  sm: 'h-8 w-8 rounded-lg',
  md: 'h-9 w-9 rounded-lg',
  lg: 'h-10 w-10 rounded-xl',
}

export function IconButton({
  label,
  variant = 'ghost',
  size = 'md',
  type = 'button',
  className,
  children,
  ...props
}) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'interactive-press inline-flex shrink-0 cursor-pointer items-center justify-center border focus-visible:ring-2 focus-visible:ring-forest-600/35 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50',
        VARIANTS[variant] || VARIANTS.ghost,
        ICON_SIZES[size] || ICON_SIZES.md,
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
}
