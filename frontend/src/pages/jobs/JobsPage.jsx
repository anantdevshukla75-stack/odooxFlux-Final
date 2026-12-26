import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { jobApi } from '../../services/jobApi'
import { useAsync } from '../../hooks/useAsync'
import { useAuth } from '../../context/AuthContext'
import { JOB_STATUS_OPTIONS } from '../../constants/domain'
import { formatAcres, formatDateTime, formatHours } from '../../utils/format'
import { PageTransition } from '../../animations'
import { PageHeader } from '../../components/common/PageHeader'
import { Card } from '../../components/ui/Card'
import { Badge, StatusBadge } from '../../components/ui/Badge'
import { Select } from '../../components/ui/Input'
import { EmptyState, ErrorState, LoadingRows } from '../../components/common/StateViews'
import { IconCheckCircle, IconChevronRight, IconPlayCircle } from '../../components/ui/Icons'

export function JobsPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const isOperator = user?.role === 'operator'
  const [statusFilter, setStatusFilter] = useState('')

  const jobs = useAsync(
    () => jobApi.listJobs({ status: statusFilter || undefined }),
    [statusFilter],
  )

  return (
    <PageTransition>
      <PageHeader
        title={isOperator ? 'My Assigned Jobs' : 'Job Execution'}
        description={
          isOperator
            ? 'Record start/end meter readings, area covered in acres, completion photos, and farmer confirmation.'
            : 'Track active field work, meter readings, non-billable waiting time, and farmer confirmation before billing.'
        }
        actions={
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-48"
            aria-label="Filter jobs by status"
          >
            <option value="">All statuses</option>
            {JOB_STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        }
      />

      {jobs.loading ? (
        <Card>
          <LoadingRows rows={4} />
        </Card>
      ) : jobs.error ? (
        <ErrorState error={jobs.error} onRetry={jobs.refetch} />
      ) : !jobs.data?.length ? (
        <Card>
          <EmptyState
            icon={IconPlayCircle}
            title="No jobs found"
            description="Jobs appear here once an allocated booking is started from its detail page."
          />
        </Card>
      ) : (
        /* Mobile-first card list that scales cleanly to desktop grid */
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {jobs.data.map((job) => (
            <button
              key={job.id}
              type="button"
              onClick={() => navigate(`/jobs/${job.id}`)}
              className="group flex cursor-pointer flex-col rounded-xl border border-border-subtle bg-surface p-5 text-left shadow-[var(--shadow-card)] transition-all hover:border-forest-600/45 hover:bg-forest-50/20"
            >
              <div className="flex w-full items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono text-xs font-semibold text-forest-800">
                    {job.booking_code}
                  </p>
                  <h2 className="mt-0.5 truncate font-display text-base font-bold text-charcoal">
                    {job.farmer_name}
                  </h2>
                  <p className="text-xs text-charcoal-muted">
                    {job.service_name} · {job.field_name} ({job.village_name})
                  </p>
                </div>
                <StatusBadge status={job.status} />
              </div>

              <div className="mt-4 grid w-full grid-cols-3 gap-2 rounded-lg border border-border-subtle/80 bg-canvas/70 p-3 text-xs">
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
                        ? `${formatHours(job.start_meter_hours)} → …`
                        : '—'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-charcoal-subtle uppercase">Area</p>
                  <p className="mt-0.5 font-semibold text-charcoal tabular-nums">
                    {job.actual_area_acres != null
                      ? formatAcres(job.actual_area_acres)
                      : '—'}
                  </p>
                </div>
              </div>

              <div className="mt-3.5 flex w-full items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  {job.farmer_confirmed ? (
                    <Badge tone="forest">
                      <IconCheckCircle className="h-3 w-3" />
                      Farmer confirmed
                    </Badge>
                  ) : (
                    <Badge tone="amber">Confirmation pending</Badge>
                  )}
                  <span className="text-[11px] text-charcoal-subtle">
                    Started {formatDateTime(job.started_at)}
                  </span>
                </div>
                <IconChevronRight className="h-4 w-4 shrink-0 text-charcoal-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-forest-800" />
              </div>
            </button>
          ))}
        </div>
      )}
    </PageTransition>
  )
}
