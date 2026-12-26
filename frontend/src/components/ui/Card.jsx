import { cn } from '../../utils/cn'
import { useTheme } from '../../context/ThemeContext'
import GlareHover from '../../animations/GlareHover'
import { TiltCard } from '../../animations/TiltCard'

export function Card({ glare = false, className, children, ...props }) {
  const { isDark } = useTheme()

  if (glare) {
    return (
      <TiltCard className="h-full">
        <GlareHover
          mode="follow"
          variant="sheen"
          glareColor={isDark ? '#4ADE80' : '#296b4f'}
          glareOpacity={isDark ? 0.22 : 0.22}
          glareSize={52}
          softness={0.72}
          blendMode={isDark ? 'screen' : 'normal'}
          borderRadius="0.75rem"
          borderColor="var(--color-border-subtle)"
          background="var(--color-surface)"
          rimGlint={true}
          className={cn(
            'h-full rounded-xl shadow-[var(--shadow-card)] transition-colors hover:border-border-strong/80',
            className,
          )}
          {...props}
        >
          {children}
        </GlareHover>
      </TiltCard>
    )
  }

  return (
    <div
      className={cn(
        'rounded-xl border border-border-subtle bg-surface shadow-[var(--shadow-card)]',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  )
}

export function CardHeader({ title, description, action, className }) {
  return (
    <div
      className={cn(
        'flex flex-col gap-2 border-b border-border-subtle/80 px-5 py-4 sm:flex-row sm:items-center sm:justify-between',
        className,
      )}
    >
      <div className="min-w-0">
        {title && (
          <h3 className="text-sm font-semibold text-charcoal">{title}</h3>
        )}
        {description && (
          <p className="mt-0.5 text-xs text-charcoal-subtle">{description}</p>
        )}
      </div>
      {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
    </div>
  )
}

export function CardBody({ className, children }) {
  return <div className={cn('p-5', className)}>{children}</div>
}
