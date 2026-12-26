import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { jobApi } from '../../services/jobApi'
import { invoiceApi } from '../../services/invoiceApi'
import { useAsync } from '../../hooks/useAsync'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { CONFIRMATION_METHOD_OPTIONS } from '../../constants/domain'
import {
  formatAcres,
  formatDateTime,
  formatHours,
  formatINR,
} from '../../utils/format'
import { validateMeterRange } from '../../utils/validation'
import { PageTransition } from '../../animations'
import { PageHeader } from '../../components/common/PageHeader'
import { Card, CardBody, CardHeader } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Badge, StatusBadge } from '../../components/ui/Badge'
import { FormField, Input, Select, Textarea } from '../../components/ui/Input'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { ErrorState, PageLoader } from '../../components/common/StateViews'
import {
  IconCamera,
  IconCheckCircle,
  IconInfo,
  IconReceipt,
  IconUpload,
} from '../../components/ui/Icons'

export function JobDetailPage() {
  const { jobId } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const { hasRole } = useAuth()
  const isStaffBilling = hasRole('admin', 'manager')

  const detail = useAsync(() => jobApi.getJob(jobId), [jobId])

  const [form, setForm] = useState({
    start_meter_hours: '',
    end_meter_hours: '',
    actual_area_acres: '',
    non_billable_minutes: '0',
    operator_notes: '',
  })
  const [confirmMethod, setConfirmMethod] = useState('staff_assisted')
  const [confirmNote, setConfirmNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [showCompleteConfirm, setShowCompleteConfirm] = useState(false)

  useEffect(() => {
    if (!detail.data) return
    const j = detail.data
    setForm({
      start_meter_hours: j.start_meter_hours ?? '',
      end_meter_hours: j.end_meter_hours ?? '',
      actual_area_acres: j.actual_area_acres ?? '',
      non_billable_minutes: j.non_billable_minutes ?? 0,
      operator_notes: j.operator_notes || '',
    })
    if (j.farmer_confirmation_method) {
      setConfirmMethod(j.farmer_confirmation_method)
    }
  }, [detail.data])

  if (detail.loading) return <PageLoader label="Loading job record…" />
  if (detail.error) {
    return (
      <PageTransition>
        <PageHeader title="Job Execution" backTo="/jobs" backLabel="Back to Jobs" />
        <ErrorState error={detail.error} onRetry={detail.refetch} />
      </PageTransition>
    )
  }

  const job = detail.data
  const isCompleted = job.status === 'completed'
  const meterError = validateMeterRange(form.start_meter_hours, form.end_meter_hours)

  const handleSaveReadings = async (e) => {
    e.preventDefault()
    if (meterError) {
      toast.error(meterError)
      return
    }
    setSaving(true)
    try {
      const updated = await jobApi.updateExecution(job.id, {
        start_meter_hours:
          form.start_meter_hours === '' ? null : Number(form.start_meter_hours),
        end_meter_hours:
          form.end_meter_hours === '' ? null : Number(form.end_meter_hours),
        actual_area_acres:
          form.actual_area_acres === '' ? null : Number(form.actual_area_acres),
        non_billable_minutes: Number(form.non_billable_minutes) || 0,
        operator_notes: form.operator_notes,
      })
      detail.setData(updated)
      toast.success('Job execution readings saved.')
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const formData = new FormData()
    formData.append('file', file)
    setUploading(true)
    try {
      const updated = await jobApi.uploadCompletionPhoto(job.id, formData)
      detail.setData(updated)
      toast.success('Completion photo attached.')
    } catch (err) {
      toast.error(err.message)
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  const handleFarmerConfirm = async (confirmed) => {
    setSaving(true)
    try {
      const updated = await jobApi.confirmByFarmer(job.id, {
        confirmed,
        confirmation_method: confirmMethod,
        notes: confirmNote.trim() || null,
      })
      detail.setData(updated)
      setConfirmNote('')
      toast.success(
        confirmed ? 'Farmer confirmation recorded.' : 'Job flagged as disputed.',
      )
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  const handleCompleteJob = async () => {
    setSaving(true)
    try {
      const updated = await jobApi.completeJob(job.id, {})
      detail.setData(updated)
      setShowCompleteConfirm(false)
      toast.success(
        updated.status === 'completed'
          ? 'Job completed and ready for invoicing.'
          : 'Submitted — awaiting farmer confirmation.',
      )
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  const handleGenerateInvoice = async () => {
    setSaving(true)
    try {
      const inv = await invoiceApi.createInvoice({ job_id: job.id })
      toast.success(`Draft invoice ${inv.invoice_number} generated.`)
      navigate(`/invoices/${inv.id}`)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <PageTransition>
      <PageHeader
        title={`${job.booking_code} — Job Execution`}
        description={`${job.farmer_name} · ${job.service_name} · ${job.field_name} (${job.village_name})`}
        backTo="/jobs"
        backLabel="Back to Jobs"
        badge={<StatusBadge status={job.status} />}
        actions={
          <>
            {job.invoice_id && isStaffBilling && (
              <Link to={`/invoices/${job.invoice_id}`}>
                <Button variant="outline" size="sm">
                  <IconReceipt className="h-4 w-4" />
                  View {job.invoice_number}
                </Button>
              </Link>
            )}
            {isCompleted && !job.invoice_id && isStaffBilling && (
              <Button size="sm" loading={saving} onClick={handleGenerateInvoice}>
                <IconReceipt className="h-4 w-4" />
                Generate Invoice
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Readings form (mobile-first large controls) */}
        <div className="space-y-6 lg:col-span-7">
          <Card>
            <CardHeader
              title="Meter Readings & Area Completed"
              description={`Billed per ${job.billing_unit} · Agreed rate ${formatINR(job.agreed_rate)}/${job.billing_unit}`}
            />
            <CardBody>
              <form onSubmit={handleSaveReadings} className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField label="Start meter reading" htmlFor="job-start-m">
                    <Input
                      id="job-start-m"
                      type="number"
                      step="0.25"
                      min="0"
                      inputMode="decimal"
                      disabled={isCompleted}
                      value={form.start_meter_hours}
                      onChange={(e) =>
                        setForm({ ...form, start_meter_hours: e.target.value })
                      }
                      suffix="hrs"
                      className="h-11 text-base"
                    />
                  </FormField>

                  <FormField
                    label="End meter reading"
                    htmlFor="job-end-m"
                    error={meterError}
                  >
                    <Input
                      id="job-end-m"
                      type="number"
                      step="0.25"
                      min="0"
                      inputMode="decimal"
                      disabled={isCompleted}
                      value={form.end_meter_hours}
                      onChange={(e) =>
                        setForm({ ...form, end_meter_hours: e.target.value })
                      }
                      suffix="hrs"
                      className="h-11 text-base"
                    />
                  </FormField>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField
                    label="Actual area completed"
                    htmlFor="job-area"
                    hint={`Field registered: ${formatAcres(job.field_area_acres)}`}
                  >
                    <Input
                      id="job-area"
                      type="number"
                      step="0.05"
                      min="0"
                      inputMode="decimal"
                      disabled={isCompleted}
                      value={form.actual_area_acres}
                      onChange={(e) =>
                        setForm({ ...form, actual_area_acres: e.target.value })
                      }
                      suffix="acres"
                      className="h-11 text-base"
                    />
                  </FormField>

                  <FormField
                    label="Non-billable waiting time"
                    htmlFor="job-nonbill"
                    hint="e.g. wet-soil stuck time (recorded separately)"
                  >
                    <Input
                      id="job-nonbill"
                      type="number"
                      step="5"
                      min="0"
                      inputMode="numeric"
                      disabled={isCompleted}
                      value={form.non_billable_minutes}
                      onChange={(e) =>
                        setForm({ ...form, non_billable_minutes: e.target.value })
                      }
                      suffix="min"
                      className="h-11 text-base"
                    />
                  </FormField>
                </div>

                <FormField label="Operator field notes" htmlFor="job-notes">
                  <Textarea
                    id="job-notes"
                    rows={3}
                    disabled={isCompleted}
                    value={form.operator_notes}
                    onChange={(e) =>
                      setForm({ ...form, operator_notes: e.target.value })
                    }
                    placeholder="Explain any waiting/stuck time, soil conditions, or boundary notes…"
                  />
                </FormField>

                {!isCompleted && (
                  <div className="flex flex-wrap gap-3 pt-2">
                    <Button type="submit" variant="secondary" size="lg" loading={saving}>
                      Save Readings
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      size="lg"
                      onClick={() => setShowCompleteConfirm(true)}
                    >
                      <IconCheckCircle className="h-4.5 w-4.5" />
                      Complete Job
                    </Button>
                  </div>
                )}
              </form>
            </CardBody>
          </Card>

          {/* Photo Evidence */}
          <Card>
            <CardHeader
              title="Completion Photo Evidence"
              description="Temporary dev storage in mock mode — production requires agreed object storage (OD-03)."
            />
            <CardBody>
              {job.completion_photo_url ? (
                <div className="overflow-hidden rounded-xl border border-border-subtle">
                  <img
                    src={job.completion_photo_url}
                    alt="Job completion evidence"
                    className="max-h-72 w-full object-cover"
                  />
                </div>
              ) : job.completion_photo_key ? (
                <div className="flex items-center gap-3 rounded-lg border border-forest-100 bg-forest-50 p-3 text-xs text-forest-800">
                  <IconCamera className="h-4 w-4 shrink-0" />
                  <span className="truncate font-mono">{job.completion_photo_key}</span>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border-strong bg-canvas/50 px-4 py-7 text-center">
                  <IconCamera className="h-6 w-6 text-charcoal-subtle" />
                  <p className="mt-2 text-xs text-charcoal-muted">
                    No completion photo uploaded yet.
                  </p>
                </div>
              )}

              {!isCompleted && (
                <label className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border-subtle bg-surface px-4 py-2.5 text-sm font-medium text-charcoal transition-colors hover:bg-surface-subtle">
                  <IconUpload className="h-4 w-4" />
                  <span>{uploading ? 'Uploading…' : 'Upload Completion Photo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handlePhotoUpload}
                    disabled={uploading}
                    className="sr-only"
                  />
                </label>
              )}
            </CardBody>
          </Card>
        </div>

        {/* Right: Server-computed summary & Farmer confirmation */}
        <div className="space-y-6 lg:col-span-5">
          <Card>
            <CardHeader
              title="Backend Billable Summary"
              description="Calculated by server from recorded work & agreed rate"
            />
            <CardBody className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-charcoal-subtle">Machine</span>
                <span className="font-semibold text-charcoal">
                  {job.machine_name} ({job.machine_asset_code})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-charcoal-subtle">Operator</span>
                <span className="font-medium text-charcoal">{job.operator_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-charcoal-subtle">Start / End Meter</span>
                <span className="tabular-nums text-charcoal-muted">
                  {formatHours(job.start_meter_hours)} → {formatHours(job.end_meter_hours)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-charcoal-subtle">Billable Quantity</span>
                <span className="font-bold text-charcoal tabular-nums">
                  {job.billable_quantity != null
                    ? `${job.billable_quantity} ${job.billing_unit}(s)`
                    : 'Save readings first'}
                </span>
              </div>
              <div className="flex justify-between border-t border-border-subtle pt-3">
                <span className="font-semibold text-charcoal">Server Estimated Amount</span>
                <span className="font-display text-lg font-bold text-forest-800 tabular-nums">
                  {job.estimated_billable_amount != null
                    ? formatINR(job.estimated_billable_amount)
                    : '—'}
                </span>
              </div>
              <div className="flex items-start gap-2 rounded-lg bg-sage-50 p-2.5 text-[11px] text-charcoal-muted">
                <IconInfo className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest-700" />
                <span>
                  Authoritative total is locked on the invoice after job completion. No GST
                  is added.
                </span>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Farmer Confirmation"
              description="Record how the farmer verified completed work and readings"
            />
            <CardBody className="space-y-4">
              {job.farmer_confirmed ? (
                <div className="rounded-xl border border-forest-100 bg-forest-50 p-4 text-xs text-forest-900">
                  <div className="flex items-center gap-2 font-semibold">
                    <IconCheckCircle className="h-4 w-4 text-forest-700" />
                    Confirmed by farmer
                  </div>
                  <p className="mt-1 text-forest-800/80">
                    Method:{' '}
                    <span className="font-medium capitalize">
                      {(job.farmer_confirmation_method || 'staff_assisted').replace(/_/g, ' ')}
                    </span>
                  </p>
                  <p className="mt-0.5 text-forest-800/80">
                    Recorded: {formatDateTime(job.farmer_confirmed_at)}
                  </p>
                </div>
              ) : (
                <>
                  <Badge tone="amber" dot>
                    Confirmation pending
                  </Badge>
                  <FormField label="Confirmation method" htmlFor="confirm-method">
                    <Select
                      id="confirm-method"
                      value={confirmMethod}
                      onChange={(e) => setConfirmMethod(e.target.value)}
                    >
                      {CONFIRMATION_METHOD_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                  <FormField label="Verification note" htmlFor="confirm-note">
                    <Input
                      id="confirm-note"
                      value={confirmNote}
                      onChange={(e) => setConfirmNote(e.target.value)}
                      placeholder="e.g. Verified readings with Ramesh ji on site"
                    />
                  </FormField>
                  <div className="flex flex-wrap gap-2.5">
                    <Button
                      size="md"
                      loading={saving}
                      onClick={() => handleFarmerConfirm(true)}
                      className="flex-1"
                    >
                      Record Confirmation
                    </Button>
                    <Button
                      variant="dangerOutline"
                      size="md"
                      disabled={saving}
                      onClick={() => handleFarmerConfirm(false)}
                    >
                      Dispute
                    </Button>
                  </div>
                </>
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={showCompleteConfirm}
        onClose={() => setShowCompleteConfirm(false)}
        onConfirm={handleCompleteJob}
        loading={saving}
        variant="primary"
        title="Complete Job Execution?"
        description={
          job.farmer_confirmed
            ? 'The backend will calculate the final billable quantity and mark the booking completed.'
            : 'Farmer confirmation is not recorded yet. The job will move to awaiting_confirmation until confirmed.'
        }
        confirmLabel="Confirm & Complete"
      />
    </PageTransition>
  )
}
