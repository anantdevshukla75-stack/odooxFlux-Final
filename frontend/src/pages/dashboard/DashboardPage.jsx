import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { dashboardApi } from '../../services/dashboardApi'
import { bookingApi } from '../../services/bookingApi'
import { jobApi } from '../../services/jobApi'
import { maintenanceApi } from '../../services/maintenanceApi'
import { sparePartsApi } from '../../services/sparePartsApi'
import { useAsync } from '../../hooks/useAsync'
import { PageTransition, AnimatedMount, TiltCard } from '../../animations'
import { PageHeader } from '../../components/common/PageHeader'
import { StatCard } from '../../components/common/StatCard'
import { Card, CardBody, CardHeader } from '../../components/ui/Card'
import { Tabs } from '../../components/ui/Tabs'
import { StatusBadge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { TableContainer, TableHead, Td, Th, Tr } from '../../components/ui/Table'
import {
  EmptyState,
  ErrorState,
  LoadingRows,
  StatCardSkeleton,
} from '../../components/common/StateViews'
import { formatAcres, formatHours, formatINR, formatTimeRange } from '../../utils/format'
import {
  IconAlertTriangle,
  IconArrowRight,
  IconClipboardList,
  IconGauge,
  IconInfo,
  IconMapPin,
  IconPlayCircle,
  IconPlus,
  IconReceipt,
  IconRupee,
  IconTractor,
} from '../../components/ui/Icons'

const PERIOD_OPTIONS = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This Week' },
  { value: 'season', label: 'Season' },
]

export function DashboardPage() {
  const [period, setPeriod] = useState('season')
  const navigate = useNavigate()

  const summary = useAsync(() => dashboardApi.getSummary({ period }), [period])
  const queue = useAsync(() => bookingApi.getQueue(), [])
  const activeJobs = useAsync(() => jobApi.listJobs({ status: 'in_progress' }), [])
  const villageDues = useAsync(() => dashboardApi.getVillageDues(), [])
  const machinePerf = useAsync(() => dashboardApi.getMachinePerformance(), [])
  const openBreakdowns = useAsync(
    () => maintenanceApi.listBreakdowns({ status: 'open', limit: 1 }),
    [],
  )
  const inRepairBreakdowns = useAsync(
    () => maintenanceApi.listBreakdowns({ status: 'in_repair', limit: 1 }),
    [],
  )
  const lowStockParts = useAsync(
    () => sparePartsApi.listSpareParts({ low_stock: true, limit: 1 }),
    [],
  )

  const s = summary.data
  const maxVillageDue = Math.max(
    ...(villageDues.data || []).map((v) => Number(v.outstanding_amount) || 0),
    1,
  )

  return (
    <PageTransition>
      <PageHeader
        title="Operations Dashboard"
        description="Live overview of bookings, active field jobs, fleet availability, billable revenue, and village dues."
        actions={
          <>
            <Tabs items={PERIOD_OPTIONS} active={period} onChange={setPeriod} />
            <Link to="/bookings/new">
              <Button
                size="sm"
                icon={<IconPlus className="h-4 w-4" />}
                iconEffect="plus"
              >
                New Booking
              </Button>
            </Link>
          </>
        }
      />

      {summary.error ? (
        <ErrorState
          title="Could not load dashboard summary"
          error={summary.error}
          onRetry={summary.refetch}
        />
      ) : (
        <>
          {/* KPI strip */}
          <AnimatedMount>
            {summary.loading ? (
              <StatCardSkeleton count={4} />
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard
                  label={`Billed Revenue (${period})`}
                  value={formatINR(s?.revenue)}
                  subtext="Issued invoices · No GST"
                  icon={IconRupee}
                  tone="forest"
                />
                <StatCard
                  label={`Collections (${period})`}
                  value={formatINR(s?.collections)}
                  subtext="Cash & manual UPI entries"
                  icon={IconReceipt}
                  tone="info"
                />
                <StatCard
                  label="Outstanding Dues"
                  value={formatINR(s?.outstanding_dues)}
                  subtext={
                    s?.overdue_invoices_count
                      ? `${s.overdue_invoices_count} overdue invoice(s)`
                      : 'All issued invoices current'
                  }
                  icon={IconAlertTriangle}
                  tone={s?.overdue_invoices_count ? 'danger' : 'amber'}
                />
                <StatCard
                  label="Machine Utilization"
                  value={`${s?.utilization_pct ?? 0}%`}
                  subtext={s?.utilization_basis || 'Active vs total fleet'}
                  icon={IconGauge}
                  tone="neutral"
                />
              </div>
            )}
          </AnimatedMount>

          {/* Compact operational counters */}
          <AnimatedMount delay={1}>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <TiltCard maxTilt={3}>
                <Link
                  to="/bookings"
                  className="interactive-card flex items-center justify-between rounded-xl border border-border-subtle bg-surface px-4 py-3"
                >
                  <div>
                    <p className="text-[11px] font-medium text-charcoal-subtle">Pending Queue</p>
                    <p className="mt-0.5 text-lg font-bold text-charcoal tabular-nums">
                      {s?.pending_queue_count ?? '—'}
                    </p>
                  </div>
                  <IconArrowRight className="h-4 w-4 text-charcoal-subtle" />
                </Link>
              </TiltCard>
              <TiltCard maxTilt={3}>
                <Link
                  to="/jobs"
                  className="interactive-card flex items-center justify-between rounded-xl border border-border-subtle bg-surface px-4 py-3"
                >
                  <div>
                    <p className="text-[11px] font-medium text-charcoal-subtle">Active Jobs</p>
                    <p className="mt-0.5 text-lg font-bold text-charcoal tabular-nums">
                      {s?.active_jobs_count ?? '—'}
                    </p>
                  </div>
                  <IconArrowRight className="h-4 w-4 text-charcoal-subtle" />
                </Link>
              </TiltCard>
              <TiltCard maxTilt={3}>
                <Link
                  to="/machines"
                  className="interactive-card flex items-center justify-between rounded-xl border border-border-subtle bg-surface px-4 py-3"
                >
                  <div>
                    <p className="text-[11px] font-medium text-charcoal-subtle">Fleet Down</p>
                    <p className="mt-0.5 text-lg font-bold text-amber-700 tabular-nums">
                      {s?.breakdown_or_maintenance_count ?? '—'}
                    </p>
                  </div>
                  <IconArrowRight className="h-4 w-4 text-charcoal-subtle" />
                </Link>
              </TiltCard>
              <TiltCard maxTilt={3}>
                <Link
                  to="/farmers"
                  className="interactive-card flex items-center justify-between rounded-xl border border-border-subtle bg-surface px-4 py-3"
                >
                  <div>
                    <p className="text-[11px] font-medium text-charcoal-subtle">Registered Area</p>
                    <p className="mt-0.5 text-lg font-bold text-charcoal tabular-nums">
                      {s ? formatAcres(s.total_acres_registered) : '—'}
                    </p>
                  </div>
                  <IconArrowRight className="h-4 w-4 text-charcoal-subtle" />
                </Link>
              </TiltCard>
            </div>
          </AnimatedMount>

          {/* Maintenance & Inventory Alerts (real API counts) */}
          <AnimatedMount delay={1}>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Link
                to="/breakdowns"
                className="interactive-card flex items-center justify-between rounded-xl border border-status-danger-border bg-status-danger-bg/45 px-4 py-3"
              >
                <div>
                  <p className="text-[11px] font-medium text-status-danger">Open Breakdowns</p>
                  <p className="mt-0.5 text-lg font-bold text-status-danger tabular-nums">
                    {openBreakdowns.loading || openBreakdowns.error
                      ? '—'
                      : openBreakdowns.data?.total ?? 0}
                  </p>
                </div>
                <IconArrowRight className="h-4 w-4 text-status-danger" />
              </Link>
              <Link
                to="/breakdowns"
                className="interactive-card flex items-center justify-between rounded-xl border border-amber-100 bg-amber-50/60 px-4 py-3"
              >
                <div>
                  <p className="text-[11px] font-medium text-amber-700">In-Repair Breakdowns</p>
                  <p className="mt-0.5 text-lg font-bold text-amber-700 tabular-nums">
                    {inRepairBreakdowns.loading || inRepairBreakdowns.error
                      ? '—'
                      : inRepairBreakdowns.data?.total ?? 0}
                  </p>
                </div>
                <IconArrowRight className="h-4 w-4 text-amber-700" />
              </Link>
              <Link
                to="/spare-parts"
                className="interactive-card flex items-center justify-between rounded-xl border border-border-subtle bg-surface px-4 py-3"
              >
                <div>
                  <p className="text-[11px] font-medium text-charcoal-subtle">
                    Low-Stock Spare Parts
                  </p>
                  <p className="mt-0.5 text-lg font-bold text-charcoal tabular-nums">
                    {lowStockParts.loading || lowStockParts.error
                      ? '—'
                      : lowStockParts.data?.total ?? 0}
                  </p>
                </div>
                <IconArrowRight className="h-4 w-4 text-charcoal-subtle" />
              </Link>
            </div>
          </AnimatedMount>

          {/* Main grid: Recent Queue + Outstanding Payments */}
          <AnimatedMount delay={2}>
            <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
              <Card className="lg:col-span-8">
                <CardHeader
                  title="Priority Booking Queue"
                  description="FIFO order by request time. Allocate pending bookings from the schedule."
                  action={
                    <Link to="/bookings">
                      <Button
                        variant="ghost"
                        size="xs"
                        icon={<IconArrowRight className="h-3.5 w-3.5" />}
                        iconPosition="right"
                        iconEffect="arrow"
                      >
                        View full queue
                      </Button>
                    </Link>
                  }
                />
                {queue.loading ? (
                  <LoadingRows rows={3} />
                ) : queue.error ? (
                  <div className="p-5">
                    <ErrorState error={queue.error} onRetry={queue.refetch} />
                  </div>
                ) : !queue.data?.length ? (
                  <EmptyState
                    icon={IconClipboardList}
                    title="Queue is clear"
                    description="All booking requests are allocated or completed."
                  />
                ) : (
                  <TableContainer>
                    <TableHead>
                      <tr>
                        <Th>#</Th>
                        <Th>Booking &amp; Farmer</Th>
                        <Th>Service</Th>
                        <Th>Requested Window</Th>
                        <Th>Status</Th>
                      </tr>
                    </TableHead>
                    <tbody>
                      {queue.data.slice(0, 5).map((b) => (
                        <Tr key={b.id} onClick={() => navigate(`/bookings/${b.id}`)}>
                          <Td>
                            <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-sage-100 text-xs font-bold text-forest-900 tabular-nums">
                              {b.queue_position ?? '—'}
                            </span>
                          </Td>
                          <Td>
                            <p className="font-semibold text-charcoal">{b.farmer_name}</p>
                            <p className="text-xs text-charcoal-subtle">
                              {b.booking_code} · {b.village_name} · {formatAcres(b.area_acres_snapshot)}
                            </p>
                          </Td>
                          <Td>
                            <p className="text-xs font-medium text-charcoal">{b.service_name}</p>
                            <p className="text-[11px] capitalize text-charcoal-subtle">{b.crop}</p>
                          </Td>
                          <Td className="text-xs text-charcoal-muted">
                            {formatTimeRange(b.requested_start_at, b.requested_end_at)}
                          </Td>
                          <Td>
                            <StatusBadge status={b.status} />
                          </Td>
                        </Tr>
                      ))}
                    </tbody>
                  </TableContainer>
                )}
              </Card>

              <Card className="lg:col-span-4">
                <CardHeader
                  title="Outstanding Dues by Village"
                  description="Balances from issued invoices"
                  action={
                    <Link to="/invoices">
                      <Button variant="ghost" size="xs">
                        Invoices
                      </Button>
                    </Link>
                  }
                />
                <CardBody>
                  {villageDues.loading ? (
                    <LoadingRows rows={3} className="p-0" />
                  ) : villageDues.error ? (
                    <ErrorState error={villageDues.error} onRetry={villageDues.refetch} />
                  ) : !villageDues.data?.length ? (
                    <EmptyState
                      icon={IconMapPin}
                      title="No outstanding dues"
                      description="All issued village invoices are settled."
                      className="py-8"
                    />
                  ) : (
                    <div className="space-y-4">
                      {villageDues.data.map((row) => {
                        const pct = Math.max(
                          Math.round((Number(row.outstanding_amount) / maxVillageDue) * 100),
                          6,
                        )
                        return (
                          <div key={row.village_id} className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-charcoal">
                                {row.village_name}
                                <span className="ml-1.5 font-normal text-charcoal-subtle">
                                  ({row.invoice_count} inv.)
                                </span>
                              </span>
                              <span className="font-semibold text-charcoal tabular-nums">
                                {formatINR(row.outstanding_amount)}
                              </span>
                            </div>
                            <div className="h-2 overflow-hidden rounded-full bg-sage-100">
                              <div
                                className="h-full rounded-full bg-amber-500 transition-all duration-300"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </CardBody>
              </Card>
            </div>
          </AnimatedMount>

          {/* Active Jobs + Machine Availability Snapshot */}
          <AnimatedMount delay={3}>
            <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
              <Card className="lg:col-span-5">
                <CardHeader
                  title="Active Field Jobs"
                  description="Currently running jobs in progress"
                  action={
                    <Link to="/jobs">
                      <Button variant="ghost" size="xs">
                        All jobs
                      </Button>
                    </Link>
                  }
                />
                {activeJobs.loading ? (
                  <LoadingRows rows={2} />
                ) : activeJobs.error ? (
                  <div className="p-5">
                    <ErrorState error={activeJobs.error} onRetry={activeJobs.refetch} />
                  </div>
                ) : !activeJobs.data?.length ? (
                  <EmptyState
                    icon={IconPlayCircle}
                    title="No active jobs right now"
                    description="Start an allocated booking to track live execution."
                    className="py-8"
                  />
                ) : (
                  <ul className="divide-y divide-border-subtle/70">
                    {activeJobs.data.map((job) => (
                      <li key={job.id}>
                        <button
                          type="button"
                          onClick={() => navigate(`/jobs/${job.id}`)}
                          className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-forest-50/40"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-charcoal">
                              {job.farmer_name} · {job.service_name}
                            </p>
                            <p className="text-xs text-charcoal-subtle">
                              {job.machine_asset_code} · {job.operator_name} · Start{' '}
                              {formatHours(job.start_meter_hours)}
                            </p>
                          </div>
                          <StatusBadge status={job.status} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              <Card className="lg:col-span-7">
                <CardHeader
                  title="Machine Availability & Billed Income"
                  description="Click a machine to view specs, meter hours, and service threshold."
                  action={
                    <Link to="/machines">
                      <Button variant="outline" size="xs">
                        Manage Fleet
                      </Button>
                    </Link>
                  }
                />
                {machinePerf.loading ? (
                  <LoadingRows rows={4} />
                ) : machinePerf.error ? (
                  <div className="p-5">
                    <ErrorState error={machinePerf.error} onRetry={machinePerf.refetch} />
                  </div>
                ) : !machinePerf.data?.length ? (
                  <EmptyState icon={IconTractor} title="No machines registered" />
                ) : (
                  <>
                    <TableContainer>
                      <TableHead>
                        <tr>
                          <Th>Machine</Th>
                          <Th>Status</Th>
                          <Th align="right">Meter Hours</Th>
                          <Th align="right">Jobs</Th>
                          <Th align="right">Billed Income</Th>
                        </tr>
                      </TableHead>
                      <tbody>
                        {machinePerf.data.map((m) => (
                          <Tr
                            key={m.machine_id}
                            onClick={() => navigate(`/machines/${m.machine_id}`)}
                          >
                            <Td>
                              <p className="font-semibold text-charcoal">{m.name}</p>
                              <p className="font-mono text-[11px] text-charcoal-subtle">
                                {m.asset_code}
                              </p>
                            </Td>
                            <Td>
                              <StatusBadge status={m.status} />
                            </Td>
                            <Td align="right" className="tabular-nums text-charcoal-muted">
                              {Number(m.current_meter_hours).toFixed(1)} hrs
                            </Td>
                            <Td align="right" className="tabular-nums">
                              {m.jobs_completed}
                            </Td>
                            <Td align="right" className="font-semibold tabular-nums">
                              {formatINR(m.income)}
                            </Td>
                          </Tr>
                        ))}
                      </tbody>
                    </TableContainer>
                    <div className="flex items-start gap-2 border-t border-border-subtle/70 bg-canvas/50 px-5 py-2.5 text-[11px] text-charcoal-subtle">
                      <IconInfo className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>
                        Running costs (diesel, maintenance, spare parts) are deferred to P1. Billed
                        income is not net profit.
                      </span>
                    </div>
                  </>
                )}
              </Card>
            </div>
          </AnimatedMount>
        </>
      )}
    </PageTransition>
  )
}
