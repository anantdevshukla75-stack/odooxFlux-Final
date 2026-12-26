import { useTheme } from '../../context/ThemeContext'
import { IconMoon, IconSun } from '../ui/Icons'
import { cn } from '../../utils/cn'

/**
 * Compact Sun/Moon theme toggle button using the existing motion & focus styles.
 * Default state shows Moon in light mode and Sun in dark mode.
 */
export function ThemeToggle({ className }) {
  const { isDark, toggleTheme } = useTheme()
  const label = isDark ? 'Switch to light mode' : 'Switch to dark mode'

  return (
    <button
      type="button"
      onClick={(e) => toggleTheme(e)}
      aria-label={label}
      title={label}
      aria-pressed={isDark}
      className={cn(
        'btn-motion btn-outline-lift relative inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-border-subtle bg-surface text-charcoal-muted hover:border-border-strong hover:bg-surface-subtle hover:text-charcoal focus-visible:ring-2 focus-visible:ring-forest-600/40 focus-visible:ring-offset-1 focus-visible:outline-none',
        className,
      )}
    >
      <span className="relative h-4.5 w-4.5">
        <IconSun
          className={cn(
            'absolute inset-0 h-4.5 w-4.5 text-amber-500 transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
            isDark
              ? 'rotate-0 scale-100 opacity-100'
              : '-rotate-90 scale-50 opacity-0',
          )}
        />
        <IconMoon
          className={cn(
            'absolute inset-0 h-4.5 w-4.5 transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
            isDark
              ? 'rotate-90 scale-50 opacity-0'
              : 'rotate-0 scale-100 opacity-100',
          )}
        />
      </span>
    </button>
  )
}
