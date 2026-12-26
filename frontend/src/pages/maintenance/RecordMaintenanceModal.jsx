import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { maintenanceApi } from '../../services/maintenanceApi'
import { useToast } from '../../context/ToastContext'
import { MAINTENANCE_SERVICE_TYPE_OPTIONS } from '../../constants/domain'
import { maintenanceCreateSchema } from '../../utils/schemas'
import { fromISTDateTimeLocal, toISTDateTimeLocal } from '../../utils/format'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { FormField, Input, Select, Textarea } from '../../components/ui/Input'
import { FormGrid } from '../../components/ui/FormLayout'
import { IconAlertCircle, IconCheckCircle, IconInfo } from '../../components/ui/Icons'

function nowISTLocal() {
  return toISTDateTimeLocal(new Date().toISOString())
}

export function RecordMaintenanceModal({
  open,
  onClose,
  machines = [],
  lockedMachineId = '',
  onRecorded,
}) {
  const toast = useToast()
  const [serverError, setServerError] = useState('')

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(maintenanceCreateSchema),
    defaultValues: {
      machine_id: lockedMachineId || '',
      service_type: 'preventive',
      performed_local: nowISTLocal(),
      meter_hours_at_service: '',
      next_service_due_hours: '',
      cost_amount: 0,
      mechanic_notes: '',
    },
  })

  const selectedMachineId = watch('machine_id')
  const selectedMachine = machines.find((m) => m.id === (lockedMachineId || selectedMachineId))

  useEffect(() => {
    if (!open) return
    const mac = machines.find((m) => m.id === lockedMachineId)
    reset({
      machine_id: lockedMachineId || '',
      service_type: 'preventive',
      performed_local: nowISTLocal(),
      meter_hours_at_service:
        mac?.current_meter_hours != null ? String(mac.current_meter_hours) : '',
      next_service_due_hours: '',
      cost_amount: 0,
      mechanic_notes: '',
    })
    setServerError('')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, lockedMachineId, reset])

  const onSubmit = async (values) => {
    setServerError('')
    const targetMachineId = lockedMachineId || values.machine_id
    try {
      const payload = {
        service_type: values.service_type,
        performed_at: fromISTDateTimeLocal(values.performed_local),
        meter_hours_at_service: Number(values.meter_hours_at_service),
        next_service_due_hours:
          values.next_service_due_hours === '' || values.next_service_due_hours == null
            ? null
            : Number(values.next_service_due_hours),
        cost_amount: Number(values.cost_amount),
        mechanic_notes: values.mechanic_notes?.trim() || null,
      }
      const created = await maintenanceApi.recordMaintenance(targetMachineId, payload)
      toast.success(
        `${values.service_type === 'preventive' ? 'Preventive service' : 'Repair'} recorded${
          created.next_service_due_hours != null
            ? ` · Next due at ${created.next_service_due_hours} hrs`
            : ''
        }.`,
        'Maintenance Saved',
      )
      onRecorded?.(created)
      onClose?.()
    } catch (err) {
      if (err?.fieldErrors) {
        Object.entries(err.fieldErrors).forEach(([field, msg]) => {
          const mapped = field === 'performed_at' ? 'performed_local' : field
          setError(mapped, { type: 'server', message: msg })
        })
      }
      setServerError(err?.message || 'Unable to record maintenance.')
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => !isSubmitting && onClose?.()}
      title="Record Maintenance"
      description="Supplying next service due hours automatically updates the machine's due marker on the backend."
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            size="sm"
            type="submit"
            form="record-maintenance-form"
            loading={isSubmitting}
            icon={<IconCheckCircle className="h-4 w-4" />}
          >
            Save Maintenance
          </Button>
        </>
      }
    >
      <form
        id="record-maintenance-form"
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="space-y-4"
      >
        {serverError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-status-danger-border bg-status-danger-bg px-3 py-2 text-xs text-status-danger"
          >
            <IconAlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{serverError}</span>
          </div>
        )}

        {!lockedMachineId && (
          <FormField
            label="Machine"
            htmlFor="mnt-machine"
            required
            error={errors.machine_id?.message}
          >
            <Select
              id="mnt-machine"
              error={Boolean(errors.machine_id)}
              {...register('machine_id')}
            >
              <option value="">Select machine…</option>
              {machines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.asset_code} — {m.name}
                </option>
              ))}
            </Select>
          </FormField>
        )}

        <FormGrid>
          <FormField label="Service Type" htmlFor="mnt-type" required>
            <Select id="mnt-type" {...register('service_type')}>
              {MAINTENANCE_SERVICE_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </FormField>

          <FormField
            label="Performed At (IST)"
            htmlFor="mnt-performed"
            required
            error={errors.performed_local?.message}
          >
            <Input
              id="mnt-performed"
              type="datetime-local"
              suffix="IST"
              error={Boolean(errors.performed_local)}
              {...register('performed_local')}
            />
          </FormField>
        </FormGrid>

        <FormGrid>
          <FormField
            label="Meter Hours at Service"
            htmlFor="mnt-meter"
            required
            hint={
              selectedMachine?.current_meter_hours != null
                ? `Current reading: ${selectedMachine.current_meter_hours} hrs`
                : undefined
            }
            error={errors.meter_hours_at_service?.message}
          >
            <Input
              id="mnt-meter"
              type="number"
              min="0"
              step="0.1"
              suffix="hrs"
              error={Boolean(errors.meter_hours_at_service)}
              {...register('meter_hours_at_service')}
            />
          </FormField>

          <FormField
            label="Next Service Due (optional)"
            htmlFor="mnt-next-due"
            error={errors.next_service_due_hours?.message}
          >
            <Input
              id="mnt-next-due"
              type="number"
              min="0"
              step="0.5"
              suffix="hrs"
              placeholder="e.g. 1350"
              error={Boolean(errors.next_service_due_hours)}
              {...register('next_service_due_hours')}
            />
          </FormField>
        </FormGrid>

        <FormField
          label="Service Cost (INR)"
          htmlFor="mnt-cost"
          required
          error={errors.cost_amount?.message}
        >
          <Input
            id="mnt-cost"
            type="number"
            min="0"
            step="0.01"
            prefix="₹"
            error={Boolean(errors.cost_amount)}
            {...register('cost_amount')}
          />
        </FormField>

        <FormField label="Mechanic Notes" htmlFor="mnt-notes">
          <Textarea
            id="mnt-notes"
            rows={2}
            placeholder="Oil change, filter replacement, inspections…"
            {...register('mechanic_notes')}
          />
        </FormField>

        <div className="flex items-start gap-2 rounded-lg border border-sage-200 bg-sage-50 p-2.5 text-[11px] text-charcoal-muted">
          <IconInfo className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest-700" />
          <span>
            If next service due hours are provided, the machine record refreshes automatically
            from the backend after saving.
          </span>
        </div>
      </form>
    </Modal>
  )
}
