import { NavLink } from 'react-router-dom'
import {
  IconAlertTriangle,
  IconBarChart,
  IconCalendar,
  IconChevronLeft,
  IconChevronRight,
  IconClipboardList,
  IconDashboard,
  IconFuel,
  IconLandmark,
  IconPackage,
  IconPlayCircle,
  IconReceipt,
  IconRupee,
  IconTag,
  IconTractor,
  IconUserCheck,
  IconUsers,
  IconWrench,
  IconX,
} from '../ui/Icons'
import { Tooltip } from '../ui/Tooltip'
import { useAuth } from '../../context/AuthContext'
import { ROLE_LABELS } from '../../constants/domain'
import { cn } from '../../utils/cn'
import brandLogo from '../../assets/logo.png'

const NAV_GROUPS = [
  {
    label: 'Operations',
    items: [
      { to: '/', label: 'Dashboard', icon: IconDashboard, end: true, roles: ['admin', 'manager'] },
      { to: '/bookings', label: 'Bookings', icon: IconClipboardList, roles: ['admin', 'manager'] },
      { to: '/schedule', label: 'Schedule', icon: IconCalendar, roles: ['admin', 'manager'] },
      { to: '/jobs', label: 'Jobs', icon: IconPlayCircle, roles: ['admin', 'manager', 'operator'] },
      { to: '/diesel/new', label: 'Log Diesel', icon: IconFuel, roles: ['operator'] },
    ],
  },
  {
    label: 'Records & Fleet',
    items: [
      { to: '/farmers', label: 'Farmers', icon: IconUsers, roles: ['admin', 'manager'] },
      { to: '/services', label: 'Catalogue', icon: IconTag, roles: ['admin', 'manager', 'operator'] },
      { to: '/machines', label: 'Machines', icon: IconTractor, roles: ['admin', 'manager', 'mechanic'] },
      { to: '/maintenance', label: 'Maintenance', icon: IconWrench, roles: ['admin', 'manager', 'mechanic'] },
      { to: '/breakdowns', label: 'Breakdowns', icon: IconAlertTriangle, roles: ['admin', 'manager', 'mechanic'] },
      { to: '/spare-parts', label: 'Spare Parts', icon: IconPackage, roles: ['admin', 'manager', 'mechanic'] },
      { to: '/tools', label: 'Small Tools', icon: IconClipboardList, roles: ['admin', 'manager', 'mechanic'] },
      { to: '/diesel', label: 'Diesel Logs', icon: IconFuel, roles: ['admin', 'manager', 'mechanic'] },
      { to: '/operators', label: 'Operators', icon: IconUserCheck, roles: ['admin', 'manager'] },
    ],
  },
  {
    label: 'Finance',
    items: [
      { to: '/invoices', label: 'Invoices & Payments', icon: IconReceipt, roles: ['admin', 'manager'] },
      { to: '/operator-pay', label: 'Operator Pay', icon: IconRupee, roles: ['admin', 'manager'] },
      { to: '/subsidy-claims', label: 'Subsidy Claims', icon: IconLandmark, roles: ['admin', 'manager'] },
      { to: '/reports', label: 'Reports', icon: IconBarChart, roles: ['admin', 'manager'] },
    ],
  },
]

function SidebarContent({ collapsed, onToggleCollapse, onCloseMobile }) {
  const { user } = useAuth()
  const role = user?.role || 'manager'

  return (
    <div className="flex h-full flex-col bg-forest-900 text-white dark:border-r dark:border-[var(--dark-border-subtle)] dark:bg-[var(--dark-surface)] dark:text-[var(--dark-text-primary)]">
      {/* Brand identity header */}
      <div
        className={cn(
          'flex h-16 shrink-0 items-center border-b border-white/10 dark:border-[var(--dark-border-subtle)]',
          collapsed ? 'justify-center px-2' : 'justify-between gap-2 px-3.5',
        )}
      >
        <div
          className={cn(
            'flex items-center overflow-hidden rounded-xl bg-white shadow-xs',
            collapsed ? 'h-10 w-10 p-1' : 'h-11 max-w-[176px] flex-1 px-2.5 py-1',
          )}
        >
          <img
            src={brandLogo}
            alt="Dharti Agri Rentals — Indore Operations Console"
            className={cn(
              'h-full w-full',
              collapsed ? 'object-cover object-left' : 'object-contain',
            )}
          />
        </div>

        {onCloseMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="cursor-pointer rounded-lg p-1.5 text-white/70 transition-colors hover:bg-white/10 hover:text-white dark:text-[var(--dark-text-muted)] dark:hover:bg-[var(--dark-surface-hover)] dark:hover:text-[var(--dark-text-primary)] lg:hidden"
          >
            <IconX className="h-5 w-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden cursor-pointer rounded-lg p-1.5 text-white/60 transition-colors hover:bg-white/10 hover:text-white dark:text-[var(--dark-text-muted)] dark:hover:bg-[var(--dark-surface-hover)] dark:hover:text-[var(--dark-text-primary)] lg:flex"
          >
            {collapsed ? (
              <IconChevronRight className="h-4 w-4" />
            ) : (
              <IconChevronLeft className="h-4 w-4" />
            )}
          </button>
        )}
      </div>

      {/* Navigation groups — strictly P0 scope */}
      <nav
        className="flex-1 space-y-5 overflow-y-auto px-3 py-4"
        aria-label="Main navigation"
      >
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter((item) => item.roles.includes(role))
          if (visibleItems.length === 0) return null
          return (
            <div key={group.label}>
              {!collapsed && (
                <p className="mb-1.5 px-2.5 text-[10px] font-semibold tracking-widest text-white/45 uppercase dark:text-[var(--dark-text-muted)]">
                  {group.label}
                </p>
              )}
              <ul className="space-y-0.5">
                {visibleItems.map((item) => {
                  const Icon = item.icon
                  const linkEl = (
                    <NavLink
                      to={item.to}
                      end={item.end}
                      onClick={onCloseMobile}
                      className={({ isActive }) =>
                        cn(
                          'relative flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium transition-all duration-150',
                          collapsed && 'justify-center px-2',
                          isActive
                            ? 'bg-white/12 text-white shadow-xs ring-1 ring-white/10 dark:bg-[var(--dark-primary-soft)] dark:text-[var(--dark-primary)] dark:ring-[var(--dark-primary)]/20'
                            : 'text-white/70 hover:bg-white/7 hover:text-white dark:text-[var(--dark-text-secondary)] dark:hover:bg-[var(--dark-surface-hover)] dark:hover:text-[var(--dark-text-primary)]',
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && !collapsed && (
                            <span
                              aria-hidden="true"
                              className="absolute top-1.5 bottom-1.5 left-0 w-0.5 rounded-full bg-amber-400 dark:bg-[var(--dark-primary)]"
                            />
                          )}
                          <Icon className="h-4.5 w-4.5 shrink-0" />
                          {!collapsed && <span className="truncate">{item.label}</span>}
                        </>
                      )}
                    </NavLink>
                  )
                  return (
                    <li key={item.to}>
                      {collapsed ? (
                        <Tooltip content={item.label} side="right" className="w-full justify-center">
                          {linkEl}
                        </Tooltip>
                      ) : (
                        linkEl
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        })}
      </nav>

      {/* Signed-in user summary */}
      <div className="shrink-0 border-t border-white/10 p-3 dark:border-[var(--dark-border-subtle)]">
        <div
          className={cn(
            'flex items-center gap-2.5 rounded-lg bg-forest-950/50 p-2 dark:border dark:border-[var(--dark-border-subtle)] dark:bg-[var(--dark-bg-secondary)]',
            collapsed && 'justify-center',
          )}
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-forest-600 text-xs font-semibold text-white dark:bg-[var(--dark-primary)] dark:text-[#071A11]">
            {(user?.full_name || 'D')
              .split(' ')
              .map((w) => w[0])
              .slice(0, 2)
              .join('')
              .toUpperCase()}
          </div>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-white dark:text-[var(--dark-text-primary)]">
                {user?.full_name || 'Staff User'}
              </p>
              <p className="truncate text-[11px] text-white/60 dark:text-[var(--dark-text-muted)]">
                {ROLE_LABELS[user?.role] || user?.role}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export function Sidebar({ collapsed, onToggleCollapse, mobileOpen, onCloseMobile }) {
  return (
    <>
      {/* Desktop collapsible sidebar */}
      <aside
        className={cn(
          'hidden shrink-0 transition-[width] duration-200 ease-out lg:sticky lg:top-0 lg:block lg:h-screen',
          collapsed ? 'w-[72px]' : 'w-[248px]',
        )}
      >
        <SidebarContent
          collapsed={collapsed}
          onToggleCollapse={onToggleCollapse}
        />
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="anim-fade-in fixed inset-0 bg-forest-950/50 backdrop-blur-[1px] dark:bg-black/65"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="anim-drawer-left relative z-10 h-full w-[264px] max-w-[82vw] shadow-2xl">
            <SidebarContent collapsed={false} onCloseMobile={onCloseMobile} />
          </aside>
        </div>
      )}
    </>
  )
}
