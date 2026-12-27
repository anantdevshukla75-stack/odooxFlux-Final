import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'
import { AssistantWidget } from '../assistant/AssistantWidget'
import { isMockMode } from '../../services/apiClient'
import { useAuth } from '../../context/AuthContext'
import { useTheme } from '../../context/ThemeContext'
import { LightTunnel } from '../../animations'
import {
  IconCalendar,
  IconClipboardList,
  IconDashboard,
  IconFuel,
  IconInfo,
  IconMenu,
  IconPlayCircle,
  IconTag,
  IconTractor,
  IconWrench,
} from '../ui/Icons'
import { cn } from '../../utils/cn'

const MOBILE_NAV = {
  admin: [
    { to: '/', label: 'Home', icon: IconDashboard, end: true },
    { to: '/bookings', label: 'Queue', icon: IconClipboardList },
    { to: '/schedule', label: 'Schedule', icon: IconCalendar },
    { to: '/jobs', label: 'Jobs', icon: IconPlayCircle },
  ],
  manager: [
    { to: '/', label: 'Home', icon: IconDashboard, end: true },
    { to: '/bookings', label: 'Queue', icon: IconClipboardList },
    { to: '/schedule', label: 'Schedule', icon: IconCalendar },
    { to: '/jobs', label: 'Jobs', icon: IconPlayCircle },
  ],
  operator: [
    { to: '/jobs', label: 'My Jobs', icon: IconPlayCircle },
    { to: '/diesel/new', label: 'Diesel', icon: IconFuel },
    { to: '/services', label: 'Rates', icon: IconTag },
  ],
  mechanic: [
    { to: '/machines', label: 'Machines', icon: IconTractor },
    { to: '/tools', label: 'Tools', icon: IconWrench },
    { to: '/diesel', label: 'Diesel', icon: IconFuel },
  ],
}

export function AppLayout() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const { user } = useAuth()
  const { isDark } = useTheme()
  const mockActive = isMockMode()
  const bottomItems = MOBILE_NAV[user?.role] || MOBILE_NAV.manager

  return (
    <div className="flex min-h-screen bg-canvas">
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="relative flex min-w-0 flex-1 flex-col overflow-x-clip">
        {/* Subtle cursor-reactive WebGL2 background for the complete right-hand workspace */}
        <div
          className="no-print pointer-events-none absolute inset-0 overflow-clip"
          aria-hidden="true"
        >
          <div className="sticky top-0 h-screen w-full">
            <LightTunnel
              cableColor={isDark ? '#4ADE80' : '#4f8068'}
              pulseColor={isDark ? '#FBBF24' : '#2e7d5b'}
              tunnelColor={isDark ? '#1B2722' : '#94b09f'}
              tunnelOpacity={isDark ? 0.06 : 0.06}
              speed={0.06}
              pulseSpeed={1.1}
              pulseDensity={0.32}
              cableCount={36}
              thickness={0.28}
              size={1.15}
              fadeNear={0.16}
              fadeFar={3.2}
              glow={isDark ? 0.85 : 0.45}
              brightness={isDark ? 0.9 : 0.85}
              opacity={isDark ? 0.3 : 0.2}
              mouseInteraction={true}
              mouseStrength={0.14}
              clickSurge={true}
              lightMode={!isDark}
              dpr={1}
              intro={true}
              className="h-full w-full"
            />
          </div>
        </div>

        <div className="relative z-10 flex min-w-0 flex-1 flex-col">
          <Topbar onOpenMobile={() => setMobileMenuOpen(true)} />

          {mockActive && (
            <div className="flex items-center gap-2 border-b border-amber-100 bg-amber-50/95 px-4 py-1.5 text-xs text-amber-700 sm:px-6">
              <IconInfo className="h-3.5 w-3.5 shrink-0" />
              <span>
                <strong>Demo Mode:</strong> Using isolated mock API fixtures matching{' '}
                <code className="rounded bg-amber-100/80 px-1 py-0.5 font-mono text-[11px]">
                  PLAN.md
                </code>
                . Changes stay in browser memory only. Set{' '}
                <code className="rounded bg-amber-100/80 px-1 py-0.5 font-mono text-[11px]">
                  VITE_USE_MOCK_API=false
                </code>{' '}
                to connect to FastAPI.
              </span>
            </div>
          )}

          <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 pb-24 sm:px-6 md:pb-8 lg:px-8">
            <Outlet />
          </main>
        </div>
      </div>

      {/* Mobile bottom quick navigation for fast field access */}
      <nav
        aria-label="Mobile quick navigation"
        className="fixed right-0 bottom-0 left-0 z-30 flex items-center justify-around border-t border-border-subtle bg-surface/98 px-2 py-1.5 md:hidden"
      >
        {bottomItems.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'flex min-w-14 flex-col items-center gap-0.5 rounded-lg px-2 py-1 text-[10px] font-medium transition-colors',
                  isActive ? 'text-forest-800' : 'text-charcoal-subtle',
                )
              }
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </NavLink>
          )
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="flex min-w-14 cursor-pointer flex-col items-center gap-0.5 rounded-lg px-2 py-1 text-[10px] font-medium text-charcoal-subtle transition-colors hover:text-forest-800"
        >
          <IconMenu className="h-5 w-5" />
          <span>More</span>
        </button>
      </nav>

      {/* Global authenticated Dharti AI Assistant */}
      <AssistantWidget />
    </div>
  )
}
