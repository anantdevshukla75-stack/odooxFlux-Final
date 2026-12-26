import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { maintenanceApi } from '../../services/maintenanceApi'
import { useToast } from '../../context/ToastContext'
import { BREAKDOWN_SEVERITY_OPTIONS } from '../../constants/domain'
import { breakdownCreateSchema } from '../../utils/schemas'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { FormField, Select, Textarea } from '../../components/ui/Input'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { IconAlertCircle, IconAlertTriangle } from '../../components/ui/Icons'

export function ReportBreakdownModal({
  open,
  onClose,
  machines = [],
  jobs = [],
  lockedMachineId = '',
  defaultJobId = '',
  onReported,
}) {
  const toast = useToast()
  const [serverError, setServerError] = useState('')
  const [pendingValues, setPendingValues] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  const {
    register,
    handleSubmit,
    watch,
    reset,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(breakdownCreateSchema),
    defaultValues: {
      machine_id: lockedMachineId || '',
      job_id: defaultJobId || '',
      severity: 'high',
      description: '',
    },
  })

  const activeMachineId = lockedMachineId || watch('machine_id')
  const selectedMachine = machines.find((m) => m.id === activeMachineId)

  const jobOptions = useMemo(() => {
    if (!activeMachineId) return jobs
    const matching = jobs.filter((j) => j.machine_id === activeMachineId)
    return matching.length ? matching : jobs
  }, [jobs, activeMachineId])

  useEffect(() => {
    if (!open) return
    reset({
      machine_id: lockedMachineId || '',
      job_id: defaultJobId || '',
      severity: 'high',
      description: '',
    })
    setServerError('')
    setPendingValues(null)
  }, [open, lockedMachineId, defaultJobId, reset])

  const onValidate = (values) => {
    setServerError('')
    setPendingValues(values)
  }

  const handleConfirmReport = async () => {
    if (!pendingValues) return
    setSubmitting(true)
    setServerError('')
    try {
      const created = await maintenanceApi.reportBreakdown({
        machine_id: lockedMachineId || pendingValues.machine_id,
        job_id: pendingValues.job_id || null,
        severity: pendingValues.severity,
        description: pendingValues.description.trim(),
      })
      toast.info(
        `Breakdown reported (${created.severity}). Machine is now unavailable until resolved.`,
        'Breakdown Reported',
      )
      setPendingValues(null)
      onReported?.(created)
      onClose?.()
    } catch (err) {
      setPendingValues(null)
      if (err?.fieldErrors) {
        Object.entries(err.fieldErrors).forEach(([field, msg]) => {
          setError(field, { type: 'server', message: msg })
        })
      }
      if (err?.code === 'JOB_MACHINE_MISMATCH') {
        setError('job_id', {
          type: 'server',
          message: err.message || 'Selected job belongs to a different machine.',
        })
      }
      setServerError(err?.message || 'Unable to report breakdown.')
      toast.error(err?.message || 'Report failed', err?.code || 'Action failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <Modal
        open={open}
        onClose={() => !submitting && onClose?.()}
        title="Report Machine Breakdown"
        description="Reporting a breakdown immediately marks the machine unavailable for new allocations."
        footer={
          <>
            <Button variant="outline" size="sm" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button
              size="sm"
              variant="danger"
              type="submit"
              form="report-breakdown-form"
              loading={submitting}
              icon={<IconAlertTriangle className="h-4 w-4" />}
            >
              Review &amp; Report
            </Button>
          </>
        }
      >
        <form
          id="report-breakdown-form"
          onSubmit={handleSubmit(onValidate)}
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
              htmlFor="brk-machine"
              required
              error={errors.machine_id?.message}
            >
              <Select
                id="brk-machine"
                className="h-11"
                error={Boolean(errors.machine_id)}
                {...register('machine_id')}
              >
                <option value="">Select machine…</option>
                {machines.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.asset_code} — {m.name} ({m.status})
                  </option>
                ))}
              </Select>
            </FormField>
          )}

          <FormField
            label="Severity"
            htmlFor="brk-severity"
            required
            error={errors.severity?.message}
          >
            <Select id="brk-severity" className="h-11" {...register('severity')}>
              {BREAKDOWN_SEVERITY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </FormField>

          {jobs.length > 0 && (
            <FormField
              label="Related Job (optional)"
              htmlFor="brk-job"
              hint="Must belong to the selected machine."
              error={errors.job_id?.message}
            >
              <Select
                id="brk-job"
                className="h-11"
                error={Boolean(errors.job_id)}
                {...register('job_id')}
              >
                <option value="">Not linked to a job</option>
                {jobOptions.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.booking_code || j.id.slice(0, 8)} — {j.farmer_name || 'Field job'}
                  </option>
                ))}
              </Select>
            </FormField>
          )}

          <FormField
            label="Breakdown Description"
            htmlFor="brk-desc"
            required
            hint="Max 500 characters. Describe symptoms, leaks, noises, or location."
            error={errors.description?.message}
          >
            <Textarea
              id="brk-desc"
              rows={3}
              placeholder="e.g. Hydraulic system failure during operation near field gate"
              error={Boolean(errors.description)}
              {...register('description')}
            />
          </FormField>

          <div className="flex items-start gap-2 rounded-lg border border-status-danger-border bg-status-danger-bg/70 p-2.5 text-[11px] text-status-danger">
            <IconAlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Submitting this report immediately flips{' '}
              <strong>{selectedMachine?.name || 'the machine'}</strong> to{' '}
              <strong>breakdown</strong> status until resolved.
            </span>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingValues)}
        onClose={() => !submitting && setPendingValues(null)}
        onConfirm={handleConfirmReport}
        loading={submitting}
        variant="danger"
        title="Confirm Breakdown Report?"
        description={`Mark ${selectedMachine ? `${selectedMachine.name} (${selectedMachine.asset_code})` : 'this machine'} as unavailable (breakdown) with ${pendingValues?.severity || ''} severity?`}
        confirmLabel="Report Breakdown"
      />
    </>
  )
}
