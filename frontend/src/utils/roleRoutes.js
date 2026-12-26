/**
 * Centralized post-login and fallback route mapping per user role.
 * Strictly aligned with PLAN.md Section 2.1 and App.jsx route guards.
 */
export function getDefaultRouteForRole(role) {
  switch (role) {
    case 'operator':
      return '/jobs'
    case 'mechanic':
      return '/machines'
    case 'admin':
    case 'manager':
    default:
      return '/'
  }
}

export function canAccessPath(role, pathname) {
  if (!role || !pathname || pathname === '/login') return false
  if (role === 'admin' || role === 'manager') return true
  if (role === 'operator') {
    return (
      pathname.startsWith('/jobs') ||
      pathname.startsWith('/services') ||
      pathname === '/diesel/new'
    )
  }
  if (role === 'mechanic') {
    return (
      pathname.startsWith('/machines') ||
      pathname.startsWith('/tools') ||
      pathname.startsWith('/tool-rentals') ||
      pathname === '/diesel' ||
      pathname.startsWith('/maintenance') ||
      pathname.startsWith('/breakdowns') ||
      pathname.startsWith('/spare-parts')
    )
  }
  return false
}
