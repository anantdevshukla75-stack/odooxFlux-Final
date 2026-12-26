import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  IconChevronDown,
  IconClock,
  IconLogOut,
  IconMenu,
  IconPlus,
} from '../ui/Icons'
import { Button } from '../ui/Button'
import { Badge } from '../ui/Badge'
import { Dropdown, DropdownItem } from '../ui/Dropdown'
import { Breadcrumb } from '../common/Breadcrumb'
import { ThemeToggle } from '../common/ThemeToggle'
import { useAuth } from '../../context/AuthContext'
import { isMockMode } from '../../services/apiClient'
import { ROLE_LABELS } from '../../constants/domain'

function formatTodayIST() {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  }).format(new Date())
}

const SEGMENT_LABELS = {
  bookings: 'Bookings',
  new: 'New Booking',
  schedule: 'Schedule',
  farmers: 'Farmers',
  services: 'Rental Catalogue',
  machines: 'Machines',
  operators: 'Operators',
  jobs: 'Jobs',
  invoices: 'Invoices & Payments',
  tools: 'Small Tools',
  'tool-rentals': 'Tool Rentals',
  diesel: 'Diesel Logs',
  maintenance: 'Maintenance',
  breakdowns: 'Breakdowns',
  'spare-parts': 'Spare Parts',
  'operator-pay': 'Operator Pay',
  'subsidy-claims': 'Subsidy Claims',
  reports: 'Reports & Analytics',
}

function buildTopbarBreadcrumbs(pathname) {
  if (pathname === '/') return [{ label: 'Operations' }, { label: 'Dashboard' }]
  const segments = pathname.split('/').filter(Boolean)
  const root = segments[0]
  const items = [
    {
      label: SEGMENT_LABELS[root] || root,
      to: root === 'tool-rentals' ? '/tools' : `/${root}`,
    },
  ]
  if (segments.length > 1) {
    const second = segments[1]
    const label =
      root === 'diesel' && second === 'new'
        ? 'Log Diesel'
        : SEGMENT_LABELS[second] || 'Details'
    items.push({ label })
  }
  return items
}

export function Topbar({ onOpenMobile }) {
  const { user, logout, hasRole } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const mockActive = isMockMode()
  const crumbs = buildTopbarBreadcrumbs(location.pathname)

  const handleLogout = async () => {
    await logout()
    navigate('/login')
  }

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border-subtle bg-surface/98 px-4 sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobile}
          aria-label="Open navigation menu"
          className="cursor-pointer rounded-lg p-2 text-charcoal-muted transition-colors hover:bg-surface-subtle hover:text-charcoal lg:hidden"
        >
          <IconMenu className="h-5 w-5" />
        </button>

        <Breadcrumb items={crumbs} className="hidden sm:flex" />

        {mockActive && (
          <Badge tone="amber" dot className="hidden md:inline-flex">
            Mock API
          </Badge>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2.5">
        <div className="hidden items-center gap-1.5 text-xs text-charcoal-subtle xl:flex">
          <IconClock className="h-3.5 w-3.5" />
          <span>{formatTodayIST()} · IST</span>
        </div>

        <ThemeToggle />

        {hasRole('admin', 'manager') && (
          <Link to="/bookings/new">
            <Button
              size="sm"
              variant="primary"
              icon={<IconPlus className="h-4 w-4" />}
              iconEffect="plus"
            >
              <span className="hidden sm:inline">New Booking</span>
            </Button>
          </Link>
        )}

        <Dropdown
          trigger={
            <button
              type="button"
              className="flex cursor-pointer items-center gap-2 rounded-lg border border-border-subtle bg-surface px-2.5 py-1.5 text-left transition-colors hover:bg-surface-subtle"
            >
              <div className="flex h-6.5 w-6.5 items-center justify-center rounded-full bg-forest-100 text-[11px] font-bold text-forest-800">
                {(user?.full_name || 'U')[0].toUpperCase()}
              </div>
              <div className="hidden leading-tight md:block">
                <p className="text-xs font-semibold text-charcoal">{user?.full_name}</p>
                <p className="text-[10px] text-charcoal-subtle">
                  {ROLE_LABELS[user?.role] || user?.role}
                </p>
              </div>
              <IconChevronDown className="h-3.5 w-3.5 text-charcoal-subtle" />
            </button>
          }
        >
          <div className="border-b border-border-subtle px-2.5 py-2 md:hidden">
            <p className="text-xs font-semibold text-charcoal">{user?.full_name}</p>
            <p className="text-[11px] text-charcoal-subtle">
              {ROLE_LABELS[user?.role] || user?.role}
            </p>
          </div>
          <DropdownItem danger onClick={handleLogout}>
            <IconLogOut className="h-3.5 w-3.5" />
            Sign out
          </DropdownItem>
        </Dropdown>
      </div>
    </header>
  )
}
