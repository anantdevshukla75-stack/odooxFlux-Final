import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { jobApi } from '../../services/jobApi'
import { fleetApi } from '../../services/fleetApi'
import { useAsync } from '../../hooks/useAsync'
import { useAuth } from '../../context/AuthContext'
import { useTheme } from '../../context/ThemeContext'
import { JOB_STATUS_OPTIONS } from '../../constants/domain'
import {
  formatAcres,
  formatHours,
  formatTimeRange,
} from '../../utils/format'
import { PageTransition, TiltCard, GlareHover } from '../../animations'
import { PageHeader } from '../../components/common/PageHeader'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Badge, StatusBadge } from '../../components/ui/Badge'
import { Select } from '../../components/ui/Input'
import { Tabs } from '../../components/ui/Tabs'
import { EmptyState, ErrorState, LoadingRows } from '../../components/common/StateViews'
import { ReportBreakdownModal } from '../maintenance/ReportBreakdownModal'
import {
  IconAlertTriangle,
  IconCheckCircle,
  IconChevronRight,
  IconClock,
  IconPlayCircle,
} from '../../components/ui/Icons'

function isTodayIST(isoString) {
  if (!isoString) return false
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  return fmt.format(new Date(isoString)) === fmt.format(new Date())
}

export function JobsPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { isDark } = useTheme()
  const isOperator = user?.role === 'operator'
  const [bucket, setBucket] = useState('active') // 'active' | 'today' | 'upcoming' | 'all'
  const [statusFilter, setStatusFilter] = useState('')
  const [showReportBreakdown, setShowReportBreakdown] = useState(false)

  const jobs = useAsync(
    () => jobApi.listJobs({ status: statusFilter || undefined }),
    [statusFilter],
  )
  const machines = useAsync(() => fleetApi.listMachines({ limit: 100 }), [])

  const counts = useMemo(() => {
    const list = jobs.data || []
    return {
      active: list.filter((j) =>
        ['not_started', 'in_progress', 'awaiting_confirmation'].includes(j.status),
      ).length,
      today: list.filter((j) =>
        isTodayIST(j.scheduled_start_at || j.started_at || j.created_at),
      ).length,
      upcoming: list.filter((j) => j.status === 'not_started').length,
      all: list.length,
    }
  }, [jobs.data])

  const visibleJobs = useMemo(() => {
    const list = jobs.data || []
    if (statusFilter) return list
    if (bucket === 'active') {
      return list.filter((j) =>
        ['not_started', 'in_progress', 'awaiting_confirmation'].includes(j.status),
      )
    }
    if (bucket === 'today') {
      return list.filter((j) =>
        isTodayIST(j.scheduled_start_at || j.started_at || j.created_at),
      )
    }
    if (bucket === 'upcoming') {
      return list.filter((j) => j.status === 'not_started')
    }
    return list
  }, [jobs.data, bucket, statusFilter])

  return (
    <PageTransition>
      <PageHeader
        title={isOperator ? 'My Assigned Jobs' : 'Job Execution'}
        description={
          isOperator
            ? 'Start assigned work, record meter readings and area in acres, upload a photo, and collect farmer confirmation.'
            : 'Track assigned, active, awaiting-confirmation, and completed field jobs.'
        }
        actions={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            <Button
              size="sm"
              variant="dangerOutline"
              onClick={() => setShowReportBreakdown(true)}
            >
              <IconAlertTriangle className="h-4 w-4" />
              Report Breakdown
            </Button>
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-10 w-full sm:w-52"
              aria-label="Filter jobs by status"
            >
              <option value="">Filter by status…</option>
              {JOB_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </div>
        }
      />

      {/* Quick Action Bucket Tabs */}
      {!statusFilter && (
        <div className="mb-5 overflow-x-auto pb-1">
          <Tabs
            variant="underline"
            active={bucket}
            onChange={setBucket}
            items={[
              { value: 'active', label: 'Active & Assigned', count: counts.active },
              { value: 'today', label: 'Today', count: counts.today },
              { value: 'upcoming', label: 'Not Started', count: counts.upcoming },
              { value: 'all', label: 'All Jobs', count: counts.all },
            ]}
          />
        </div>
      )}

      {jobs.loading ? (
        <Card>
          <LoadingRows rows={4} />
        </Card>
      ) : jobs.error ? (
        <ErrorState error={jobs.error} onRetry={jobs.refetch} />
      ) : !visibleJobs.length ? (
        <Card>
          <EmptyState
            icon={IconPlayCircle}
            title="No jobs in this view"
            description={
              bucket === 'upcoming'
                ? 'No unstarted assignments are waiting right now.'
                : 'Jobs appear here once a manager allocates a booking.'
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {visibleJobs.map((job) => (
            <TiltCard key={job.id} maxTilt={3.5} className="h-full">
              <GlareHover
                mode="follow"
                variant="sheen"
                glareColor={isDark ? '#4ADE80' : '#296b4f'}
                glareOpacity={isDark ? 0.22 : 0.22}
                glareSize={52}
                softness={0.72}
                blendMode={isDark ? 'screen' : 'normal'}
                borderRadius="0.75rem"
                borderColor="var(--color-border-subtle)"
                background="var(--color-surface)"
                rimGlint={true}
                className="h-full rounded-xl shadow-[var(--shadow-card)] transition-colors hover:border-forest-600/45"
              >
                <button
                  type="button"
                  onClick={() => navigate(`/jobs/${job.id}`)}
                  className="group flex h-full w-full cursor-pointer flex-col p-5 text-left transition-colors hover:bg-forest-50/20"
                >
              <div className="flex w-full items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono text-xs font-semibold text-forest-800">
                    {job.booking_code}
                  </p>
                  <h2 className="mt-0.5 truncate font-display text-lg font-bold text-charcoal">
                    {job.farmer_name}
                  </h2>
                  <p className="text-sm text-charcoal-muted">
                    {job.service_name}
                  </p>
                  <p className="mt-0.5 text-xs text-charcoal-subtle">
                    {job.field_name} · {job.village_name}
                  </p>
                </div>
                <StatusBadge status={job.status} />
              </div>

              {(job.scheduled_start_at || job.scheduled_end_at) && (
                <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-charcoal-muted">
                  <IconClock className="h-3.5 w-3.5 shrink-0 text-forest-700" />
                  {formatTimeRange(job.scheduled_start_at, job.scheduled_end_at)}
                </p>
              )}

              <div className="mt-3.5 grid w-full grid-cols-3 gap-2 rounded-lg border border-border-subtle/80 bg-canvas/70 p-3 text-xs">
                <div>
                  <p className="text-[10px] text-charcoal-subtle uppercase">Machine</p>
                  <p className="mt-0.5 truncate font-semibold text-charcoal">
                    {job.machine_asset_code}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-charcoal-subtle uppercase">Meter</p>
                  <p className="mt-0.5 font-semibold text-charcoal tabular-nums">
                    {job.end_meter_hours != null
                      ? formatHours(job.end_meter_hours)
                      : job.start_meter_hours != null
                        ? `${formatHours(job.start_meter_hours)}`
                        : '—'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-charcoal-subtle uppercase">Area</p>
                  <p className="mt-0.5 font-semibold text-charcoal tabular-nums">
                    {job.actual_area_acres != null
                      ? formatAcres(job.actual_area_acres)
                      : job.field_area_acres != null
                        ? `${formatAcres(job.field_area_acres)} est.`
                        : '—'}
                  </p>
                </div>
              </div>

              <div className="mt-4 flex w-full items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  {job.status === 'not_started' ? (
                    <Badge tone="info" dot>
                      Tap to start job
                    </Badge>
                  ) : job.farmer_confirmed ? (
                    <Badge tone="forest">
                      <IconCheckCircle className="h-3 w-3" />
                      Farmer confirmed
                    </Badge>
                  ) : (
                    <Badge tone="amber">Confirmation pending</Badge>
                  )}
                </div>
                <span className="flex items-center gap-1 font-semibold text-forest-800">
                  {job.status === 'not_started' ? 'Start' : 'Open'}
                  <IconChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </span>
              </div>
                </button>
              </GlareHover>
            </TiltCard>
          ))}
        </div>
      )}

      <ReportBreakdownModal
        open={showReportBreakdown}
        onClose={() => setShowReportBreakdown(false)}
        machines={machines.data || []}
        jobs={jobs.data || []}
        onReported={() => {
          jobs.refetch()
          machines.refetch()
        }}
      />
    </PageTransition>
  )
}
