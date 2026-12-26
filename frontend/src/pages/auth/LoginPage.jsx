import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useAuth } from '../../context/AuthContext'
import { useTheme } from '../../context/ThemeContext'
import { useToast } from '../../context/ToastContext'
import { canAccessPath, getDefaultRouteForRole } from '../../utils/roleRoutes'
import { loginSchema } from '../../utils/schemas'
import { Button } from '../../components/ui/Button'
import { FormField, Input } from '../../components/ui/Input'
import { PageLoader } from '../../components/common/StateViews'
import { ThemeToggle } from '../../components/common/ThemeToggle'
import {
  IconAlertCircle,
  IconEye,
  IconEyeOff,
  IconPhone,
  IconShield,
} from '../../components/ui/Icons'
import brandLogo from '../../assets/logo.png'
import { LiquidChrome, ShapeGrid } from '../../animations'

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
  const { isDark } = useTheme()
  const toast = useToast()
  const navigate = useNavigate()
  const location = useLocation()

  const [showPassword, setShowPassword] = useState(false)
  const [serverError, setServerError] = useState('')

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { phone: '', password: '' },
  })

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

  const onSubmit = async (values) => {
    setServerError('')
    clearSessionNotice()
    try {
      const res = await login(values)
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
        Object.entries(err.fieldErrors).forEach(([field, msg]) => {
          setError(field, { type: 'server', message: msg })
        })
      }
      setServerError(
        err?.status === 401 || err?.code === 'INVALID_CREDENTIALS'
          ? 'Invalid phone number or password. Please try again.'
          : err?.message || 'Unable to sign in. Please check server connectivity.',
      )
    }
  }

  const noticeMessage =
    serverError ||
    (sessionExpired ? 'Your session expired. Please sign in again to continue.' : '') ||
    authError ||
    ''

  return (
    <div className="grid min-h-screen bg-canvas lg:grid-cols-12">
      {/* Left operational identity panel */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-forest-950 p-10 text-white lg:col-span-5 lg:flex xl:p-14">
        {/* Interactive WebGL liquid background reacting to cursor movement & clicks */}
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <LiquidChrome
            color={isDark ? '#1e6e46' : '#358f64'}
            speed={0.18}
            amplitude={0.28}
            frequencyX={2.8}
            frequencyY={2.8}
            detail={3}
            roughness={0.32}
            exposure={isDark ? 0.65 : 0.78}
            interactive={true}
            rippleStrength={1.15}
            rippleSize={1}
            tilt={1}
            maxDevicePixelRatio={1}
            className="h-full w-full"
          />
          {/* Subtle forest scrim so white foreground typography stays high-contrast */}
          <div className="absolute inset-0 bg-gradient-to-b from-forest-950/60 via-forest-950/45 to-forest-950/75" />
        </div>

        <div className="relative z-10 w-fit rounded-2xl bg-white px-5 py-3 shadow-md">
          <img
            src={brandLogo}
            alt="Dharti Agri Rentals — Indore Operations Console"
            className="h-20 w-auto object-contain"
          />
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
      <div className="relative flex flex-col items-center justify-center overflow-hidden bg-canvas px-4 py-10 sm:px-6 lg:col-span-7">
        {/* Compact theme toggle */}
        <div className="absolute top-4 right-4 z-20 sm:top-6 sm:right-6">
          <ThemeToggle />
        </div>

        {/* Interactive Canvas grid background reacting to cursor movement & clicks */}
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <ShapeGrid
            shape="square"
            cellSize={44}
            lineWidth={1}
            direction="diagonal"
            speed={0.35}
            lineColor={isDark ? '#29372F' : '#dcd8cc'}
            hoverColor={isDark ? '#4ADE80' : '#1f543e'}
            hoverFillColor={isDark ? '#183D2A' : '#296b4f'}
            fillOpacity={isDark ? 0.35 : 0.12}
            radius={1.6}
            trail={0.65}
            glow={isDark ? 0.25 : 0.15}
            fade={0.75}
            clickCascade={true}
            intro={true}
            backgroundColor="transparent"
          />
        </div>

        <div className="relative z-10 w-full max-w-md">
          {/* Mobile brand header */}
          <div className="mb-6 flex justify-center lg:hidden">
            <div className="dark:rounded-2xl dark:bg-white dark:px-4 dark:py-2 dark:shadow-md">
              <img
                src={brandLogo}
                alt="Dharti Agri Rentals — Indore Operations Console"
                className="h-20 w-auto object-contain mix-blend-multiply dark:mix-blend-normal"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-border-subtle bg-surface p-6 shadow-[var(--shadow-card)] sm:p-8">
            <div className="mb-6">
              <h2 className="font-display text-xl font-bold text-charcoal">
                Sign in to operations
              </h2>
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

            <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
              <FormField
                label="Phone number"
                htmlFor="login-phone"
                required
                error={errors.phone?.message}
              >
                <Input
                  id="login-phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="username"
                  placeholder="9826011002"
                  error={Boolean(errors.phone)}
                  prefix={<IconPhone className="h-3.5 w-3.5" />}
                  {...register('phone')}
                />
              </FormField>

              <FormField
                label="Password"
                htmlFor="login-password"
                required
                error={errors.password?.message}
              >
                <div className="relative">
                  <Input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter password"
                    error={Boolean(errors.password)}
                    className="pr-10"
                    {...register('password')}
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
                loading={isSubmitting}
                className="mt-2 w-full"
              >
                {isSubmitting ? 'Signing in…' : 'Sign in'}
              </Button>
            </form>
          </div>

          <p className="mt-4 text-center text-xs text-charcoal-subtle">
            Accounts are provisioned by an administrator. Public self-registration is disabled.
          </p>
        </div>
      </div>
    </div>
  )
}
