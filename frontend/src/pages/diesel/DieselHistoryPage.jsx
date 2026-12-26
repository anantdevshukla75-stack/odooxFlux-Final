import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { dieselApi } from '../../services/dieselApi'
import { fleetApi } from '../../services/fleetApi'
import { jobApi } from '../../services/jobApi'
import { useAsync } from '../../hooks/useAsync'
import { useAuth } from '../../context/AuthContext'
import { formatDateTime, formatINR } from '../../utils/format'
import { PageTransition } from '../../animations'
import { PageHeader } from '../../components/common/PageHeader'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Input, Select } from '../../components/ui/Input'
import { Pagination } from '../../components/ui/Pagination'
import { TableContainer, TableHead, Td, Th, Tr } from '../../components/ui/Table'
import { EmptyState, ErrorState, LoadingRows } from '../../components/common/StateViews'
import { IconFuel, IconPlus, IconX } from '../../components/ui/Icons'

const PAGE_LIMIT = 20

function shortId(id) {
  return id ? String(id).slice(0, 8) : '—'
}

export function DieselHistoryPage() {
  const { hasRole } = useAuth()
  const canCreate = hasRole('admin', 'manager')

  const [machineId, setMachineId] = useState('')
  const [jobId, setJobId] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [offset, setOffset] = useState(0)

  const logs = useAsync(
    () =>
      dieselApi.listDieselLogs({
        machine_id: machineId || undefined,
        job_id: jobId || undefined,
        from_date: fromDate || undefined,
        to_date: toDate || undefined,
        limit: PAGE_LIMIT,
        offset,
      }),
    [machineId, jobId, fromDate, toDate, offset],
  )

  const machines = useAsync(() => fleetApi.listMachines({ limit: 100 }), [])
  const jobs = useAsync(() => jobApi.listJobs({ limit: 100 }), [])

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

  const hasFilters = Boolean(machineId || jobId || fromDate || toDate)

  const clearFilters = () => {
    setMachineId('')
    setJobId('')
    setFromDate('')
    setToDate('')
    setOffset(0)
  }

  return (
    <PageTransition>
      <PageHeader
        title="Diesel Logs"
        description="Track fuel fills across machines and jobs (newest first)."
        actions={
          canCreate && (
            <Link to="/diesel/new">
              <Button size="sm" icon={<IconPlus className="h-4 w-4" />} iconEffect="plus">
                Log Diesel
              </Button>
            </Link>
          )
        }
      />

      <Card>
        {/* Filters */}
        <div className="grid grid-cols-1 gap-3 border-b border-border-subtle p-4 sm:grid-cols-2 lg:grid-cols-5">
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
            aria-label="Filter by job"
            value={jobId}
            onChange={(e) => {
              setJobId(e.target.value)
              setOffset(0)
            }}
          >
            <option value="">All jobs</option>
            {(jobs.data || []).map((j) => (
              <option key={j.id} value={j.id}>
                {j.booking_code || shortId(j.id)} — {j.farmer_name || 'Job'}
              </option>
            ))}
          </Select>

          <Input
            type="date"
            aria-label="From date"
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value)
              setOffset(0)
            }}
          />

          <Input
            type="date"
            aria-label="To date"
            value={toDate}
            onChange={(e) => {
              setToDate(e.target.value)
              setOffset(0)
            }}
          />

          <div className="flex items-center">
            {hasFilters ? (
              <Button variant="outline" size="sm" fullWidth onClick={clearFilters}>
                <IconX className="h-3.5 w-3.5" />
                Clear Filters
              </Button>
            ) : (
              <p className="text-xs text-charcoal-subtle">
                {logs.data?.total != null ? `${logs.data.total} total record(s)` : ''}
              </p>
            )}
          </div>
        </div>

        {logs.loading ? (
          <LoadingRows rows={6} />
        ) : logs.error ? (
          <div className="p-5">
            <ErrorState
              title={
                logs.error.status === 403
                  ? 'Access denied'
                  : 'Could not load diesel logs'
              }
              error={logs.error}
              onRetry={logs.refetch}
            />
          </div>
        ) : !logs.data?.length ? (
          <EmptyState
            icon={IconFuel}
            title="No diesel logs found"
            description={
              hasFilters
                ? 'Try adjusting or clearing your machine, job, or date filters.'
                : 'Diesel entries recorded by operators or managers will appear here.'
            }
            action={
              canCreate && !hasFilters ? (
                <Link to="/diesel/new">
                  <Button size="sm">
                    <IconPlus className="h-4 w-4" />
                    Log Diesel
                  </Button>
                </Link>
              ) : null
            }
          />
        ) : (
          <>
            <TableContainer>
              <TableHead>
                <tr>
                  <Th>Filled At (IST)</Th>
                  <Th>Machine</Th>
                  <Th>Job</Th>
                  <Th align="right">Litres</Th>
                  <Th align="right">Cost</Th>
                  <Th align="right">Meter Reading</Th>
                  <Th>Notes</Th>
                </tr>
              </TableHead>
              <tbody>
                {logs.data.map((log) => {
                  const mac = machineMap[log.machine_id]
                  const job = log.job_id ? jobMap[log.job_id] : null
                  return (
                    <Tr key={log.id}>
                      <Td className="text-xs whitespace-nowrap text-charcoal-muted">
                        {formatDateTime(log.filled_at)}
                      </Td>
                      <Td>
                        <Link
                          to={`/machines/${log.machine_id}`}
                          className="hover:underline"
                        >
                          <p className="font-semibold text-charcoal">
                            {mac?.name || `Machine ${shortId(log.machine_id)}`}
                          </p>
                          <p className="font-mono text-[11px] text-charcoal-subtle">
                            {mac?.asset_code || shortId(log.machine_id)}
                          </p>
                        </Link>
                      </Td>
                      <Td className="text-xs">
                        {log.job_id ? (
                          <Link
                            to={`/jobs/${log.job_id}`}
                            className="font-mono font-medium text-forest-800 hover:underline"
                          >
                            {job?.booking_code || shortId(log.job_id)}
                          </Link>
                        ) : (
                          <span className="text-charcoal-subtle">Depot / General</span>
                        )}
                      </Td>
                      <Td align="right" className="font-medium tabular-nums">
                        {Number(log.quantity_litres).toFixed(1)} L
                      </Td>
                      <Td align="right" className="font-semibold tabular-nums">
                        {formatINR(log.cost_amount, { exact: true })}
                      </Td>
                      <Td align="right" className="text-xs text-charcoal-muted tabular-nums">
                        {log.odometer_or_meter_hours != null
                          ? `${Number(log.odometer_or_meter_hours).toFixed(1)} hrs`
                          : '—'}
                      </Td>
                      <Td className="max-w-[220px] truncate text-xs text-charcoal-muted">
                        {log.notes || '—'}
                      </Td>
                    </Tr>
                  )
                })}
              </tbody>
            </TableContainer>

            <Pagination
              offset={offset}
              limit={PAGE_LIMIT}
              count={logs.data?.length || 0}
              total={logs.data?.total ?? null}
              onChange={setOffset}
            />
          </>
        )}
      </Card>
    </PageTransition>
  )
}
