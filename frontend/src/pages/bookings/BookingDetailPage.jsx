import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { bookingApi } from '../../services/bookingApi'
import { jobApi } from '../../services/jobApi'
import { useAsync } from '../../hooks/useAsync'
import { useToast } from '../../context/ToastContext'
import { CROP_SUGGESTIONS, REQUEST_SOURCE_LABELS } from '../../constants/domain'
import { editBookingSchema } from '../../utils/schemas'
import {
  formatAcres,
  formatDateTime,
  formatINR,
  formatTimeRange,
  fromISTDateTimeLocal,
  toISTDateTimeLocal,
} from '../../utils/format'
import { PageTransition } from '../../animations'
import { PageHeader } from '../../components/common/PageHeader'
import { Card, CardBody, CardHeader } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { StatusBadge } from '../../components/ui/Badge'
import { DateTimeInput, FormField, Input, Select, Textarea } from '../../components/ui/Input'
import { FormGrid } from '../../components/ui/FormLayout'
import { Modal } from '../../components/ui/Modal'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { ErrorState, PageLoader } from '../../components/common/StateViews'
import {
  IconCalendar,
  IconCheckCircle,
  IconEdit,
  IconPlayCircle,
  IconReceipt,
  IconTractor,
  IconUserCheck,
} from '../../components/ui/Icons'

const LIFECYCLE_STEPS = [
  { key: 'queued', label: 'Queued' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'allocated', label: 'Allocated' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'completed', label: 'Completed' },
]

function stepIndex(status) {
  if (status === 'requested') return 0
  return LIFECYCLE_STEPS.findIndex((s) => s.key === status)
}

export function BookingDetailPage() {
  const { bookingId } = useParams()
  const navigate = useNavigate()
  const toast = useToast()

  const detail = useAsync(() => bookingApi.getBooking(bookingId), [bookingId])

  const [showConfirmModal, setShowConfirmModal] = useState(false)
  const [showEditModal, setShowEditModal] = useState(false)
  const [editServerError, setEditServerError] = useState('')
  const [cancelAction, setCancelAction] = useState(null) // 'cancel' | 'reject' | 'cancel_assignment'
  const [actionLoading, setActionLoading] = useState(false)

  const editForm = useForm({
    resolver: zodResolver(editBookingSchema),
    defaultValues: {
      crop: 'other',
      requested_quantity: '',
      requested_start: '',
      requested_end: '',
      notes: '',
    },
  })

  if (detail.loading) return <PageLoader label="Loading booking…" />
  if (detail.error) {
    return (
      <PageTransition>
        <PageHeader
          title="Booking Detail"
          breadcrumbs={[
            { label: 'Bookings', to: '/bookings' },
            { label: 'Details' },
          ]}
        />
        <ErrorState error={detail.error} onRetry={detail.refetch} />
      </PageTransition>
    )
  }

  const b = detail.data
  const activeStep = stepIndex(b.status)
  const isTerminal = ['cancelled', 'rejected'].includes(b.status)
  const canEdit = !['completed', 'cancelled', 'rejected'].includes(b.status)

  const openEditModal = () => {
    editForm.reset({
      crop: b.crop || 'other',
      requested_quantity: b.requested_quantity ?? '',
      requested_start: toISTDateTimeLocal(b.requested_start_at),
      requested_end: toISTDateTimeLocal(b.requested_end_at),
      notes: b.notes || '',
    })
    setEditServerError('')
    setShowEditModal(true)
  }

  const onSaveEdit = async (values) => {
    setEditServerError('')
    try {
      await bookingApi.updateBooking(b.id, {
        crop: values.crop,
        requested_quantity:
          values.requested_quantity !== '' ? Number(values.requested_quantity) : undefined,
        requested_start_at: fromISTDateTimeLocal(values.requested_start),
        requested_end_at: fromISTDateTimeLocal(values.requested_end),
        notes: values.notes || null,
      })
      toast.success('Booking details updated.')
      setShowEditModal(false)
      detail.refetch()
    } catch (err) {
      setEditServerError(err.message)
    }
  }

  const handleConfirmBooking = async () => {
    setActionLoading(true)
    try {
      await bookingApi.confirmBooking(b.id, {})
      toast.success('Booking confirmed at the current service rate.')
      setShowConfirmModal(false)
      detail.refetch()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setActionLoading(false)
    }
  }

  const handleReasonConfirm = async (reason) => {
    setActionLoading(true)
    try {
      if (cancelAction === 'cancel') {
        await bookingApi.cancelBooking(b.id, { reason })
        toast.success('Booking cancelled.')
      } else if (cancelAction === 'reject') {
        await bookingApi.rejectBooking(b.id, { reason })
        toast.success('Booking rejected.')
      } else if (cancelAction === 'cancel_assignment' && b.assignment) {
        await bookingApi.cancelAssignment(b.assignment.id, { reason })
        toast.success('Allocation released back to confirmed queue.')
      }
      setCancelAction(null)
      detail.refetch()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setActionLoading(false)
    }
  }

  const handleStartJob = async () => {
    if (!b.assignment) return
    setActionLoading(true)
    try {
      const job = await jobApi.startJob(b.assignment.id, {})
      toast.success('Job execution started.')
      navigate(`/jobs/${job.id}`)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setActionLoading(false)
    }
  }

  return (
    <PageTransition>
      <PageHeader
        title={b.booking_code}
        description={`${b.farmer_name} · ${b.service_name} · Created ${formatDateTime(b.created_at)}`}
        breadcrumbs={[
          { label: 'Bookings', to: '/bookings' },
          { label: b.booking_code },
        ]}
        badge={<StatusBadge status={b.status} />}
        actions={
          <>
            {canEdit && (
              <Button variant="outline" size="sm" onClick={openEditModal}>
                <IconEdit className="h-3.5 w-3.5" />
                Edit Details
              </Button>
            )}

            {['requested', 'queued'].includes(b.status) && (
              <>
                <Button size="sm" onClick={() => setShowConfirmModal(true)}>
                  <IconCheckCircle className="h-4 w-4" />
                  Confirm Booking
                </Button>
                <Button
                  variant="dangerOutline"
                  size="sm"
                  onClick={() => setCancelAction('reject')}
                >
                  Reject
                </Button>
              </>
            )}

            {['queued', 'confirmed'].includes(b.status) && (
              <Link to={`/schedule?booking_id=${b.id}`}>
                <Button
                  variant={b.status === 'confirmed' ? 'primary' : 'outline'}
                  size="sm"
                >
                  <IconCalendar className="h-4 w-4" />
                  Allocate on Schedule
                </Button>
              </Link>
            )}

            {b.status === 'allocated' && b.assignment && !b.job_id && (
              <Button size="sm" loading={actionLoading} onClick={handleStartJob}>
                <IconPlayCircle className="h-4 w-4" />
                Start Job
              </Button>
            )}

            {b.job_id && (
              <Link to={`/jobs/${b.job_id}`}>
                <Button variant="secondary" size="sm">
                  <IconPlayCircle className="h-4 w-4" />
                  Open Job Execution
                </Button>
              </Link>
            )}

            {b.invoice_id && (
              <Link to={`/invoices/${b.invoice_id}`}>
                <Button variant="outline" size="sm">
                  <IconReceipt className="h-4 w-4" />
                  {b.invoice_number}
                </Button>
              </Link>
            )}

            {canEdit && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setCancelAction('cancel')}
                className="text-status-danger hover:bg-status-danger-bg"
              >
                Cancel Booking
              </Button>
            )}
          </>
        }
      />

      {/* Lifecycle progress bar */}
      {!isTerminal && (
        <Card className="mb-6 p-5">
          <ol className="flex flex-wrap items-center justify-between gap-3">
            {LIFECYCLE_STEPS.map((step, idx) => {
              const done = idx < activeStep
              const current = idx === activeStep
              return (
                <li
                  key={step.key}
                  className="flex min-w-[100px] flex-1 items-center gap-2.5"
                >
                  <span
                    className={
                      done
                        ? 'flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-forest-800 text-xs font-bold text-white dark:text-[#071A11]'
                        : current
                          ? 'flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-500 text-xs font-bold text-white ring-4 ring-amber-100 dark:text-[#1F1502]'
                          : 'flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sage-100 text-xs font-semibold text-charcoal-subtle'
                    }
                  >
                    {idx + 1}
                  </span>
                  <span
                    className={
                      done || current
                        ? 'text-xs font-semibold text-charcoal'
                        : 'text-xs text-charcoal-subtle'
                    }
                  >
                    {step.label}
                  </span>
                </li>
              )
            })}
          </ol>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <Card>
            <CardHeader title="Booking Information" />
            <CardBody>
              <dl className="grid grid-cols-1 gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-charcoal-subtle">Farmer</dt>
                  <dd className="mt-0.5 font-semibold text-charcoal">
                    <Link
                      to={`/farmers/${b.farmer_id}`}
                      className="text-forest-800 hover:underline"
                    >
                      {b.farmer_name}
                    </Link>
                    <span className="ml-2 font-mono text-xs font-normal text-charcoal-subtle">
                      {b.farmer_phone}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-charcoal-subtle">Field &amp; Village</dt>
                  <dd className="mt-0.5 font-medium text-charcoal">
                    {b.field_name} · {b.village_name} ({formatAcres(b.area_acres_snapshot)})
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-charcoal-subtle">Rental Service</dt>
                  <dd className="mt-0.5 font-semibold text-charcoal">{b.service_name}</dd>
                </div>
                <div>
                  <dt className="text-xs text-charcoal-subtle">Service Rate</dt>
                  <dd className="mt-0.5 font-semibold text-charcoal tabular-nums">
                    {b.agreed_rate
                      ? `${formatINR(b.agreed_rate)} / ${b.billing_unit} (snapshotted)`
                      : `${formatINR(b.base_rate)} / ${b.billing_unit} (base rate)`}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-charcoal-subtle">Crop</dt>
                  <dd className="mt-0.5 capitalize text-charcoal">{b.crop}</dd>
                </div>
                <div>
                  <dt className="text-xs text-charcoal-subtle">Request Source</dt>
                  <dd className="mt-0.5 text-charcoal">
                    {REQUEST_SOURCE_LABELS[b.request_source] || b.request_source}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-charcoal-subtle">Requested Window</dt>
                  <dd className="mt-0.5 text-charcoal">
                    {formatTimeRange(b.requested_start_at, b.requested_end_at)}
                  </dd>
                </div>
                {b.notes && (
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-charcoal-subtle">Notes / Activity Log</dt>
                    <dd className="mt-1 whitespace-pre-line rounded-lg border border-border-subtle bg-canvas/60 p-3 text-xs leading-relaxed text-charcoal-muted">
                      {b.notes}
                    </dd>
                  </div>
                )}
              </dl>
            </CardBody>
          </Card>

          {Array.isArray(b.history) && b.history.length > 0 && (
            <Card>
              <CardHeader title="Activity History" />
              <ul className="divide-y divide-border-subtle/70">
                {b.history.map((evt, idx) => (
                  <li key={evt.id || idx} className="px-5 py-3 text-xs">
                    <p className="font-semibold text-charcoal">{evt.action}</p>
                    <p className="mt-0.5 text-charcoal-subtle">
                      {evt.reason ? `${evt.reason} · ` : ''}
                      {formatDateTime(evt.created_at)}
                    </p>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <div className="space-y-6 lg:col-span-4">
          <Card>
            <CardHeader title="Queue Position" />
            <CardBody className="space-y-2.5">
              {b.queue_position ? (
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 font-display text-xl font-bold text-amber-700 ring-1 ring-amber-100 tabular-nums">
                    #{b.queue_position}
                  </div>
                  <p className="text-xs leading-relaxed text-charcoal-muted">
                    Backend FIFO order by creation time. Frontend never alters queue priority.
                  </p>
                </div>
              ) : (
                <p className="text-xs text-charcoal-subtle">
                  Not currently in the waiting queue ({b.status.replace(/_/g, ' ')}).
                </p>
              )}
              {b.priority_override_reason && (
                <div className="rounded-lg border border-amber-100 bg-amber-50/70 p-2.5 text-xs text-amber-700">
                  <strong>Priority override reason:</strong> {b.priority_override_reason}
                </div>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Machine & Operator Allocation" />
            <CardBody>
              {b.assignment ? (
                <div className="space-y-3 text-xs">
                  <div className="flex items-center gap-2.5">
                    <IconTractor className="h-4 w-4 text-forest-700" />
                    <div>
                      <p className="font-semibold text-charcoal">
                        {b.assignment.machine_name} ({b.assignment.machine_asset_code})
                      </p>
                      <p className="text-charcoal-subtle">Assigned machine</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <IconUserCheck className="h-4 w-4 text-forest-700" />
                    <div>
                      <p className="font-semibold text-charcoal">
                        {b.assignment.operator_name}
                      </p>
                      <p className="text-charcoal-subtle">Assigned operator</p>
                    </div>
                  </div>
                  <div className="rounded-lg bg-canvas p-2.5 text-charcoal-muted">
                    <p className="font-medium text-charcoal">
                      {formatTimeRange(b.assignment.start_at, b.assignment.end_at)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-charcoal-subtle">
                      Travel buffer: {b.assignment.buffer_before_minutes}m before /{' '}
                      {b.assignment.buffer_after_minutes}m after
                    </p>
                  </div>
                  {b.assignment.status === 'scheduled' && (
                    <Button
                      variant="outline"
                      size="xs"
                      className="w-full"
                      onClick={() => setCancelAction('cancel_assignment')}
                    >
                      Release Allocation
                    </Button>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-charcoal-subtle">
                    No machine or operator allocated yet.
                  </p>
                  {['queued', 'confirmed'].includes(b.status) && (
                    <Link to={`/schedule?booking_id=${b.id}`} className="block">
                      <Button variant="secondary" size="sm" className="w-full">
                        <IconCalendar className="h-4 w-4" />
                        Check Availability &amp; Allocate
                      </Button>
                    </Link>
                  )}
                </div>
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      {/* Confirm Booking Dialog */}
      <ConfirmDialog
        open={showConfirmModal}
        onClose={() => setShowConfirmModal(false)}
        onConfirm={handleConfirmBooking}
        loading={actionLoading}
        variant="primary"
        title="Confirm Booking?"
        description={`Confirming ${b.booking_code} locks the current service rate (${formatINR(b.base_rate)}/${b.billing_unit}) on the booking for future billing.`}
        confirmLabel="Confirm Booking"
      />

      {/* Edit Booking Details Modal */}
      <Modal
        open={showEditModal}
        onClose={() => setShowEditModal(false)}
        title="Edit Booking Details"
        description="Update requested window, crop, quantity, or staff notes."
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setShowEditModal(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              type="submit"
              form="edit-booking-form"
              loading={editForm.formState.isSubmitting}
            >
              Save Changes
            </Button>
          </>
        }
      >
        <form
          id="edit-booking-form"
          onSubmit={editForm.handleSubmit(onSaveEdit)}
          noValidate
          className="space-y-4"
        >
          {editServerError && (
            <p className="rounded-lg border border-status-danger-border bg-status-danger-bg px-3 py-2 text-xs text-status-danger">
              {editServerError}
            </p>
          )}
          <FormGrid>
            <FormField label="Crop" htmlFor="eb-crop">
              <Select id="eb-crop" {...editForm.register('crop')}>
                {CROP_SUGGESTIONS.map((c) => (
                  <option key={c} value={c} className="capitalize">
                    {c.charAt(0).toUpperCase() + c.slice(1)}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField
              label={`Requested quantity (${b.billing_unit})`}
              htmlFor="eb-qty"
              error={editForm.formState.errors.requested_quantity?.message}
            >
              <Input
                id="eb-qty"
                type="number"
                step="0.25"
                min="0.25"
                suffix={b.billing_unit}
                error={Boolean(editForm.formState.errors.requested_quantity)}
                {...editForm.register('requested_quantity')}
              />
            </FormField>
          </FormGrid>

          <FormGrid>
            <FormField label="Requested start" htmlFor="eb-start">
              <DateTimeInput id="eb-start" {...editForm.register('requested_start')} />
            </FormField>
            <FormField
              label="Requested end"
              htmlFor="eb-end"
              error={editForm.formState.errors.requested_end?.message}
            >
              <DateTimeInput
                id="eb-end"
                error={Boolean(editForm.formState.errors.requested_end)}
                {...editForm.register('requested_end')}
              />
            </FormField>
          </FormGrid>

          <FormField label="Notes" htmlFor="eb-notes">
            <Textarea id="eb-notes" rows={3} {...editForm.register('notes')} />
          </FormField>
        </form>
      </Modal>

      {/* Cancel / Reject / Release Dialog */}
      <ConfirmDialog
        open={Boolean(cancelAction)}
        onClose={() => setCancelAction(null)}
        onConfirm={handleReasonConfirm}
        loading={actionLoading}
        requireReason
        title={
          cancelAction === 'reject'
            ? 'Reject Booking Request'
            : cancelAction === 'cancel_assignment'
              ? 'Release Machine & Operator'
              : 'Cancel Booking'
        }
        description={
          cancelAction === 'cancel_assignment'
            ? 'The booking returns to confirmed status and the machine/operator window becomes available.'
            : 'A written reason is required and will be appended to the booking notes.'
        }
        confirmLabel={
          cancelAction === 'reject'
            ? 'Reject Booking'
            : cancelAction === 'cancel_assignment'
              ? 'Release Slot'
              : 'Cancel Booking'
        }
      />
    </PageTransition>
  )
}
