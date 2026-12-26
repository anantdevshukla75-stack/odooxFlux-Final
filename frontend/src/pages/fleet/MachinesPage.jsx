import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { fleetApi } from '../../services/fleetApi'
import { farmerApi } from '../../services/farmerApi'
import { useAsync } from '../../hooks/useAsync'
import { useToast } from '../../context/ToastContext'
import {
  MACHINE_STATUS_OPTIONS,
  MACHINE_TYPES,
  MACHINE_TYPE_LABELS,
} from '../../constants/domain'
import { formatHours } from '../../utils/format'
import { PageTransition } from '../../animations'
import { PageHeader } from '../../components/common/PageHeader'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Badge, StatusBadge } from '../../components/ui/Badge'
import { FormField, Input, Select } from '../../components/ui/Input'
import { Modal } from '../../components/ui/Modal'
import { TableContainer, TableHead, Td, Th, Tr } from '../../components/ui/Table'
import { EmptyState, ErrorState, LoadingRows } from '../../components/common/StateViews'
import { IconAlertTriangle, IconPlus, IconTractor } from '../../components/ui/Icons'

export function MachinesPage() {
  const navigate = useNavigate()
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
  const [createForm, setCreateForm] = useState({
    asset_code: '',
    name: '',
    machine_type: 'tractor',
    compatible_service_id: '',
    make_model: '',
    current_meter_hours: '0',
    next_service_due_hours: '',
    village_id: '',
  })
  const [saving, setSaving] = useState(false)

  const [editing, setEditing] = useState(null)
  const [editStatus, setEditStatus] = useState('available')
  const [editMeter, setEditMeter] = useState('')

  const handleCreate = async (e) => {
    e.preventDefault()
    if (!createForm.asset_code.trim() || !createForm.name.trim()) {
      toast.error('Asset code and machine name are required.')
      return
    }
    setSaving(true)
    try {
      await fleetApi.createMachine({
        asset_code: createForm.asset_code.trim(),
        name: createForm.name.trim(),
        machine_type: createForm.machine_type,
        compatible_service_id: createForm.compatible_service_id || null,
        make_model: createForm.make_model.trim() || null,
        current_meter_hours: Number(createForm.current_meter_hours || 0),
        next_service_due_hours: createForm.next_service_due_hours
          ? Number(createForm.next_service_due_hours)
          : null,
        village_id: createForm.village_id || null,
      })
      toast.success('Machine registered in fleet.')
      setShowCreate(false)
      machines.refetch()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  const handleUpdateStatus = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      await fleetApi.updateMachine(editing.id, {
        status: editStatus,
        current_meter_hours: editMeter ? Number(editMeter) : undefined,
      })
      toast.success(`${editing.name} updated to ${editStatus}.`)
      setEditing(null)
      machines.refetch()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <PageTransition>
      <PageHeader
        title="Fleet Machines"
        description="Track operational status, meter readings, and service compatibility across tractors, seed drills, harvesters, and reapers."
        actions={
          <Button
            size="sm"
            onClick={() => {
              setCreateForm({
                asset_code: '',
                name: '',
                machine_type: 'tractor',
                compatible_service_id: services.data?.[0]?.id || '',
                make_model: '',
                current_meter_hours: '0',
                next_service_due_hours: '',
                village_id: villages.data?.[0]?.id || '',
              })
              setShowCreate(true)
            }}
          >
            <IconPlus className="h-4 w-4" />
            Register Machine
          </Button>
        }
      />

      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-border-subtle p-4">
          <Select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="w-48"
            aria-label="Filter by machine type"
          >
            <option value="">All types</option>
            {MACHINE_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </Select>

          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-48"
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
                        setEditStatus(m.status)
                        setEditMeter(String(m.current_meter_hours))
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
            <Button size="sm" type="submit" form="machine-create-form" loading={saving}>
              Save Machine
            </Button>
          </>
        }
      >
        <form id="machine-create-form" onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Asset code" htmlFor="mac-code" required>
              <Input
                id="mac-code"
                value={createForm.asset_code}
                onChange={(e) => setCreateForm({ ...createForm, asset_code: e.target.value })}
                placeholder="TR-09"
              />
            </FormField>
            <FormField label="Machine name" htmlFor="mac-name" required>
              <Input
                id="mac-name"
                value={createForm.name}
                onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                placeholder="Tractor 09"
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Machine type" htmlFor="mac-type">
              <Select
                id="mac-type"
                value={createForm.machine_type}
                onChange={(e) => setCreateForm({ ...createForm, machine_type: e.target.value })}
              >
                {MACHINE_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Compatible service" htmlFor="mac-srv">
              <Select
                id="mac-srv"
                value={createForm.compatible_service_id}
                onChange={(e) =>
                  setCreateForm({ ...createForm, compatible_service_id: e.target.value })
                }
              >
                <option value="">None / unassigned</option>
                {(services.data || []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Make & model" htmlFor="mac-model">
              <Input
                id="mac-model"
                value={createForm.make_model}
                onChange={(e) => setCreateForm({ ...createForm, make_model: e.target.value })}
                placeholder="e.g. Mahindra 575 DI"
              />
            </FormField>
            <FormField label="Base village" htmlFor="mac-vil">
              <Select
                id="mac-vil"
                value={createForm.village_id}
                onChange={(e) => setCreateForm({ ...createForm, village_id: e.target.value })}
              >
                <option value="">Unassigned</option>
                {(villages.data || []).map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Current meter hours" htmlFor="mac-meter">
              <Input
                id="mac-meter"
                type="number"
                min="0"
                step="0.5"
                value={createForm.current_meter_hours}
                onChange={(e) =>
                  setCreateForm({ ...createForm, current_meter_hours: e.target.value })
                }
                suffix="hrs"
              />
            </FormField>
            <FormField label="Next service due" htmlFor="mac-due">
              <Input
                id="mac-due"
                type="number"
                min="0"
                step="1"
                value={createForm.next_service_due_hours}
                onChange={(e) =>
                  setCreateForm({ ...createForm, next_service_due_hours: e.target.value })
                }
                placeholder="Optional"
                suffix="hrs"
              />
            </FormField>
          </div>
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
            <Button size="sm" type="submit" form="machine-status-form" loading={saving}>
              Save Update
            </Button>
          </>
        }
      >
        <form id="machine-status-form" onSubmit={handleUpdateStatus} className="space-y-4">
          <FormField label="Operational status" htmlFor="edit-mac-status">
            <Select
              id="edit-mac-status"
              value={editStatus}
              onChange={(e) => setEditStatus(e.target.value)}
            >
              {MACHINE_STATUS_OPTIONS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Current meter hours" htmlFor="edit-mac-meter">
            <Input
              id="edit-mac-meter"
              type="number"
              min="0"
              step="0.5"
              value={editMeter}
              onChange={(e) => setEditMeter(e.target.value)}
              suffix="hrs"
            />
          </FormField>
        </form>
      </Modal>
    </PageTransition>
  )
}
