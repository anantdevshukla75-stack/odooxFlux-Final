import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { maintenanceApi } from '../../services/maintenanceApi'
import { fleetApi } from '../../services/fleetApi'
import { useAsync } from '../../hooks/useAsync'
import { useAuth } from '../../context/AuthContext'
import { MAINTENANCE_SERVICE_TYPE_OPTIONS } from '../../constants/domain'
import { formatDateTime, formatHours, formatINR } from '../../utils/format'
import { PageTransition } from '../../animations'
import { PageHeader } from '../../components/common/PageHeader'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { StatusBadge } from '../../components/ui/Badge'
import { Select } from '../../components/ui/Input'
import { Pagination } from '../../components/ui/Pagination'
import { TableContainer, TableHead, Td, Th, Tr } from '../../components/ui/Table'
import { EmptyState, ErrorState, LoadingRows } from '../../components/common/StateViews'
import { RecordMaintenanceModal } from './RecordMaintenanceModal'
import { IconPlus, IconWrench, IconX } from '../../components/ui/Icons'

const PAGE_LIMIT = 20

function shortId(id) {
  return id ? String(id).slice(0, 8) : '—'
}

export function MaintenancePage() {
  const { hasRole } = useAuth()
  const canRecord = hasRole('admin', 'manager', 'mechanic')

  const [machineId, setMachineId] = useState('')
  const [serviceType, setServiceType] = useState('')
  const [offset, setOffset] = useState(0)
  const [showRecord, setShowRecord] = useState(false)

  const records = useAsync(
    () =>
      maintenanceApi.listMaintenance({
        machine_id: machineId || undefined,
        service_type: serviceType || undefined,
        limit: PAGE_LIMIT,
        offset,
      }),
    [machineId, serviceType, offset],
  )

  const machines = useAsync(() => fleetApi.listMachines({ limit: 100 }), [])

  const machineMap = useMemo(() => {
    const map = {}
    for (const m of machines.data || []) map[m.id] = m
    return map
  }, [machines.data])

  const hasFilters = Boolean(machineId || serviceType)

  return (
    <PageTransition>
      <PageHeader
        title="Maintenance History"
        description="Track preventive servicing and repairs across the fleet. Setting next service due hours syncs automatically with each machine."
        actions={
          canRecord && (
            <Button
              size="sm"
              icon={<IconPlus className="h-4 w-4" />}
              iconEffect="plus"
              onClick={() => setShowRecord(true)}
            >
              Record Maintenance
            </Button>
          )
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-border-subtle p-4 sm:flex-row sm:items-center">
          <Select
            aria-label="Filter by machine"
            value={machineId}
            onChange={(e) => {
              setMachineId(e.target.value)
              setOffset(0)
            }}
            className="w-full sm:w-64"
          >
            <option value="">All machines</option>
            {(machines.data || []).map((m) => (
              <option key={m.id} value={m.id}>
                {m.asset_code} — {m.name}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter by service type"
            value={serviceType}
            onChange={(e) => {
              setServiceType(e.target.value)
              setOffset(0)
            }}
            className="w-full sm:w-48"
          >
            <option value="">All service types</option>
            {MAINTENANCE_SERVICE_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>

          {hasFilters && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setMachineId('')
                setServiceType('')
                setOffset(0)
              }}
            >
              <IconX className="h-3.5 w-3.5" />
              Clear
            </Button>
          )}
        </div>

        {records.loading ? (
          <LoadingRows rows={6} />
        ) : records.error ? (
          <div className="p-5">
            <ErrorState
              title={
                records.error.status === 403
                  ? 'Access denied'
                  : 'Could not load maintenance records'
              }
              error={records.error}
              onRetry={records.refetch}
            />
          </div>
        ) : !records.data?.length ? (
          <EmptyState
            icon={IconWrench}
            title="No maintenance records found"
            description={
              hasFilters
                ? 'Try clearing your machine or service type filters.'
                : 'Record preventive service or repairs to keep fleet thresholds up to date.'
            }
            action={
              canRecord && !hasFilters ? (
                <Button size="sm" onClick={() => setShowRecord(true)}>
                  <IconPlus className="h-4 w-4" />
                  Record Maintenance
                </Button>
              ) : null
            }
          />
        ) : (
          <>
            <TableContainer>
              <TableHead>
                <tr>
                  <Th>Performed At (IST)</Th>
                  <Th>Machine</Th>
                  <Th>Type</Th>
                  <Th align="right">Meter Hours</Th>
                  <Th align="right">Next Due</Th>
                  <Th align="right">Cost</Th>
                  <Th>Mechanic Notes</Th>
                </tr>
              </TableHead>
              <tbody>
                {records.data.map((rec) => {
                  const mac = machineMap[rec.machine_id]
                  return (
                    <Tr key={rec.id}>
                      <Td className="text-xs whitespace-nowrap text-charcoal-muted">
                        {formatDateTime(rec.performed_at)}
                      </Td>
                      <Td>
                        <Link
                          to={`/machines/${rec.machine_id}`}
                          className="hover:underline"
                        >
                          <p className="font-semibold text-charcoal">
                            {mac?.name || `Machine ${shortId(rec.machine_id)}`}
                          </p>
                          <p className="font-mono text-[11px] text-charcoal-subtle">
                            {mac?.asset_code || shortId(rec.machine_id)}
                          </p>
                        </Link>
                      </Td>
                      <Td>
                        <StatusBadge status={rec.service_type} />
                      </Td>
                      <Td align="right" className="tabular-nums text-charcoal-muted">
                        {formatHours(rec.meter_hours_at_service)}
                      </Td>
                      <Td align="right" className="tabular-nums">
                        {rec.next_service_due_hours != null
                          ? formatHours(rec.next_service_due_hours)
                          : '—'}
                      </Td>
                      <Td align="right" className="font-semibold tabular-nums">
                        {formatINR(rec.cost_amount, { exact: true })}
                      </Td>
                      <Td className="max-w-[260px] text-xs text-charcoal-muted">
                        {rec.mechanic_notes || '—'}
                      </Td>
                    </Tr>
                  )
                })}
              </tbody>
            </TableContainer>

            <Pagination
              offset={offset}
              limit={PAGE_LIMIT}
              count={records.data?.length || 0}
              total={records.data?.total ?? null}
              onChange={setOffset}
            />
          </>
        )}
      </Card>

      <RecordMaintenanceModal
        open={showRecord}
        onClose={() => setShowRecord(false)}
        machines={machines.data || []}
        onRecorded={() => {
          records.refetch()
          machines.refetch()
        }}
      />
    </PageTransition>
  )
}
