import { cn } from '../../utils/cn'

export function TableContainer({ children, className }) {
  return (
    <div className={cn('w-full overflow-x-auto', className)}>
      <table className="w-full min-w-[640px] border-collapse text-left text-sm">
        {children}
      </table>
    </div>
  )
}

export function TableHead({ children }) {
  return (
    <thead className="border-b border-border-subtle bg-canvas/70">
      {children}
    </thead>
  )
}

export function Th({ children, className, align = 'left' }) {
  return (
    <th
      scope="col"
      className={cn(
        'px-4 py-3 text-[11px] font-semibold tracking-wider text-charcoal-subtle uppercase whitespace-nowrap',
        align === 'right' && 'text-right',
        align === 'center' && 'text-center',
        className,
      )}
    >
      {children}
    </th>
  )
}

export function Tr({ children, className, onClick }) {
  return (
    <tr
      onClick={onClick}
      className={cn(
        'border-b border-border-subtle/70 transition-colors last:border-b-0',
        onClick
          ? 'cursor-pointer hover:bg-forest-50/50 dark:hover:bg-[var(--dark-surface-hover)]/70'
          : 'hover:bg-canvas/50 dark:hover:bg-[var(--dark-surface-hover)]/45',
        className,
      )}
    >
      {children}
    </tr>
  )
}

export function Td({ children, className, align = 'left' }) {
  return (
    <td
      className={cn(
        'px-4 py-3.5 align-middle text-sm text-charcoal',
        align === 'right' && 'text-right',
        align === 'center' && 'text-center',
        className,
      )}
    >
      {children}
    </td>
  )
}
