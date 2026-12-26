import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { dieselApi } from '../../services/dieselApi'
import { fleetApi } from '../../services/fleetApi'
import { jobApi } from '../../services/jobApi'
import { useAsync } from '../../hooks/useAsync'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { dieselLogCreateSchema } from '../../utils/schemas'
import {
  formatDateTime,
  formatINR,
  fromISTDateTimeLocal,
  toISTDateTimeLocal,
} from '../../utils/format'
import { PageTransition } from '../../animations'
import { PageHeader } from '../../components/common/PageHeader'
import { Card, CardBody, CardHeader } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { FormField, Input, Select, Textarea } from '../../components/ui/Input'
import { FormGrid } from '../../components/ui/FormLayout'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { ErrorState, PageLoader } from '../../components/common/StateViews'
import {
  IconAlertCircle,
  IconCheckCircle,
  IconFuel,
  IconInfo,
  IconPlus,
} from '../../components/ui/Icons'

function nowISTLocal() {
  return toISTDateTimeLocal(new Date().toISOString())
}

export function DieselEntryPage() {
  const location = useLocation()
  const toast = useToast()
  const { hasRole } = useAuth()
  const canViewHistory = hasRole('admin', 'manager', 'mechanic')
  const prefillAppliedRef = useRef(false)

  const machines = useAsync(() => fleetApi.listMachines({ limit: 100 }), [])
  const jobs = useAsync(() => jobApi.listJobs({ limit: 100 }), [])

  const [pendingValues, setPendingValues] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [serverError, setServerError] = useState('')
  const [lastCreated, setLastCreated] = useState(null)

  const {
    register,
    handleSubmit,
    watch,
    reset,
    setValue,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(dieselLogCreateSchema),
    defaultValues: {
      machine_id: '',
      job_id: '',
      filled_local: nowISTLocal(),
      quantity_litres: '',
      cost_amount: '',
      odometer_or_meter_hours: '',
      notes: '',
    },
  })

  // Apply voice assistant prefill safely without auto-submitting
  useEffect(() => {
    if (prefillAppliedRef.current) return
    const prefill = location.state?.assistantPrefill
    if (!prefill) return
    prefillAppliedRef.current = true

    if (prefill.machine_id) setValue('machine_id', prefill.machine_id)
    if (prefill.quantity_litres != null) {
      setValue('quantity_litres', String(prefill.quantity_litres))
    }
    if (prefill.cost_amount != null) {
      setValue('cost_amount', String(prefill.cost_amount))
    }
    if (prefill.odometer_or_meter_hours != null) {
      setValue('odometer_or_meter_hours', String(prefill.odometer_or_meter_hours))
    }
    if (prefill.notes) setValue('notes', prefill.notes)
  }, [location.state, setValue])

  const selectedMachineId = watch('machine_id')
  const selectedMachine = (machines.data || []).find((m) => m.id === selectedMachineId)

  // Show jobs matching the selected machine first while letting backend validate strictly
  const jobOptions = useMemo(() => {
    const list = jobs.data || []
    if (!selectedMachineId) return list
    const matching = list.filter((j) => j.machine_id === selectedMachineId)
    return matching.length ? matching : list
  }, [jobs.data, selectedMachineId])

  const hasMatchingJobs = useMemo(() => {
    if (!selectedMachineId) return true
    return (jobs.data || []).some((j) => j.machine_id === selectedMachineId)
  }, [jobs.data, selectedMachineId])

  if (machines.loading) return <PageLoader label="Loading machines…" />
  if (machines.error) {
    return (
      <PageTransition>
        <PageHeader title="Log Diesel Refill" />
        <ErrorState error={machines.error} onRetry={machines.refetch} />
      </PageTransition>
    )
  }

  const onValidate = (values) => {
    setServerError('')
    setPendingValues(values)
  }

  const handleConfirmSubmit = async () => {
    if (!pendingValues) return
    setSubmitting(true)
    setServerError('')
    try {
      // recorded_by_user_id is set server-side from the JWT token
      const payload = {
        machine_id: pendingValues.machine_id,
        job_id: pendingValues.job_id || null,
        filled_at: fromISTDateTimeLocal(pendingValues.filled_local),
        quantity_litres: Number(pendingValues.quantity_litres),
        cost_amount: Number(pendingValues.cost_amount),
        odometer_or_meter_hours:
          pendingValues.odometer_or_meter_hours === '' ||
          pendingValues.odometer_or_meter_hours == null
            ? null
            : Number(pendingValues.odometer_or_meter_hours),
        notes: pendingValues.notes?.trim() || null,
      }
      const created = await dieselApi.createDieselLog(payload)
      setLastCreated({
        ...created,
        machine_label: selectedMachine
          ? `${selectedMachine.name} (${selectedMachine.asset_code})`
          : created.machine_id,
      })
      setPendingValues(null)
      toast.success(
        `Recorded ${created.quantity_litres} L (${formatINR(created.cost_amount)}) diesel refill.`,
        'Diesel Logged',
      )
    } catch (err) {
      setPendingValues(null)
      if (err?.fieldErrors) {
        Object.entries(err.fieldErrors).forEach(([field, msg]) => {
          const mapped = field === 'filled_at' ? 'filled_local' : field
          setError(mapped, { type: 'server', message: msg })
        })
      }
      if (err?.code === 'JOB_MACHINE_MISMATCH') {
        setError('job_id', {
          type: 'server',
          message: err.message || 'Selected job belongs to a different machine.',
        })
      }
      setServerError(err?.message || 'Unable to record diesel fill. Please verify your entries.')
      toast.error(err?.message || 'Entry failed', err?.code || 'Action failed')
    } finally {
      setSubmitting(false)
    }
  }

  const handleRecordAnother = () => {
    setLastCreated(null)
    setServerError('')
    reset({
      machine_id: '',
      job_id: '',
      filled_local: nowISTLocal(),
      quantity_litres: '',
      cost_amount: '',
      odometer_or_meter_hours: '',
      notes: '',
    })
  }

  return (
    <PageTransition>
      <div className="mx-auto max-w-2xl">
        <PageHeader
          title="Log Diesel Refill"
          description="Mobile-first fuel entry linked to a machine and optional field job."
          breadcrumbs={
            canViewHistory
              ? [{ label: 'Diesel Logs', to: '/diesel' }, { label: 'Log Diesel' }]
              : undefined
          }
          actions={
            canViewHistory && (
              <Link to="/diesel">
                <Button variant="outline" size="sm">
                  View History
                </Button>
              </Link>
            )
          }
        />

        {lastCreated ? (
          <Card className="p-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-forest-50 text-forest-800">
              <IconCheckCircle className="h-6 w-6" />
            </div>
            <h2 className="mt-3 font-display text-lg font-bold text-charcoal">
              Diesel Refill Recorded
            </h2>
            <p className="mt-1 text-sm text-charcoal-muted">
              {lastCreated.machine_label}
            </p>
            <dl className="mx-auto mt-4 max-w-xs space-y-2 rounded-xl border border-border-subtle bg-canvas p-4 text-left text-xs">
              <div className="flex justify-between">
                <dt className="text-charcoal-subtle">Quantity</dt>
                <dd className="font-semibold text-charcoal tabular-nums">
                  {lastCreated.quantity_litres} L
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-charcoal-subtle">Total Cost</dt>
                <dd className="font-semibold text-forest-800 tabular-nums">
                  {formatINR(lastCreated.cost_amount, { exact: true })}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-charcoal-subtle">Refilled At</dt>
                <dd className="text-charcoal">{formatDateTime(lastCreated.filled_at)}</dd>
              </div>
              {lastCreated.odometer_or_meter_hours != null && (
                <div className="flex justify-between">
                  <dt className="text-charcoal-subtle">Meter Reading</dt>
                  <dd className="tabular-nums text-charcoal">
                    {lastCreated.odometer_or_meter_hours} hrs
                  </dd>
                </div>
              )}
            </dl>
            <div className="mt-5 flex flex-col justify-center gap-2.5 sm:flex-row">
              <Button size="lg" onClick={handleRecordAnother} icon={<IconPlus className="h-4 w-4" />}>
                Record Another Fill
              </Button>
              {canViewHistory && (
                <Link to="/diesel">
                  <Button size="lg" variant="outline" className="w-full sm:w-auto">
                    Back to Diesel History
                  </Button>
                </Link>
              )}
            </div>
          </Card>
        ) : (
          <Card>
            <CardHeader
              title="Fuel Refill Details"
              description="Your staff account is recorded automatically from your sign-in session."
            />
            <CardBody>
              <form
                onSubmit={handleSubmit(onValidate)}
                noValidate
                className="space-y-4"
              >
                {serverError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-status-danger-border bg-status-danger-bg px-3.5 py-2.5 text-xs text-status-danger"
                  >
                    <IconAlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{serverError}</span>
                  </div>
                )}

                <FormField
                  label="Machine"
                  htmlFor="dl-machine"
                  required
                  error={errors.machine_id?.message}
                >
                  <Select
                    id="dl-machine"
                    className="h-11"
                    error={Boolean(errors.machine_id)}
                    {...register('machine_id')}
                  >
                    <option value="">Select machine…</option>
                    {(machines.data || []).map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.asset_code} — {m.name}
                      </option>
                    ))}
                  </Select>
                </FormField>

                <FormField
                  label="Associated Job (optional)"
                  htmlFor="dl-job"
                  hint={
                    selectedMachineId && !hasMatchingJobs
                      ? 'No jobs found for this machine yet — leave blank for depot refill.'
                      : 'Must belong to the selected machine.'
                  }
                  error={errors.job_id?.message}
                >
                  <Select
                    id="dl-job"
                    className="h-11"
                    error={Boolean(errors.job_id)}
                    {...register('job_id')}
                  >
                    <option value="">No specific job (general refill)</option>
                    {jobOptions.map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.booking_code || j.id.slice(0, 8)} — {j.farmer_name || 'Field job'} (
                        {j.machine_asset_code || j.machine_id.slice(0, 6)})
                      </option>
                    ))}
                  </Select>
                </FormField>

                <FormField
                  label="Date & Time of Refill (IST)"
                  htmlFor="dl-filled"
                  required
                  error={errors.filled_local?.message}
                >
                  <Input
                    id="dl-filled"
                    type="datetime-local"
                    suffix="IST"
                    className="h-11"
                    error={Boolean(errors.filled_local)}
                    {...register('filled_local')}
                  />
                </FormField>

                <FormGrid>
                  <FormField
                    label="Quantity (Litres)"
                    htmlFor="dl-litres"
                    required
                    error={errors.quantity_litres?.message}
                  >
                    <Input
                      id="dl-litres"
                      type="number"
                      min="0.01"
                      step="0.1"
                      inputMode="decimal"
                      suffix="L"
                      placeholder="35"
                      className="h-11"
                      error={Boolean(errors.quantity_litres)}
                      {...register('quantity_litres')}
                    />
                  </FormField>

                  <FormField
                    label="Total Diesel Cost (INR)"
                    htmlFor="dl-cost"
                    required
                    error={errors.cost_amount?.message}
                  >
                    <Input
                      id="dl-cost"
                      type="number"
                      min="0"
                      step="0.01"
                      inputMode="decimal"
                      prefix="₹"
                      placeholder="3500"
                      className="h-11"
                      error={Boolean(errors.cost_amount)}
                      {...register('cost_amount')}
                    />
                  </FormField>
                </FormGrid>

                <FormField
                  label="Meter / Odometer Reading (optional)"
                  htmlFor="dl-meter"
                  error={errors.odometer_or_meter_hours?.message}
                >
                  <Input
                    id="dl-meter"
                    type="number"
                    min="0"
                    step="0.1"
                    inputMode="decimal"
                    suffix="hrs"
                    placeholder={
                      selectedMachine?.current_meter_hours != null
                        ? `Current: ${selectedMachine.current_meter_hours}`
                        : 'e.g. 1250'
                    }
                    className="h-11"
                    error={Boolean(errors.odometer_or_meter_hours)}
                    {...register('odometer_or_meter_hours')}
                  />
                </FormField>

                <FormField label="Notes (optional)" htmlFor="dl-notes">
                  <Textarea
                    id="dl-notes"
                    rows={2}
                    placeholder="Pump name, receipt note, village…"
                    {...register('notes')}
                  />
                </FormField>

                <div className="flex items-start gap-2 rounded-lg border border-sage-200 bg-sage-50 p-3 text-[11px] text-charcoal-muted">
                  <IconInfo className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest-700" />
                  <span>
                    Verify the machine and litres before saving. Diesel entries feed directly into
                    machine running-cost summaries.
                  </span>
                </div>

                <Button
                  type="submit"
                  size="lg"
                  fullWidth
                  loading={submitting}
                  icon={<IconFuel className="h-4.5 w-4.5" />}
                  className="h-12"
                >
                  Review &amp; Save Diesel Entry
                </Button>
              </form>
            </CardBody>
          </Card>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(pendingValues)}
        onClose={() => !submitting && setPendingValues(null)}
        onConfirm={handleConfirmSubmit}
        loading={submitting}
        variant="primary"
        title="Confirm Diesel Entry?"
        description={
          pendingValues
            ? `Record ${pendingValues.quantity_litres} L costing ${formatINR(pendingValues.cost_amount)} for ${selectedMachine ? `${selectedMachine.name} (${selectedMachine.asset_code})` : 'selected machine'}?`
            : ''
        }
        confirmLabel="Save Diesel Entry"
      />
    </PageTransition>
  )
}
