import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { canAccessPath, getDefaultRouteForRole } from '../../utils/roleRoutes'
import { isValidPhone } from '../../utils/validation'
import { isMockMode } from '../../services/apiClient'
import { Button } from '../../components/ui/Button'
import { FormField, Input } from '../../components/ui/Input'
import { Badge } from '../../components/ui/Badge'
import { PageLoader } from '../../components/common/StateViews'
import {
  IconAlertCircle,
  IconEye,
  IconEyeOff,
  IconPhone,
  IconShield,
  IconSprout,
} from '../../components/ui/Icons'

const DEMO_ACCOUNTS = [
  { label: 'Owner / Admin', phone: '9826011001', role: 'Dashboard, pricing & full access' },
  { label: 'Manager / Dispatcher', phone: '9826011002', role: 'Bookings, schedule & billing' },
  { label: 'Operator', phone: '9826011003', role: 'Assigned jobs (mobile view)' },
  { label: 'Mechanic / Storekeeper', phone: '9826011004', role: 'Fleet machine status' },
]

export function LoginPage() {
  const {
    isAuthenticated,
    isInitializing,
    sessionExpired,
    authError,
    user,
    login,
    clearSessionNotice,
  } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const mockActive = isMockMode()

  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [fieldErrors, setFieldErrors] = useState({})
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (isInitializing) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas">
        <PageLoader label="Restoring session…" />
      </div>
    )
  }

  if (isAuthenticated) {
    const fromPath = location.state?.from?.pathname
    const dest =
      fromPath && canAccessPath(user?.role, fromPath)
        ? fromPath
        : getDefaultRouteForRole(user?.role)
    return <Navigate to={dest} replace />
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    clearSessionNotice()

    const trimmedPhone = phone.trim()
    const nextErrors = {}
    if (!trimmedPhone) {
      nextErrors.phone = 'Enter your registered phone number.'
    } else if (!isValidPhone(trimmedPhone)) {
      nextErrors.phone = 'Enter a valid 10-digit Indian mobile number.'
    }
    if (!password) {
      nextErrors.password = 'Enter your password.'
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors)
      return
    }
    setFieldErrors({})

    setSubmitting(true)
    try {
      const res = await login({ phone: trimmedPhone, password })
      const role = res?.user?.role
      const fromPath = location.state?.from?.pathname
      const target =
        fromPath && canAccessPath(role, fromPath)
          ? fromPath
          : getDefaultRouteForRole(role)
      toast.success(`Signed in as ${res?.user?.full_name || 'staff'}.`, 'Welcome back')
      navigate(target, { replace: true })
    } catch (err) {
      if (err?.fieldErrors) {
        setFieldErrors(err.fieldErrors)
      }
      if (err?.status === 401 || err?.code === 'INVALID_CREDENTIALS') {
        setError('Invalid phone number or password. Please try again.')
      } else {
        setError(err?.message || 'Unable to sign in. Please check server connectivity.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  const fillDemo = (demoPhone) => {
    setPhone(demoPhone)
    setPassword('demo')
    setFieldErrors({})
    setError('')
    clearSessionNotice()
  }

  const noticeMessage =
    error ||
    (sessionExpired ? 'Your session expired. Please sign in again to continue.' : '') ||
    authError ||
    ''

  return (
    <div className="grid min-h-screen bg-canvas lg:grid-cols-12">
      {/* Left operational identity panel */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-forest-900 p-10 text-white lg:col-span-5 lg:flex xl:p-14">
        <div className="pointer-events-none absolute -right-24 -bottom-24 h-80 w-80 rounded-full bg-forest-700/30" />
        <div className="pointer-events-none absolute -top-20 -left-20 h-64 w-64 rounded-full bg-amber-500/10" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20 text-amber-100 ring-1 ring-amber-500/35">
            <IconSprout className="h-5.5 w-5.5" />
          </div>
          <div>
            <p className="font-display text-base font-bold tracking-tight">
              Dharti Agri Rentals
            </p>
            <p className="text-xs text-white/60">Indore Operations Console</p>
          </div>
        </div>

        <div className="relative z-10 max-w-md space-y-5">
          <h1 className="font-display text-3xl leading-tight font-bold tracking-tight">
            One dispatch ledger from booking enquiry to final payment.
          </h1>
          <p className="text-sm leading-relaxed text-white/75">
            Built for agricultural machinery rental operations across Indore villages—keep
            field records in acres, prevent double-booking of tractors and operators,
            verify job readings, and track clear farmer balances in INR.
          </p>

          <div className="grid grid-cols-3 gap-3 border-t border-white/10 pt-5">
            <div>
              <p className="font-display text-lg font-bold tabular-nums">~1,200</p>
              <p className="text-[11px] text-white/60">Farmers served</p>
            </div>
            <div>
              <p className="font-display text-lg font-bold tabular-nums">40</p>
              <p className="text-[11px] text-white/60">Villages covered</p>
            </div>
            <div>
              <p className="font-display text-lg font-bold tabular-nums">0% GST</p>
              <p className="text-[11px] text-white/60">MVP hire invoices</p>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-2 text-xs text-white/55">
          <IconShield className="h-3.5 w-3.5" />
          <span>Staff &amp; Operator Access · Role-aware workspace</span>
        </div>
      </div>

      {/* Right sign-in panel */}
      <div className="flex flex-col items-center justify-center px-4 py-10 sm:px-6 lg:col-span-7">
        <div className="w-full max-w-md">
          {/* Mobile brand header */}
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-forest-900 text-amber-100">
              <IconSprout className="h-5 w-5" />
            </div>
            <div>
              <p className="font-display text-base font-bold text-charcoal">
                Dharti Agri Rentals
              </p>
              <p className="text-xs text-charcoal-subtle">Indore Operations Console</p>
            </div>
          </div>

          <div className="rounded-2xl border border-border-subtle bg-surface p-6 shadow-[var(--shadow-card)] sm:p-8">
            <div className="mb-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-xl font-bold text-charcoal">
                  Sign in to operations
                </h2>
                {mockActive && <Badge tone="amber">Demo Mode</Badge>}
              </div>
              <p className="mt-1 text-sm text-charcoal-muted">
                Use your staff phone number and password to continue.
              </p>
            </div>

            {noticeMessage && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2.5 rounded-lg border border-status-danger-border bg-status-danger-bg px-3.5 py-2.5 text-xs text-status-danger"
              >
                <IconAlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{noticeMessage}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <FormField
                label="Phone number"
                htmlFor="login-phone"
                required
                error={fieldErrors.phone}
              >
                <Input
                  id="login-phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="username"
                  placeholder="9826011002"
                  value={phone}
                  error={Boolean(fieldErrors.phone)}
                  onChange={(e) => {
                    setPhone(e.target.value)
                    if (fieldErrors.phone) {
                      setFieldErrors((prev) => ({ ...prev, phone: undefined }))
                    }
                  }}
                  prefix={<IconPhone className="h-3.5 w-3.5" />}
                />
              </FormField>

              <FormField
                label="Password"
                htmlFor="login-password"
                required
                error={fieldErrors.password}
              >
                <div className="relative">
                  <Input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter password"
                    value={password}
                    error={Boolean(fieldErrors.password)}
                    onChange={(e) => {
                      setPassword(e.target.value)
                      if (fieldErrors.password) {
                        setFieldErrors((prev) => ({ ...prev, password: undefined }))
                      }
                    }}
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded-md p-1 text-charcoal-subtle transition-colors hover:bg-surface-subtle hover:text-charcoal"
                  >
                    {showPassword ? (
                      <IconEyeOff className="h-4 w-4" />
                    ) : (
                      <IconEye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </FormField>

              <Button
                type="submit"
                size="lg"
                loading={submitting}
                className="mt-2 w-full"
              >
                {submitting ? 'Signing in…' : 'Sign in'}
              </Button>
            </form>

            {mockActive && (
              <div className="mt-6 rounded-xl border border-amber-100 bg-amber-50/70 p-4">
                <p className="text-[11px] font-semibold tracking-wide text-amber-700 uppercase">
                  Mock API Demo Accounts (password: demo)
                </p>
                <p className="mt-0.5 text-xs text-charcoal-muted">
                  Click a role to prefill credentials. Shown only while{' '}
                  <code className="font-mono text-[11px]">VITE_USE_MOCK_API=true</code>.
                </p>
                <div className="mt-3 space-y-1.5">
                  {DEMO_ACCOUNTS.map((acct) => (
                    <button
                      key={acct.phone}
                      type="button"
                      onClick={() => fillDemo(acct.phone)}
                      className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-amber-100 bg-surface px-3 py-2 text-left transition-colors hover:border-amber-500/50 hover:bg-amber-50"
                    >
                      <div>
                        <p className="text-xs font-semibold text-charcoal">{acct.label}</p>
                        <p className="text-[11px] text-charcoal-subtle">{acct.role}</p>
                      </div>
                      <span className="font-mono text-xs font-medium text-forest-800">
                        {acct.phone}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <p className="mt-4 text-center text-xs text-charcoal-subtle">
            Accounts are provisioned by an administrator. Public self-registration is disabled.
          </p>
        </div>
      </div>
    </div>
  )
}
