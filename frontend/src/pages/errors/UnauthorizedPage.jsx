import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { getDefaultRouteForRole } from '../../utils/roleRoutes'
import { ROLE_LABELS } from '../../constants/domain'
import { PageTransition } from '../../animations'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { IconArrowLeft, IconLock } from '../../components/ui/Icons'

export function UnauthorizedPage() {
  const { user } = useAuth()
  const location = useLocation()
  const homePath = getDefaultRouteForRole(user?.role)
  const attemptedPath = location.state?.attemptedPath

  return (
    <PageTransition>
      <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-amber-100 bg-amber-50 text-amber-700">
          <IconLock className="h-6 w-6" />
        </div>
        <div className="mt-4 flex items-center gap-2">
          <Badge tone="amber">403 · Access restricted</Badge>
        </div>
        <h1 className="mt-3 font-display text-2xl font-bold text-charcoal">
          You don’t have access to this page
        </h1>
        <p className="mt-1.5 max-w-md text-sm leading-relaxed text-charcoal-muted">
          Your current role (<strong>{ROLE_LABELS[user?.role] || user?.role || 'Unknown'}</strong>)
          is not permitted to open{' '}
          {attemptedPath ? (
            <code className="rounded bg-surface-subtle px-1.5 py-0.5 font-mono text-xs text-charcoal">
              {attemptedPath}
            </code>
          ) : (
            'this section'
          )}
          . Backend authorization enforces these permissions on every API request.
        </p>
        <Link to={homePath} className="mt-6">
          <Button variant="primary" size="sm">
            <IconArrowLeft className="h-4 w-4" />
            Return to my workspace
          </Button>
        </Link>
      </div>
    </PageTransition>
  )
}
