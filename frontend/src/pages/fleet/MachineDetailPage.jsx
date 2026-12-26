import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { fleetApi } from '../../services/fleetApi'
import { farmerApi } from '../../services/farmerApi'
import { dieselApi } from '../../services/dieselApi'
import { maintenanceApi } from '../../services/maintenanceApi'
import { jobApi } from '../../services/jobApi'
import { useAsync } from '../../hooks/useAsync'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import {
  MACHINE_STATUS_OPTIONS,
  MACHINE_TYPE_LABELS,
  MAINTENANCE_SERVICE_TYPE_OPTIONS,
} from '../../constants/domain'
import { machineDetailEditSchema } from '../../utils/schemas'
import { formatDateTime, formatHours, formatINR } from '../../utils/format'
import { PageTransition } from '../../animations'
import { PageHeader } from '../../components/common/PageHeader'
import { Card, CardBody, CardHeader } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Badge, StatusBadge } from '../../components/ui/Badge'
import { FormField, Input, Select } from '../../components/ui/Input'
import { FormGrid } from '../../components/ui/FormLayout'
import { Modal } from '../../components/ui/Modal'
import { TableContainer, TableHead, Td, Th, Tr } from '../../components/ui/Table'
import { EmptyState, ErrorState, LoadingRows, PageLoader } from '../../components/common/StateViews'
import { RecordMaintenanceModal } from '../maintenance/RecordMaintenanceModal'
import { ReportBreakdownModal } from '../maintenance/ReportBreakdownModal'
import { BreakdownDetailDrawer } from '../maintenance/BreakdownDetailDrawer'
import {
  IconAlertTriangle,
  IconEdit,
  IconFuel,
  IconGauge,
  IconInfo,
  IconMapPin,
  IconPlus,
  IconTag,
  IconTractor,
  IconWrench,
  IconX,
} from '../../components/ui/Icons'

export function MachineDetailPage() {
  const { machineId } = useParams()
  const toast = useToast()
  const { hasRole } = useAuth()
  const canViewCosts = hasRole('admin', 'manager')
  const canManageService = hasRole('admin', 'manager', 'mechanic')

  const [costFromDate, setCostFromDate] = useState('')
  const [costToDate, setCostToDate] = useState('')
  const [maintTypeFilter, setMaintTypeFilter] = useState('')

  const detail = useAsync(() => fleetApi.getMachine(machineId), [machineId])
  const villages = useAsync(() => farmerApi.listVillages(), [])
  const services = useAsync(() => fleetApi.listServices(), [])
  const jobs = useAsync(() => jobApi.listJobs({ limit: 100 }), [])
  const costs = useAsync(
    () =>
      dieselApi.getMachineCosts(machineId, {
        from_at: costFromDate ? `${costFromDate}T00:00:00+05:30` : undefined,
        to_at: costToDate ? `${costToDate}T23:59:59+05:30` : undefined,
      }),
    [machineId, costFromDate, costToDate],
    { immediate: canViewCosts },
  )
  const maintenance = useAsync(
    () =>
      maintenanceApi.listMaintenance({
        machine_id: machineId,
        service_type: maintTypeFilter || undefined,
        limit: 50,
      }),
    [machineId, maintTypeFilter],
    { immediate: canManageService },
  )
  const breakdowns = useAsync(
    () => maintenanceApi.listBreakdowns({ machine_id: machineId, limit: 50 }),
    [machineId],
    { immediate: canManageService },
  )

  const [showEdit, setShowEdit] = useState(false)
  const [showRecordMaint, setShowRecordMaint] = useState(false)
  const [showReportBreakdown, setShowReportBreakdown] = useState(false)
  const [activeBreakdownId, setActiveBreakdownId] = useState(null)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(machineDetailEditSchema),
    defaultValues: {
      name: '',
      status: 'available',
      village_id: '',
      compatible_service_id: '',
      current_meter_hours: 0,
      next_service_due_hours: '',
    },
  })

  if (detail.loading) return <PageLoader label="Loading machine record…" />
  if (detail.error) {
    return (
      <PageTransition>
        <PageHeader
          title="Machine Details"
          breadcrumbs={[
            { label: 'Machines', to: '/machines' },
            { label: 'Details' },
          ]}
        />
        <ErrorState error={detail.error} onRetry={detail.refetch} />
      </PageTransition>
    )
  }

  const m = detail.data
  const activeBreakdown =
    (breakdowns.data || []).find((b) => b.id === activeBreakdownId) || null
  const activeBreakdownsCount = (breakdowns.data || []).filter(
    (b) => b.status === 'open' || b.status === 'in_repair',
  ).length

  const refreshOperationalState = () => {
    detail.refetch()
    if (canManageService) {
      maintenance.refetch()
      breakdowns.refetch()
    }
    if (canViewCosts) {
      costs.refetch()
    }
  }

  const openEdit = () => {
    reset({
      name: m.name,
      status: m.status,
      village_id: m.village_id || '',
      compatible_service_id: m.compatible_service_id || '',
      current_meter_hours: String(m.current_meter_hours ?? 0),
      next_service_due_hours:
        m.next_service_due_hours != null ? String(m.next_service_due_hours) : '',
    })
    setShowEdit(true)
  }

  const onSave = async (values) => {
    try {
      const updated = await fleetApi.updateMachine(m.id, {
        name: values.name,
        status: values.status,
        village_id: values.village_id || null,
        compatible_service_id: values.compatible_service_id || null,
        current_meter_hours: values.current_meter_hours,
        next_service_due_hours:
          values.next_service_due_hours === '' || values.next_service_due_hours == null
            ? null
            : Number(values.next_service_due_hours),
      })
      detail.setData(updated)
      setShowEdit(false)
      toast.success(`${updated.name} updated.`)
    } catch (err) {
      toast.error(err.message)
    }
  }

  return (
    <PageTransition>
      <PageHeader
        title={m.name}
        description={`${m.asset_code} · ${MACHINE_TYPE_LABELS[m.machine_type] || m.machine_type}${m.make_model ? ` · ${m.make_model}` : ''}`}
        breadcrumbs={[
          { label: 'Machines', to: '/machines' },
          { label: m.asset_code },
        ]}
        badge={<StatusBadge status={m.status} />}
        actions={
          <>
            <Button
              size="sm"
              variant="dangerOutline"
              onClick={() => setShowReportBreakdown(true)}
            >
              <IconAlertTriangle className="h-3.5 w-3.5" />
              Report Breakdown
            </Button>
            {canManageService && (
              <Button size="sm" variant="outline" onClick={() => setShowRecordMaint(true)}>
                <IconPlus className="h-3.5 w-3.5" />
                Record Service
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={openEdit}>
              <IconEdit className="h-3.5 w-3.5" />
              Update Machine
            </Button>
          </>
        }
      />

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card glare className="p-4">
          <div className="flex items-center justify-between text-xs text-charcoal-subtle">
            <span>Current Meter Reading</span>
            <IconGauge className="h-4 w-4 text-forest-700" />
          </div>
          <p className="mt-1.5 font-display text-2xl font-bold text-charcoal tabular-nums">
            {formatHours(m.current_meter_hours)}
          </p>
          <p className="mt-0.5 text-xs text-charcoal-subtle">Engine hours recorded</p>
        </Card>

        <Card glare className="p-4">
          <div className="flex items-center justify-between text-xs text-charcoal-subtle">
            <span>Next Service Threshold</span>
            {m.service_due_soon && (
              <IconAlertTriangle className="h-4 w-4 text-amber-600" />
            )}
          </div>
          <p className="mt-1.5 font-display text-2xl font-bold text-charcoal tabular-nums">
            {m.next_service_due_hours != null
              ? formatHours(m.next_service_due_hours)
              : 'Not set'}
          </p>
          {m.service_due_soon ? (
            <Badge tone="amber" className="mt-1.5">
              {m.hours_to_service <= 0
                ? 'Service overdue'
                : `Due in ${m.hours_to_service} hrs`}
            </Badge>
          ) : (
            <p className="mt-0.5 text-xs text-charcoal-subtle">
              {m.hours_to_service != null
                ? `${m.hours_to_service} hrs remaining`
                : 'Configure due hours when known'}
            </p>
          )}
        </Card>

        <Card glare className="p-4">
          <div className="flex items-center justify-between text-xs text-charcoal-subtle">
            <span>Base Location</span>
            <IconMapPin className="h-4 w-4 text-forest-700" />
          </div>
          <p className="mt-1.5 font-display text-xl font-bold text-charcoal">
            {m.village_name || 'Unassigned'}
          </p>
          <p className="mt-0.5 text-xs text-charcoal-subtle">
            Default depot / last known village
          </p>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <CardHeader title="Equipment Specification & Service Mapping" />
          <CardBody>
            <dl className="grid grid-cols-1 gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-charcoal-subtle">Asset Code</dt>
                <dd className="mt-0.5 font-mono font-semibold text-charcoal">
                  {m.asset_code}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-charcoal-subtle">Machine Type</dt>
                <dd className="mt-0.5 flex items-center gap-1.5 font-medium text-charcoal">
                  <IconTractor className="h-4 w-4 text-forest-700" />
                  {MACHINE_TYPE_LABELS[m.machine_type] || m.machine_type}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-charcoal-subtle">Make &amp; Model</dt>
                <dd className="mt-0.5 text-charcoal">{m.make_model || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-charcoal-subtle">Compatible Rental Service</dt>
                <dd className="mt-0.5 flex items-center gap-1.5 font-medium text-charcoal">
                  <IconTag className="h-3.5 w-3.5 text-forest-700" />
                  {m.compatible_service_name || 'None mapped'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-charcoal-subtle">Last Updated</dt>
                <dd className="mt-0.5 text-xs text-charcoal-muted">
                  {formatDateTime(m.updated_at)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-charcoal-subtle">Registered On</dt>
                <dd className="mt-0.5 text-xs text-charcoal-muted">
                  {formatDateTime(m.created_at)}
                </dd>
              </div>
            </dl>
          </CardBody>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader title="Operational Notes" />
          <CardBody className="space-y-3 text-xs leading-relaxed text-charcoal-muted">
            <div className="flex items-start gap-2 rounded-lg border border-sage-200 bg-sage-50 p-3">
              <IconInfo className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest-700" />
              <span>
                Setting status to <strong>maintenance</strong>, <strong>breakdown</strong>, or{' '}
                <strong>inactive</strong> immediately prevents new booking allocations.
              </span>
            </div>
            <p>
              Maintenance history, breakdowns, and running costs are connected below. Updating
              next service due hours or resolving a breakdown refreshes the machine record from
              the backend automatically.
            </p>
          </CardBody>
        </Card>
      </div>

      {/* Maintenance & Breakdowns Integration (Admin / Manager / Mechanic) */}
      {canManageService && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-6">
            <CardHeader
              title="Maintenance History"
              description="Preventive servicing and repairs for this machine"
              action={
                <div className="flex items-center gap-2">
                  <Select
                    aria-label="Filter maintenance by type"
                    value={maintTypeFilter}
                    onChange={(e) => setMaintTypeFilter(e.target.value)}
                    className="h-8.5 w-36 text-xs"
                  >
                    <option value="">All types</option>
                    {MAINTENANCE_SERVICE_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </Select>
                  <Button size="xs" onClick={() => setShowRecordMaint(true)}>
                    <IconPlus className="h-3.5 w-3.5" />
                    Record
                  </Button>
                </div>
              }
            />
            {maintenance.loading ? (
              <LoadingRows rows={3} />
            ) : maintenance.error ? (
              <div className="p-4">
                <ErrorState error={maintenance.error} onRetry={maintenance.refetch} />
              </div>
            ) : !maintenance.data?.length ? (
              <EmptyState
                icon={IconWrench}
                title="No maintenance logged"
                description="Record preventive servicing or repairs to update service due hours."
                className="py-8"
              />
            ) : (
              <TableContainer>
                <TableHead>
                  <tr>
                    <Th>Date</Th>
                    <Th>Type</Th>
                    <Th align="right">Meter</Th>
                    <Th align="right">Cost</Th>
                  </tr>
                </TableHead>
                <tbody>
                  {maintenance.data.map((rec) => (
                    <Tr key={rec.id}>
                      <Td className="text-xs text-charcoal-muted">
                        <p>{formatDateTime(rec.performed_at)}</p>
                        {rec.next_service_due_hours != null && (
                          <p className="text-[11px] text-forest-800">
                            Next due: {formatHours(rec.next_service_due_hours)}
                          </p>
                        )}
                      </Td>
                      <Td>
                        <StatusBadge status={rec.service_type} />
                      </Td>
                      <Td align="right" className="text-xs tabular-nums">
                        {formatHours(rec.meter_hours_at_service)}
                      </Td>
                      <Td align="right" className="text-xs font-semibold tabular-nums">
                        {formatINR(rec.cost_amount, { exact: true })}
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </TableContainer>
            )}
          </Card>

          <Card className="lg:col-span-6">
            <CardHeader
              title="Breakdowns"
              description={
                activeBreakdownsCount
                  ? `${activeBreakdownsCount} active breakdown(s) requiring attention`
                  : 'No active breakdowns on this machine'
              }
              action={
                <Button
                  size="xs"
                  variant="dangerOutline"
                  onClick={() => setShowReportBreakdown(true)}
                >
                  <IconAlertTriangle className="h-3.5 w-3.5" />
                  Report
                </Button>
              }
            />
            {breakdowns.loading ? (
              <LoadingRows rows={3} />
            ) : breakdowns.error ? (
              <div className="p-4">
                <ErrorState error={breakdowns.error} onRetry={breakdowns.refetch} />
              </div>
            ) : !breakdowns.data?.length ? (
              <EmptyState
                icon={IconAlertTriangle}
                title="No breakdowns recorded"
                description="Use Report Breakdown if this machine experiences a failure."
                className="py-8"
              />
            ) : (
              <ul className="divide-y divide-border-subtle/70">
                {breakdowns.data.map((b) => (
                  <li key={b.id}>
                    <button
                      type="button"
                      onClick={() => setActiveBreakdownId(b.id)}
                      className="flex w-full cursor-pointer items-start justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-forest-50/40"
                    >
                      <div className="min-w-0">
                        <p className="line-clamp-2 text-xs font-medium text-charcoal">
                          {b.description}
                        </p>
                        <p className="mt-1 text-[11px] text-charcoal-subtle">
                          {formatDateTime(b.reported_at)}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <StatusBadge status={b.status} />
                        <StatusBadge status={b.severity} dot={false} />
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      {/* Machine Running-Cost Summary (Admin / Manager only) */}
      {canViewCosts && (
        <Card className="mt-6">
          <CardHeader
            title="Running Cost Summary"
            description="Backend-aggregated diesel, maintenance, and spare-parts expenses."
            action={
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  type="date"
                  aria-label="Costs from date"
                  value={costFromDate}
                  onChange={(e) => setCostFromDate(e.target.value)}
                  className="h-8.5 w-36 text-xs"
                />
                <Input
                  type="date"
                  aria-label="Costs to date"
                  value={costToDate}
                  onChange={(e) => setCostToDate(e.target.value)}
                  className="h-8.5 w-36 text-xs"
                />
                {(costFromDate || costToDate) && (
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => {
                      setCostFromDate('')
                      setCostToDate('')
                    }}
                  >
                    <IconX className="h-3 w-3" />
                    Reset
                  </Button>
                )}
              </div>
            }
          />
          <CardBody>
            {costs.loading ? (
              <LoadingRows rows={2} className="p-0" />
            ) : costs.error ? (
              <ErrorState
                title={
                  costs.error.status === 403
                    ? 'Access denied'
                    : 'Could not load running costs'
                }
                error={costs.error}
                onRetry={costs.refetch}
              />
            ) : costs.data ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-forest-100 bg-forest-50 p-4">
                  <p className="text-xs font-medium text-forest-800">Total Running Cost</p>
                  <p className="mt-1.5 font-display text-2xl font-bold text-forest-900 tabular-nums">
                    {formatINR(costs.data.total_running_cost, { exact: true })}
                  </p>
                  <p className="mt-1 text-[11px] text-charcoal-muted">
                    Server-computed total
                  </p>
                </div>

                <div className="rounded-xl border border-border-subtle bg-canvas p-4">
                  <div className="flex items-center justify-between text-xs text-charcoal-subtle">
                    <span>Diesel Cost</span>
                    <IconFuel className="h-4 w-4 text-forest-700" />
                  </div>
                  <p className="mt-1.5 font-display text-xl font-bold text-charcoal tabular-nums">
                    {formatINR(costs.data.diesel_cost, { exact: true })}
                  </p>
                  <p className="mt-1 text-[11px] text-charcoal-subtle tabular-nums">
                    {Number(costs.data.diesel_litres).toFixed(1)} L · {costs.data.diesel_entries}{' '}
                    entry/entries
                  </p>
                </div>

                <div className="rounded-xl border border-border-subtle bg-canvas p-4">
                  <p className="text-xs text-charcoal-subtle">Maintenance Cost</p>
                  <p className="mt-1.5 font-display text-xl font-bold text-charcoal tabular-nums">
                    {formatINR(costs.data.maintenance_cost, { exact: true })}
                  </p>
                  <p className="mt-1 text-[11px] text-charcoal-subtle tabular-nums">
                    {costs.data.maintenance_records} service record(s)
                  </p>
                </div>

                <div className="rounded-xl border border-border-subtle bg-canvas p-4">
                  <p className="text-xs text-charcoal-subtle">Spare Parts Cost</p>
                  <p className="mt-1.5 font-display text-xl font-bold text-charcoal tabular-nums">
                    {formatINR(costs.data.spare_parts_cost, { exact: true })}
                  </p>
                  <p className="mt-1 text-[11px] text-charcoal-subtle">
                    Snapshot unit cost at use
                  </p>
                </div>
              </div>
            ) : null}
          </CardBody>
        </Card>
      )}

      <Modal
        open={showEdit}
        onClose={() => setShowEdit(false)}
        title={`Update ${m.name}`}
        description="Operational status controls booking availability."
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setShowEdit(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              type="submit"
              form="machine-detail-edit-form"
              loading={isSubmitting}
            >
              Save Changes
            </Button>
          </>
        }
      >
        <form
          id="machine-detail-edit-form"
          onSubmit={handleSubmit(onSave)}
          noValidate
          className="space-y-4"
        >
          <FormField
            label="Machine name"
            htmlFor="md-name"
            required
            error={errors.name?.message}
          >
            <Input
              id="md-name"
              error={Boolean(errors.name)}
              {...register('name')}
            />
          </FormField>

          <FormGrid>
            <FormField label="Operational status" htmlFor="md-status">
              <Select id="md-status" {...register('status')}>
                {MACHINE_STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField label="Base village" htmlFor="md-village">
              <Select id="md-village" {...register('village_id')}>
                <option value="">Unassigned</option>
                {(villages.data || []).map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </Select>
            </FormField>
          </FormGrid>

          <FormField label="Compatible service" htmlFor="md-service">
            <Select id="md-service" {...register('compatible_service_id')}>
              <option value="">None / unassigned</option>
              {(services.data || []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </FormField>

          <FormGrid>
            <FormField
              label="Current meter hours"
              htmlFor="md-meter"
              error={errors.current_meter_hours?.message}
            >
              <Input
                id="md-meter"
                type="number"
                min="0"
                step="0.5"
                suffix="hrs"
                {...register('current_meter_hours')}
              />
            </FormField>
            <FormField
              label="Next service due"
              htmlFor="md-due"
              error={errors.next_service_due_hours?.message}
            >
              <Input
                id="md-due"
                type="number"
                min="0"
                step="1"
                placeholder="Optional"
                suffix="hrs"
                {...register('next_service_due_hours')}
              />
            </FormField>
          </FormGrid>
        </form>
      </Modal>

      <RecordMaintenanceModal
        open={showRecordMaint}
        onClose={() => setShowRecordMaint(false)}
        machines={[m]}
        lockedMachineId={m.id}
        onRecorded={() => refreshOperationalState()}
      />

      <ReportBreakdownModal
        open={showReportBreakdown}
        onClose={() => setShowReportBreakdown(false)}
        machines={[m]}
        jobs={jobs.data || []}
        lockedMachineId={m.id}
        onReported={() => refreshOperationalState()}
      />

      <BreakdownDetailDrawer
        open={Boolean(activeBreakdown)}
        onClose={() => setActiveBreakdownId(null)}
        breakdown={activeBreakdown}
        machine={m}
        onUpdated={() => refreshOperationalState()}
      />
    </PageTransition>
  )
}
