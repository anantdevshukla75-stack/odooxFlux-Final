import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { fleetApi } from '../../services/fleetApi'
import { farmerApi } from '../../services/farmerApi'
import { useAsync } from '../../hooks/useAsync'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import {
  MACHINE_STATUS_OPTIONS,
  MACHINE_TYPES,
  MACHINE_TYPE_LABELS,
} from '../../constants/domain'
import { machineCreateSchema, machineQuickUpdateSchema } from '../../utils/schemas'
import { formatHours } from '../../utils/format'
import { PageTransition } from '../../animations'
import { PageHeader } from '../../components/common/PageHeader'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Badge, StatusBadge } from '../../components/ui/Badge'
import { FormField, Input, Select } from '../../components/ui/Input'
import { FormGrid } from '../../components/ui/FormLayout'
import { Modal } from '../../components/ui/Modal'
import { TableContainer, TableHead, Td, Th, Tr } from '../../components/ui/Table'
import { EmptyState, ErrorState, LoadingRows } from '../../components/common/StateViews'
import { IconAlertTriangle, IconPlus, IconTractor } from '../../components/ui/Icons'

export function MachinesPage() {
  const navigate = useNavigate()
  const { hasRole } = useAuth()
  const canRegister = hasRole('admin', 'manager')
  const toast = useToast()
  const [typeFilter, setTypeFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')

  const machines = useAsync(
    () =>
      fleetApi.listMachines({
        machine_type: typeFilter || undefined,
        status: statusFilter || undefined,
      }),
    [typeFilter, statusFilter],
  )
  const services = useAsync(() => fleetApi.listServices(), [])
  const villages = useAsync(() => farmerApi.listVillages(), [])

  const [showCreate, setShowCreate] = useState(false)
  const [editing, setEditing] = useState(null)

  const createForm = useForm({
    resolver: zodResolver(machineCreateSchema),
    defaultValues: {
      asset_code: '',
      name: '',
      machine_type: 'tractor',
      compatible_service_id: '',
      make_model: '',
      current_meter_hours: 0,
      next_service_due_hours: '',
      village_id: '',
    },
  })

  const updateForm = useForm({
    resolver: zodResolver(machineQuickUpdateSchema),
    defaultValues: { status: 'available', current_meter_hours: 0 },
  })

  const onCreate = async (values) => {
    try {
      await fleetApi.createMachine({
        asset_code: values.asset_code,
        name: values.name,
        machine_type: values.machine_type,
        compatible_service_id: values.compatible_service_id || null,
        make_model: values.make_model || null,
        current_meter_hours: values.current_meter_hours,
        next_service_due_hours:
          values.next_service_due_hours === '' || values.next_service_due_hours == null
            ? null
            : Number(values.next_service_due_hours),
        village_id: values.village_id || null,
      })
      toast.success('Machine registered in fleet.')
      setShowCreate(false)
      machines.refetch()
    } catch (err) {
      toast.error(err.message)
    }
  }

  const onQuickUpdate = async (values) => {
    try {
      await fleetApi.updateMachine(editing.id, {
        status: values.status,
        current_meter_hours: values.current_meter_hours,
      })
      toast.success(`${editing.name} updated to ${values.status}.`)
      setEditing(null)
      machines.refetch()
    } catch (err) {
      toast.error(err.message)
    }
  }

  return (
    <PageTransition>
      <PageHeader
        title="Fleet Machines"
        description="Track operational status, meter readings, and service compatibility across tractors, seed drills, harvesters, and reapers."
        actions={
          canRegister && (
            <Button
              size="sm"
              onClick={() => {
                createForm.reset({
                  asset_code: '',
                  name: '',
                  machine_type: 'tractor',
                  compatible_service_id: services.data?.[0]?.id || '',
                  make_model: '',
                  current_meter_hours: 0,
                  next_service_due_hours: '',
                  village_id: villages.data?.[0]?.id || '',
                })
                setShowCreate(true)
              }}
            >
              <IconPlus className="h-4 w-4" />
              Register Machine
            </Button>
          )
        }
      />

      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-border-subtle p-4">
          <div className="w-full sm:w-48">
            <Select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              aria-label="Filter by machine type"
            >
              <option value="">All types</option>
              {MACHINE_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </Select>
          </div>

          <div className="w-full sm:w-48">
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
            >
              <option value="">All statuses</option>
              {MACHINE_STATUS_OPTIONS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {machines.loading ? (
          <LoadingRows rows={5} />
        ) : machines.error ? (
          <div className="p-5">
            <ErrorState error={machines.error} onRetry={machines.refetch} />
          </div>
        ) : !machines.data?.length ? (
          <EmptyState icon={IconTractor} title="No machines match these filters" />
        ) : (
          <TableContainer>
            <TableHead>
              <tr>
                <Th>Asset</Th>
                <Th>Type / Service</Th>
                <Th>Location</Th>
                <Th align="right">Meter Hours</Th>
                <Th>Status</Th>
                <Th align="right">Action</Th>
              </tr>
            </TableHead>
            <tbody>
              {machines.data.map((m) => (
                <Tr key={m.id} onClick={() => navigate(`/machines/${m.id}`)}>
                  <Td>
                    <p className="font-semibold text-charcoal">{m.name}</p>
                    <p className="text-xs text-charcoal-subtle">
                      <span className="font-mono">{m.asset_code}</span>
                      {m.make_model ? ` · ${m.make_model}` : ''}
                    </p>
                  </Td>
                  <Td>
                    <p className="text-xs font-medium text-charcoal">
                      {MACHINE_TYPE_LABELS[m.machine_type] || m.machine_type}
                    </p>
                    <p className="text-[11px] text-charcoal-subtle">
                      {m.compatible_service_name || 'No service mapped'}
                    </p>
                  </Td>
                  <Td className="text-xs text-charcoal-muted">
                    {m.village_name || '—'}
                  </Td>
                  <Td align="right">
                    <p className="font-medium tabular-nums">
                      {formatHours(m.current_meter_hours)}
                    </p>
                    {m.service_due_soon && (
                      <Badge tone="amber" className="mt-1">
                        <IconAlertTriangle className="h-3 w-3" />
                        {m.hours_to_service <= 0
                          ? 'Service overdue'
                          : `Due in ${m.hours_to_service}h`}
                      </Badge>
                    )}
                  </Td>
                  <Td>
                    <StatusBadge status={m.status} />
                  </Td>
                  <Td align="right">
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={(e) => {
                        e.stopPropagation()
                        setEditing(m)
                        updateForm.reset({
                          status: m.status,
                          current_meter_hours: String(m.current_meter_hours),
                        })
                      }}
                    >
                      Update
                    </Button>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </TableContainer>
        )}
      </Card>

      <Modal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Register Machine"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              type="submit"
              form="machine-create-form"
              loading={createForm.formState.isSubmitting}
            >
              Save Machine
            </Button>
          </>
        }
      >
        <form
          id="machine-create-form"
          onSubmit={createForm.handleSubmit(onCreate)}
          noValidate
          className="space-y-4"
        >
          <FormGrid>
            <FormField
              label="Asset code"
              htmlFor="mac-code"
              required
              error={createForm.formState.errors.asset_code?.message}
            >
              <Input
                id="mac-code"
                placeholder="TR-09"
                error={Boolean(createForm.formState.errors.asset_code)}
                {...createForm.register('asset_code')}
              />
            </FormField>
            <FormField
              label="Machine name"
              htmlFor="mac-name"
              required
              error={createForm.formState.errors.name?.message}
            >
              <Input
                id="mac-name"
                placeholder="Tractor 09"
                error={Boolean(createForm.formState.errors.name)}
                {...createForm.register('name')}
              />
            </FormField>
          </FormGrid>

          <FormGrid>
            <FormField label="Machine type" htmlFor="mac-type">
              <Select id="mac-type" {...createForm.register('machine_type')}>
                {MACHINE_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Compatible service" htmlFor="mac-srv">
              <Select id="mac-srv" {...createForm.register('compatible_service_id')}>
                <option value="">None / unassigned</option>
                {(services.data || []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </FormField>
          </FormGrid>

          <FormGrid>
            <FormField label="Make & model" htmlFor="mac-model">
              <Input
                id="mac-model"
                placeholder="e.g. Mahindra 575 DI"
                {...createForm.register('make_model')}
              />
            </FormField>
            <FormField label="Base village" htmlFor="mac-vil">
              <Select id="mac-vil" {...createForm.register('village_id')}>
                <option value="">Unassigned</option>
                {(villages.data || []).map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </Select>
            </FormField>
          </FormGrid>

          <FormGrid>
            <FormField
              label="Current meter hours"
              htmlFor="mac-meter"
              error={createForm.formState.errors.current_meter_hours?.message}
            >
              <Input
                id="mac-meter"
                type="number"
                min="0"
                step="0.5"
                suffix="hrs"
                {...createForm.register('current_meter_hours')}
              />
            </FormField>
            <FormField
              label="Next service due"
              htmlFor="mac-due"
              error={createForm.formState.errors.next_service_due_hours?.message}
            >
              <Input
                id="mac-due"
                type="number"
                min="0"
                step="1"
                placeholder="Optional"
                suffix="hrs"
                {...createForm.register('next_service_due_hours')}
              />
            </FormField>
          </FormGrid>
        </form>
      </Modal>

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={`Update ${editing?.name || 'Machine'}`}
        description="Setting maintenance, breakdown, or inactive blocks new booking allocations."
        size="sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              type="submit"
              form="machine-status-form"
              loading={updateForm.formState.isSubmitting}
            >
              Save Update
            </Button>
          </>
        }
      >
        <form
          id="machine-status-form"
          onSubmit={updateForm.handleSubmit(onQuickUpdate)}
          noValidate
          className="space-y-4"
        >
          <FormField label="Operational status" htmlFor="edit-mac-status">
            <Select id="edit-mac-status" {...updateForm.register('status')}>
              {MACHINE_STATUS_OPTIONS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField
            label="Current meter hours"
            htmlFor="edit-mac-meter"
            error={updateForm.formState.errors.current_meter_hours?.message}
          >
            <Input
              id="edit-mac-meter"
              type="number"
              min="0"
              step="0.5"
              suffix="hrs"
              {...updateForm.register('current_meter_hours')}
            />
          </FormField>
        </form>
      </Modal>
    </PageTransition>
  )
}
