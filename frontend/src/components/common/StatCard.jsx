import { cn } from '../../utils/cn'
import { useTheme } from '../../context/ThemeContext'
import GlareHover from '../../animations/GlareHover'
import { TiltCard } from '../../animations/TiltCard'

const TONE_ICON = {
  forest: 'bg-forest-50 text-forest-700 border-forest-100',
  amber: 'bg-amber-50 text-amber-700 border-amber-100',
  info: 'bg-status-info-bg text-status-info border-status-info-border',
  danger: 'bg-status-danger-bg text-status-danger border-status-danger-border',
  neutral: 'bg-sage-50 text-charcoal-muted border-sage-100',
}

export function StatCard({
  label,
  value,
  subtext,
  icon: Icon,
  tone = 'forest',
  className,
}) {
  const { isDark } = useTheme()

  return (
    <TiltCard className="h-full">
      <GlareHover
        mode="follow"
        variant="sheen"
        glareColor={isDark ? '#4ADE80' : '#296b4f'}
        glareOpacity={isDark ? 0.24 : 0.24}
        glareSize={54}
        softness={0.72}
        blendMode={isDark ? 'screen' : 'normal'}
        borderRadius="0.75rem"
        borderColor="var(--color-border-subtle)"
        background="var(--color-surface)"
        rimGlint={true}
        className={cn(
          'flex h-full flex-col justify-between rounded-xl p-4 shadow-[var(--shadow-card)] transition-colors hover:border-border-strong/80',
          className,
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <span className="text-xs font-medium text-charcoal-muted">{label}</span>
          {Icon && (
            <span
              className={cn(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border',
                TONE_ICON[tone] || TONE_ICON.forest,
              )}
            >
              <Icon className="h-4 w-4" />
            </span>
          )}
        </div>
        <div className="mt-2.5">
          <p className="font-display text-2xl font-bold tracking-tight text-charcoal tabular-nums">
            {value}
          </p>
          {subtext && (
            <p className="mt-1 text-xs text-charcoal-subtle">{subtext}</p>
          )}
        </div>
      </GlareHover>
    </TiltCard>
  )
}
