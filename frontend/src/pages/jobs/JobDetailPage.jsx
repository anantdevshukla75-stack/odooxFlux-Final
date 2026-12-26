import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { jobApi } from '../../services/jobApi'
import { invoiceApi } from '../../services/invoiceApi'
import { useAsync } from '../../hooks/useAsync'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { CONFIRMATION_METHOD_OPTIONS } from '../../constants/domain'
import { jobExecutionSchema } from '../../utils/schemas'
import {
  formatAcres,
  formatDateTime,
  formatHours,
  formatINR,
  formatTimeRange,
} from '../../utils/format'
import { PageTransition } from '../../animations'
import { PageHeader } from '../../components/common/PageHeader'
import { Card, CardBody, CardHeader } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Badge, StatusBadge } from '../../components/ui/Badge'
import { FormField, Input, Select, Textarea } from '../../components/ui/Input'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { ErrorState, PageLoader } from '../../components/common/StateViews'
import {
  IconAlertCircle,
  IconCamera,
  IconCheckCircle,
  IconInfo,
  IconPlayCircle,
  IconReceipt,
  IconUpload,
} from '../../components/ui/Icons'

const MAX_PHOTO_MB = 5
const ALLOWED_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']

function prefillAreaOrBlank(prefill) {
  return prefill?.area_acres != null ? String(prefill.area_acres) : ''
}

export function JobDetailPage() {
  const { jobId } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const toast = useToast()
  const { hasRole } = useAuth()
  const isStaffBilling = hasRole('admin', 'manager')
  const prefillAppliedRef = useRef(false)

  const detail = useAsync(() => jobApi.getJob(jobId), [jobId])

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(jobExecutionSchema),
    defaultValues: {
      start_meter_hours: '',
      end_meter_hours: '',
      actual_area_acres: '',
      non_billable_minutes: 0,
      operator_notes: '',
    },
  })

  const watchedValues = watch()
  const [confirmMethod, setConfirmMethod] = useState('staff_assisted')
  const [confirmNote, setConfirmNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [starting, setStarting] = useState(false)

  // Photo preview & upload progress state
  const [selectedFile, setSelectedFile] = useState(null)
  const [localPreviewUrl, setLocalPreviewUrl] = useState(null)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')

  const [showStartConfirm, setShowStartConfirm] = useState(false)
  const [showCompleteConfirm, setShowCompleteConfirm] = useState(false)

  useEffect(() => {
    if (!detail.data) return
    const j = detail.data
    reset({
      start_meter_hours: j.start_meter_hours ?? '',
      end_meter_hours: j.end_meter_hours ?? '',
      actual_area_acres: j.actual_area_acres ?? prefillAreaOrBlank(location.state?.assistantPrefill),
      non_billable_minutes: j.non_billable_minutes ?? 0,
      operator_notes: j.operator_notes || location.state?.assistantPrefill?.notes || '',
    })
    if (location.state?.assistantPrefill && !prefillAppliedRef.current) {
      prefillAppliedRef.current = true
      toast.info(
        'Voice completion notes prefilled. Verify actual meter readings before submitting.',
        'Draft Prefilled',
      )
    }
    if (j.farmer_confirmation_method) {
      setConfirmMethod(j.farmer_confirmation_method)
    }
  }, [detail.data, location.state, reset, toast])

  useEffect(() => {
    return () => {
      if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl)
    }
  }, [localPreviewUrl])

  if (detail.loading) return <PageLoader label="Loading job record…" />
  if (detail.error) {
    return (
      <PageTransition>
        <PageHeader
          title="Job Execution"
          breadcrumbs={[
            { label: 'Jobs', to: '/jobs' },
            { label: 'Details' },
          ]}
        />
        <ErrorState error={detail.error} onRetry={detail.refetch} />
      </PageTransition>
    )
  }

  const job = detail.data
  const isNotStarted = job.status === 'not_started'
  const isCompleted = job.status === 'completed'

  const handleStartJob = async () => {
    if (!job.assignment_id) {
      toast.error('Missing assignment reference for this job.')
      return
    }
    setStarting(true)
    try {
      const startVal = watchedValues.start_meter_hours
      const started = await jobApi.startJob(job.assignment_id, {
        start_meter_hours:
          startVal !== '' && startVal != null ? Number(startVal) : undefined,
      })
      setShowStartConfirm(false)
      toast.success('Job started. Record readings as you work.')
      navigate(`/jobs/${started.id}`, { replace: true })
    } catch (err) {
      toast.error(err.message)
    } finally {
      setStarting(false)
    }
  }

  const onSaveReadings = async (values) => {
    try {
      const updated = await jobApi.updateExecution(job.id, {
        start_meter_hours:
          values.start_meter_hours === '' || values.start_meter_hours == null
            ? null
            : Number(values.start_meter_hours),
        end_meter_hours:
          values.end_meter_hours === '' || values.end_meter_hours == null
            ? null
            : Number(values.end_meter_hours),
        actual_area_acres:
          values.actual_area_acres === '' || values.actual_area_acres == null
            ? null
            : Number(values.actual_area_acres),
        non_billable_minutes: Number(values.non_billable_minutes) || 0,
        operator_notes: values.operator_notes || '',
      })
      detail.setData(updated)
      toast.success('Job execution readings saved.')
    } catch (err) {
      toast.error(err.message)
    }
  }

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0]
    setUploadError('')
    if (!file) return
    if (!ALLOWED_PHOTO_TYPES.includes(file.type)) {
      setUploadError('Select a JPEG, PNG, or WebP photo.')
      return
    }
    if (file.size > MAX_PHOTO_MB * 1024 * 1024) {
      setUploadError(`Photo must be smaller than ${MAX_PHOTO_MB} MB.`)
      return
    }
    if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl)
    setSelectedFile(file)
    setLocalPreviewUrl(URL.createObjectURL(file))
    setUploadProgress(0)
    e.target.value = ''
  }

  const handleUploadPhoto = async () => {
    if (!selectedFile) return
    setUploading(true)
    setUploadError('')
    setUploadProgress(25)
    const timer = window.setInterval(() => {
      setUploadProgress((p) => (p < 85 ? p + 15 : p))
    }, 120)
    try {
      const formData = new FormData()
      formData.append('file', selectedFile)
      const updated = await jobApi.uploadCompletionPhoto(job.id, formData)
      setUploadProgress(100)
      detail.setData(updated)
      setSelectedFile(null)
      toast.success('Completion photo uploaded.')
    } catch (err) {
      setUploadProgress(0)
      setUploadError(err.message || 'Upload failed. Please retry.')
    } finally {
      window.clearInterval(timer)
      setUploading(false)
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

  const hasPhoto = Boolean(job.completion_photo_url || job.completion_photo_key)

  return (
    <PageTransition>
      <PageHeader
        title={job.booking_code}
        description={`${job.farmer_name} · ${job.service_name} · ${job.field_name} (${job.village_name})`}
        breadcrumbs={[
          { label: 'Jobs', to: '/jobs' },
          { label: job.booking_code },
        ]}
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

      {/* Job Brief (always visible on mobile top) */}
      <Card className="mb-6 p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-charcoal-subtle">Assigned Machine</p>
            <p className="mt-0.5 text-sm font-semibold text-charcoal">
              {job.machine_name} ({job.machine_asset_code})
            </p>
          </div>
          <div>
            <p className="text-charcoal-subtle">Scheduled Window</p>
            <p className="mt-0.5 font-medium text-charcoal">
              {formatTimeRange(job.scheduled_start_at, job.scheduled_end_at)}
            </p>
          </div>
          <div>
            <p className="text-charcoal-subtle">Registered Field Area</p>
            <p className="mt-0.5 font-semibold text-charcoal tabular-nums">
              {formatAcres(job.field_area_acres)}
            </p>
          </div>
          <div>
            <p className="text-charcoal-subtle">Started At</p>
            <p className="mt-0.5 font-medium text-charcoal">
              {job.started_at ? formatDateTime(job.started_at) : 'Not started yet'}
            </p>
          </div>
        </div>
        {job.booking_instructions && (
          <p className="mt-3 border-t border-border-subtle/70 pt-3 text-xs text-charcoal-muted">
            <strong>Instructions:</strong> {job.booking_instructions}
          </p>
        )}
      </Card>

      {/* Start Job CTA for assigned not_started jobs */}
      {isNotStarted ? (
        <Card className="p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-forest-50 text-forest-800">
            <IconPlayCircle className="h-6 w-6" />
          </div>
          <h2 className="mt-3 font-display text-lg font-bold text-charcoal">
            Ready to begin field work?
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-charcoal-muted">
            Verify the starting engine meter reading on {job.machine_name} before tapping
            Start Job.
          </p>
          <div className="mx-auto mt-5 max-w-xs">
            <FormField
              label="Start meter reading"
              htmlFor="start-init-meter"
              error={errors.start_meter_hours?.message}
            >
              <Input
                id="start-init-meter"
                type="number"
                step="0.25"
                min="0"
                inputMode="decimal"
                suffix="hrs"
                className="h-12 text-base"
                {...register('start_meter_hours')}
              />
            </FormField>
            <Button
              size="lg"
              loading={starting}
              onClick={() => setShowStartConfirm(true)}
              className="mt-4 h-12 w-full text-base"
            >
              <IconPlayCircle className="h-5 w-5" />
              Start Job
            </Button>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Readings & Photo Evidence */}
          <div className="space-y-6 lg:col-span-7">
            <Card>
              <CardHeader
                title="Meter Readings & Area Completed"
                description={`Billed per ${job.billing_unit} · Agreed rate ${formatINR(job.agreed_rate)}/${job.billing_unit}`}
              />
              <CardBody>
                <form onSubmit={handleSubmit(onSaveReadings)} noValidate className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <FormField
                      label="Start meter reading"
                      htmlFor="job-start-m"
                      error={errors.start_meter_hours?.message}
                    >
                      <Input
                        id="job-start-m"
                        type="number"
                        step="0.25"
                        min="0"
                        inputMode="decimal"
                        disabled={isCompleted}
                        suffix="hrs"
                        className="h-12 text-base"
                        {...register('start_meter_hours')}
                      />
                    </FormField>

                    <FormField
                      label="End meter reading"
                      htmlFor="job-end-m"
                      error={errors.end_meter_hours?.message}
                    >
                      <Input
                        id="job-end-m"
                        type="number"
                        step="0.25"
                        min="0"
                        inputMode="decimal"
                        disabled={isCompleted}
                        suffix="hrs"
                        error={Boolean(errors.end_meter_hours)}
                        className="h-12 text-base"
                        {...register('end_meter_hours')}
                      />
                    </FormField>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <FormField
                      label="Actual area completed"
                      htmlFor="job-area"
                      hint={`Registered plot: ${formatAcres(job.field_area_acres)}`}
                      error={errors.actual_area_acres?.message}
                    >
                      <Input
                        id="job-area"
                        type="number"
                        step="0.05"
                        min="0"
                        inputMode="decimal"
                        disabled={isCompleted}
                        suffix="acres"
                        className="h-12 text-base"
                        {...register('actual_area_acres')}
                      />
                    </FormField>

                    <FormField
                      label="Non-billable waiting time"
                      htmlFor="job-nonbill"
                      hint="Wet-soil stuck/waiting time (OD-09 approval policy applies)"
                      error={errors.non_billable_minutes?.message}
                    >
                      <Input
                        id="job-nonbill"
                        type="number"
                        step="5"
                        min="0"
                        inputMode="numeric"
                        disabled={isCompleted}
                        suffix="min"
                        className="h-12 text-base"
                        {...register('non_billable_minutes')}
                      />
                    </FormField>
                  </div>

                  <FormField label="Operator field notes" htmlFor="job-notes">
                    <Textarea
                      id="job-notes"
                      rows={3}
                      disabled={isCompleted}
                      placeholder="Explain wet-soil waits, field conditions, or boundary notes…"
                      {...register('operator_notes')}
                    />
                  </FormField>

                  {!isCompleted && (
                    <div className="flex flex-col gap-3 pt-2 sm:flex-row">
                      <Button
                        type="submit"
                        variant="secondary"
                        size="lg"
                        loading={isSubmitting}
                        loadingText="Saving…"
                        className="h-12 flex-1 text-base"
                      >
                        Save Readings
                      </Button>
                      <Button
                        type="button"
                        variant="primary"
                        size="lg"
                        onClick={() => setShowCompleteConfirm(true)}
                        className="h-12 flex-1 text-base"
                      >
                        <IconCheckCircle className="h-5 w-5" />
                        Complete Job
                      </Button>
                    </div>
                  )}
                </form>
              </CardBody>
            </Card>

            {/* Photo Evidence with preview & progress */}
            <Card>
              <CardHeader
                title="Completion Photo Evidence"
                description="JPEG, PNG, or WebP up to 5 MB."
              />
              <CardBody className="space-y-4">
                {localPreviewUrl || job.completion_photo_url ? (
                  <div className="overflow-hidden rounded-xl border border-border-subtle">
                    <img
                      src={localPreviewUrl || job.completion_photo_url}
                      alt="Job completion evidence preview"
                      className="max-h-72 w-full object-cover"
                    />
                  </div>
                ) : job.completion_photo_key ? (
                  <div className="flex items-center gap-3 rounded-lg border border-forest-100 bg-forest-50 p-3 text-xs text-forest-800">
                    <IconCamera className="h-4 w-4 shrink-0" />
                    <span className="truncate font-mono">{job.completion_photo_key}</span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border-strong bg-canvas/50 px-4 py-8 text-center">
                    <IconCamera className="h-7 w-7 text-charcoal-subtle" />
                    <p className="mt-2 text-xs text-charcoal-muted">
                      No completion photo attached yet.
                    </p>
                  </div>
                )}

                {uploadError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-status-danger-border bg-status-danger-bg px-3 py-2 text-xs text-status-danger"
                  >
                    <IconAlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{uploadError}</span>
                  </div>
                )}

                {uploading && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-medium text-charcoal-muted">
                      <span>Uploading photo…</span>
                      <span className="tabular-nums">{uploadProgress}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-sage-100">
                      <div
                        className="h-full rounded-full bg-forest-700 transition-all duration-150"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  </div>
                )}

                {!isCompleted && (
                  <div className="flex flex-col gap-2.5 sm:flex-row">
                    <label className="inline-flex h-12 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-border-subtle bg-surface px-4 text-sm font-medium text-charcoal transition-colors hover:bg-surface-subtle">
                      <IconCamera className="h-4.5 w-4.5" />
                      <span>{selectedFile ? 'Choose Different Photo' : 'Take / Select Photo'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        capture="environment"
                        onChange={handleFileSelect}
                        disabled={uploading}
                        className="sr-only"
                      />
                    </label>

                    {selectedFile && (
                      <Button
                        size="lg"
                        loading={uploading}
                        loadingText="Uploading…"
                        onClick={handleUploadPhoto}
                        icon={<IconUpload className="h-4.5 w-4.5" />}
                        className="h-12 flex-1"
                      >
                        Upload Evidence
                      </Button>
                    )}
                  </div>
                )}

                <p className="flex items-start gap-2 rounded-lg bg-amber-50/70 p-2.5 text-[11px] text-amber-700">
                  <IconInfo className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    Temporary storage in dev/mock mode — permanent production photo storage
                    depends on <strong>OD-03</strong> object storage setup.
                  </span>
                </p>
              </CardBody>
            </Card>
          </div>

          {/* Right: Server Summary & Farmer Confirmation */}
          <div className="space-y-6 lg:col-span-5">
            <Card>
              <CardHeader
                title="Backend Billable Summary"
                description="Calculated by server — frontend never computes invoice totals"
              />
              <CardBody className="space-y-3 text-sm">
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
                <p className="text-[11px] text-charcoal-subtle">
                  Final authoritative amount is locked on the invoice. No GST is added in MVP.
                </p>
              </CardBody>
            </Card>

            <Card>
              <CardHeader
                title="Farmer Confirmation"
                description="Staff-assisted confirmation workflow (no automatic SMS/WhatsApp)"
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
                    <FormField label="Confirmation notes" htmlFor="confirm-note">
                      <Input
                        id="confirm-note"
                        value={confirmNote}
                        onChange={(e) => setConfirmNote(e.target.value)}
                        placeholder="e.g. Verified readings on site with farmer"
                      />
                    </FormField>
                    <div className="flex flex-col gap-2.5 sm:flex-row">
                      <Button
                        size="lg"
                        loading={saving}
                        onClick={() => handleFarmerConfirm(true)}
                        className="h-12 flex-1"
                      >
                        Confirm Work
                      </Button>
                      <Button
                        variant="dangerOutline"
                        size="lg"
                        disabled={saving}
                        onClick={() => handleFarmerConfirm(false)}
                        className="h-12"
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
      )}

      {/* Start Job Confirmation */}
      <ConfirmDialog
        open={showStartConfirm}
        onClose={() => setShowStartConfirm(false)}
        onConfirm={handleStartJob}
        loading={starting}
        variant="primary"
        title="Start Job Execution?"
        description={`Start ${job.booking_code} on ${job.machine_name} with start meter ${watchedValues.start_meter_hours || 0} hrs.`}
        confirmLabel="Start Job"
      />

      {/* Complete Job Checklist Dialog */}
      <ConfirmDialog
        open={showCompleteConfirm}
        onClose={() => setShowCompleteConfirm(false)}
        onConfirm={handleCompleteJob}
        loading={saving}
        variant="primary"
        title="Submit Job Completion?"
        description={`Summary — Meter: ${watchedValues.start_meter_hours || '—'} → ${watchedValues.end_meter_hours || '—'} hrs · Area: ${watchedValues.actual_area_acres || '—'} ac · Photo: ${hasPhoto ? 'Attached' : 'Missing'} · Confirmation: ${job.farmer_confirmed ? 'Recorded' : 'Pending (status will be awaiting_confirmation)'}.`}
        confirmLabel="Confirm & Complete"
      />
    </PageTransition>
  )
}
