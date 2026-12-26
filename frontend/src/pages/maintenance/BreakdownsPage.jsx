import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { maintenanceApi } from '../../services/maintenanceApi'
import { fleetApi } from '../../services/fleetApi'
import { jobApi } from '../../services/jobApi'
import { useAsync } from '../../hooks/useAsync'
import {
  BREAKDOWN_SEVERITY_OPTIONS,
  BREAKDOWN_STATUS_OPTIONS,
} from '../../constants/domain'
import { formatDateTime } from '../../utils/format'
import { PageTransition } from '../../animations'
import { PageHeader } from '../../components/common/PageHeader'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { StatusBadge } from '../../components/ui/Badge'
import { Select } from '../../components/ui/Input'
import { Pagination } from '../../components/ui/Pagination'
import { TableContainer, TableHead, Td, Th, Tr } from '../../components/ui/Table'
import { EmptyState, ErrorState, LoadingRows } from '../../components/common/StateViews'
import { ReportBreakdownModal } from './ReportBreakdownModal'
import { BreakdownDetailDrawer } from './BreakdownDetailDrawer'
import { IconAlertTriangle, IconPlus, IconX } from '../../components/ui/Icons'

const PAGE_LIMIT = 20

function shortId(id) {
  return id ? String(id).slice(0, 8) : '—'
}

export function BreakdownsPage() {
  const [machineId, setMachineId] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [severityFilter, setSeverityFilter] = useState('')
  const [offset, setOffset] = useState(0)

  const [showReport, setShowReport] = useState(false)
  const [activeBreakdownId, setActiveBreakdownId] = useState(null)

  const breakdowns = useAsync(
    () =>
      maintenanceApi.listBreakdowns({
        machine_id: machineId || undefined,
        status: statusFilter || undefined,
        severity: severityFilter || undefined,
        limit: PAGE_LIMIT,
        offset,
      }),
    [machineId, statusFilter, severityFilter, offset],
  )

  const machines = useAsync(() => fleetApi.listMachines({ limit: 100 }), [])
  const jobs = useAsync(() => jobApi.listJobs({ limit: 100 }), [])

  const openSummary = useAsync(() => maintenanceApi.listBreakdowns({ status: 'open', limit: 1 }), [])
  const repairSummary = useAsync(
    () => maintenanceApi.listBreakdowns({ status: 'in_repair', limit: 1 }),
    [],
  )
  const criticalSummary = useAsync(
    () => maintenanceApi.listBreakdowns({ severity: 'critical', limit: 1 }),
    [],
  )

  const machineMap = useMemo(() => {
    const map = {}
    for (const m of machines.data || []) map[m.id] = m
    return map
  }, [machines.data])

  const jobMap = useMemo(() => {
    const map = {}
    for (const j of jobs.data || []) map[j.id] = j
    return map
  }, [jobs.data])

  const activeBreakdown = (breakdowns.data || []).find((b) => b.id === activeBreakdownId) || null
  const hasFilters = Boolean(machineId || statusFilter || severityFilter)

  const refreshAll = () => {
    breakdowns.refetch()
    machines.refetch()
    openSummary.refetch()
    repairSummary.refetch()
    criticalSummary.refetch()
  }

  return (
    <PageTransition>
      <PageHeader
        title="Breakdowns & Repairs"
        description="Track equipment failures, assign mechanics, deduct spare parts, and return resolved machines to service."
        actions={
          <Button
            size="sm"
            variant="danger"
            icon={<IconPlus className="h-4 w-4" />}
            iconEffect="plus"
            onClick={() => setShowReport(true)}
          >
            Report Breakdown
          </Button>
        }
      />

      {/* Live backend KPI strip */}
      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-status-danger-border bg-status-danger-bg/50 px-4 py-3">
          <p className="text-[11px] font-medium text-status-danger">Open Breakdowns</p>
          <p className="mt-0.5 font-display text-2xl font-bold text-status-danger tabular-nums">
            {openSummary.loading ? '—' : openSummary.data?.total ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-amber-100 bg-amber-50/70 px-4 py-3">
          <p className="text-[11px] font-medium text-amber-700">In Repair</p>
          <p className="mt-0.5 font-display text-2xl font-bold text-amber-700 tabular-nums">
            {repairSummary.loading ? '—' : repairSummary.data?.total ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-border-subtle bg-surface px-4 py-3 shadow-[var(--shadow-card)]">
          <p className="text-[11px] font-medium text-charcoal-subtle">Critical Severity (All)</p>
          <p className="mt-0.5 font-display text-2xl font-bold text-charcoal tabular-nums">
            {criticalSummary.loading ? '—' : criticalSummary.data?.total ?? 0}
          </p>
        </div>
      </div>

      <Card>
        <div className="grid grid-cols-1 gap-3 border-b border-border-subtle p-4 sm:grid-cols-2 lg:grid-cols-4">
          <Select
            aria-label="Filter by machine"
            value={machineId}
            onChange={(e) => {
              setMachineId(e.target.value)
              setOffset(0)
            }}
          >
            <option value="">All machines</option>
            {(machines.data || []).map((m) => (
              <option key={m.id} value={m.id}>
                {m.asset_code} — {m.name}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value)
              setOffset(0)
            }}
          >
            <option value="">All statuses</option>
            {BREAKDOWN_STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter by severity"
            value={severityFilter}
            onChange={(e) => {
              setSeverityFilter(e.target.value)
              setOffset(0)
            }}
          >
            <option value="">All severities</option>
            {BREAKDOWN_SEVERITY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>

          <div className="flex items-center">
            {hasFilters ? (
              <Button
                variant="outline"
                size="sm"
                fullWidth
                onClick={() => {
                  setMachineId('')
                  setStatusFilter('')
                  setSeverityFilter('')
                  setOffset(0)
                }}
              >
                <IconX className="h-3.5 w-3.5" />
                Clear Filters
              </Button>
            ) : (
              <p className="text-xs text-charcoal-subtle">
                {breakdowns.data?.total != null
                  ? `${breakdowns.data.total} total record(s)`
                  : ''}
              </p>
            )}
          </div>
        </div>

        {breakdowns.loading ? (
          <LoadingRows rows={6} />
        ) : breakdowns.error ? (
          <div className="p-5">
            <ErrorState
              title={
                breakdowns.error.status === 403
                  ? 'Access denied'
                  : 'Could not load breakdowns'
              }
              error={breakdowns.error}
              onRetry={breakdowns.refetch}
            />
          </div>
        ) : !breakdowns.data?.length ? (
          <EmptyState
            icon={IconAlertTriangle}
            title="No breakdowns reported"
            description={
              hasFilters
                ? 'Try clearing your machine, status, or severity filters.'
                : 'Reported equipment failures will appear here with severity and repair tracking.'
            }
          />
        ) : (
          <>
            <TableContainer>
              <TableHead>
                <tr>
                  <Th>Reported (IST)</Th>
                  <Th>Machine</Th>
                  <Th>Description</Th>
                  <Th>Severity</Th>
                  <Th>Status</Th>
                  <Th>Assigned Mechanic</Th>
                  <Th align="right">Action</Th>
                </tr>
              </TableHead>
              <tbody>
                {breakdowns.data.map((b) => {
                  const mac = machineMap[b.machine_id]
                  const job = b.job_id ? jobMap[b.job_id] : null
                  const isUrgent = b.status === 'open' || b.status === 'in_repair'
                  return (
                    <Tr
                      key={b.id}
                      onClick={() => setActiveBreakdownId(b.id)}
                      className={
                        b.status === 'open'
                          ? 'bg-status-danger-bg/25'
                          : b.status === 'in_repair'
                            ? 'bg-amber-50/25'
                            : undefined
                      }
                    >
                      <Td className="text-xs whitespace-nowrap text-charcoal-muted">
                        {formatDateTime(b.reported_at)}
                      </Td>
                      <Td>
                        <Link
                          to={`/machines/${b.machine_id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="hover:underline"
                        >
                          <p className="font-semibold text-charcoal">
                            {mac?.name || `Machine ${shortId(b.machine_id)}`}
                          </p>
                          <p className="font-mono text-[11px] text-charcoal-subtle">
                            {mac?.asset_code || shortId(b.machine_id)}
                            {job?.booking_code ? ` · ${job.booking_code}` : ''}
                          </p>
                        </Link>
                      </Td>
                      <Td className="max-w-[280px]">
                        <p className="line-clamp-2 text-xs text-charcoal">{b.description}</p>
                        {b.resolution_notes && (
                          <p className="mt-0.5 line-clamp-1 text-[11px] text-charcoal-subtle">
                            Note: {b.resolution_notes}
                          </p>
                        )}
                      </Td>
                      <Td>
                        <StatusBadge status={b.severity} dot={false} />
                      </Td>
                      <Td>
                        <StatusBadge status={b.status} />
                      </Td>
                      <Td className="font-mono text-[11px] text-charcoal-subtle">
                        {b.assigned_mechanic_user_id
                          ? shortId(b.assigned_mechanic_user_id)
                          : 'Unassigned'}
                      </Td>
                      <Td align="right">
                        <Button
                          size="xs"
                          variant={isUrgent ? 'primary' : 'outline'}
                          onClick={(e) => {
                            e.stopPropagation()
                            setActiveBreakdownId(b.id)
                          }}
                        >
                          {isUrgent ? 'Manage' : 'View'}
                        </Button>
                      </Td>
                    </Tr>
                  )
                })}
              </tbody>
            </TableContainer>

            <Pagination
              offset={offset}
              limit={PAGE_LIMIT}
              count={breakdowns.data?.length || 0}
              total={breakdowns.data?.total ?? null}
              onChange={setOffset}
            />
          </>
        )}
      </Card>

      <ReportBreakdownModal
        open={showReport}
        onClose={() => setShowReport(false)}
        machines={machines.data || []}
        jobs={jobs.data || []}
        onReported={() => refreshAll()}
      />

      <BreakdownDetailDrawer
        open={Boolean(activeBreakdown)}
        onClose={() => setActiveBreakdownId(null)}
        breakdown={activeBreakdown}
        machine={activeBreakdown ? machineMap[activeBreakdown.machine_id] : null}
        onUpdated={() => refreshAll()}
      />
    </PageTransition>
  )
}
