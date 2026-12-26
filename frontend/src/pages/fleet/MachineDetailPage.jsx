import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { fleetApi } from '../../services/fleetApi'
import { farmerApi } from '../../services/farmerApi'
import { useAsync } from '../../hooks/useAsync'
import { useToast } from '../../context/ToastContext'
import {
  MACHINE_STATUS_OPTIONS,
  MACHINE_TYPE_LABELS,
} from '../../constants/domain'
import { machineDetailEditSchema } from '../../utils/schemas'
import { formatDateTime, formatHours } from '../../utils/format'
import { PageTransition } from '../../animations'
import { PageHeader } from '../../components/common/PageHeader'
import { Card, CardBody, CardHeader } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Badge, StatusBadge } from '../../components/ui/Badge'
import { FormField, Input, Select } from '../../components/ui/Input'
import { FormGrid } from '../../components/ui/FormLayout'
import { Modal } from '../../components/ui/Modal'
import { ErrorState, PageLoader } from '../../components/common/StateViews'
import {
  IconAlertTriangle,
  IconEdit,
  IconGauge,
  IconInfo,
  IconMapPin,
  IconTag,
  IconTractor,
} from '../../components/ui/Icons'

export function MachineDetailPage() {
  const { machineId } = useParams()
  const toast = useToast()

  const detail = useAsync(() => fleetApi.getMachine(machineId), [machineId])
  const villages = useAsync(() => farmerApi.listVillages(), [])
  const services = useAsync(() => fleetApi.listServices(), [])

  const [showEdit, setShowEdit] = useState(false)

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
          <Button size="sm" variant="outline" onClick={openEdit}>
            <IconEdit className="h-3.5 w-3.5" />
            Update Machine
          </Button>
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
          <CardHeader title="MVP Scope Note" />
          <CardBody className="space-y-3 text-xs leading-relaxed text-charcoal-muted">
            <div className="flex items-start gap-2 rounded-lg border border-sage-200 bg-sage-50 p-3">
              <IconInfo className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest-700" />
              <span>
                Setting status to <strong>maintenance</strong>, <strong>breakdown</strong>, or{' '}
                <strong>inactive</strong> immediately prevents new booking allocations.
              </span>
            </div>
            <p>
              Full preventive maintenance history, diesel fill logs, breakdown tickets, and
              spare-parts consumption are deferred to the P1 operational phase.
            </p>
          </CardBody>
        </Card>
      </div>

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
    </PageTransition>
  )
}
