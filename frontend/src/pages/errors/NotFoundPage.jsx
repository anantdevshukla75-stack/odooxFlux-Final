import { Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { getDefaultRouteForRole } from '../../utils/roleRoutes'
import { PageTransition } from '../../animations'
import { Button } from '../../components/ui/Button'
import { IconArrowLeft, IconInfo } from '../../components/ui/Icons'

export function NotFoundPage() {
  const { user } = useAuth()
  const homePath = getDefaultRouteForRole(user?.role)

  return (
    <PageTransition>
      <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-border-subtle bg-surface text-charcoal-subtle shadow-[var(--shadow-card)]">
          <IconInfo className="h-6 w-6" />
        </div>
        <h1 className="mt-4 font-display text-2xl font-bold text-charcoal">
          Page not found
        </h1>
        <p className="mt-1.5 max-w-sm text-sm text-charcoal-muted">
          The route you requested does not exist or is outside the current P0 MVP
          scope.
        </p>
        <Link to={homePath} className="mt-6">
          <Button variant="primary" size="sm">
            <IconArrowLeft className="h-4 w-4" />
            Return to workspace
          </Button>
        </Link>
      </div>
    </PageTransition>
  )
}
