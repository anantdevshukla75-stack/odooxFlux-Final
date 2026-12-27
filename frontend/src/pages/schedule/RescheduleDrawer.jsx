import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { bookingApi } from '../../services/bookingApi'
import { useToast } from '../../context/ToastContext'
import { rescheduleSchema } from '../../utils/schemas'
import {
  formatTimeRange,
  fromISTDateTimeLocal,
  toISTDateTimeLocal,
} from '../../utils/format'
import { Drawer } from '../../components/ui/Drawer'
import { Button } from '../../components/ui/Button'
import { StatusBadge } from '../../components/ui/Badge'
import { DateTimeInput, FormField, Input, Select } from '../../components/ui/Input'
import { FormGrid } from '../../components/ui/FormLayout'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { IconAlertCircle, IconArrowRight } from '../../components/ui/Icons'

/**
 * Slide-over drawer for inspecting, rescheduling, or releasing an existing assignment.
 * Uses react-hook-form + zod and POST /assignments/{assignment_id}/reschedule & /cancel.
 */
export function RescheduleDrawer({ assignment, onClose, onUpdated }) {
  const toast = useToast()
  const [conflict, setConflict] = useState(null)
  const [availability, setAvailability] = useState(null)
  const [checking, setChecking] = useState(false)
  const [releasing, setReleasing] = useState(false)
  const [showReleaseConfirm, setShowReleaseConfirm] = useState(false)

  const {
    register,
    handleSubmit,
    reset,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(rescheduleSchema),
    defaultValues: {
      machine_id: '',
      operator_id: '',
      start_local: '',
      end_local: '',
      buffer_before_minutes: 30,
      buffer_after_minutes: 30,
    },
  })

  useEffect(() => {
    if (!assignment) return
    reset({
      machine_id: assignment.machine_id || '',
      operator_id: assignment.operator_id || '',
      start_local: toISTDateTimeLocal(assignment.start_at),
      end_local: toISTDateTimeLocal(assignment.end_at),
      buffer_before_minutes: assignment.buffer_before_minutes ?? 30,
      buffer_after_minutes: assignment.buffer_after_minutes ?? 30,
    })
    setConflict(null)
    setAvailability(null)
  }, [assignment, reset])

  const canModify = assignment?.status === 'scheduled'

  const handleCheckAvailability = async () => {
    const vals = getValues()
    const startIso = fromISTDateTimeLocal(vals.start_local)
    const endIso = fromISTDateTimeLocal(vals.end_local)
    if (!startIso || !endIso || new Date(endIso) <= new Date(startIso)) {
      toast.error('Enter valid start and end times first.')
      return
    }
    setChecking(true)
    setConflict(null)
    try {
      const res = await bookingApi.getAvailability({
        start_at: startIso,
        end_at: endIso,
        buffer_before_minutes: vals.buffer_before_minutes,
        buffer_after_minutes: vals.buffer_after_minutes,
      })
      setAvailability(res)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setChecking(false)
    }
  }

  const onReschedule = async (values) => {
    if (!assignment) return
    setConflict(null)
    try {
      await bookingApi.rescheduleAssignment(assignment.id, {
        machine_id: values.machine_id || assignment.machine_id,
        operator_id: values.operator_id || assignment.operator_id,
        start_at: fromISTDateTimeLocal(values.start_local),
        end_at: fromISTDateTimeLocal(values.end_local),
        buffer_before_minutes: values.buffer_before_minutes,
        buffer_after_minutes: values.buffer_after_minutes,
      })
      toast.success(`Rescheduled ${assignment.booking_code}.`)
      onUpdated?.()
      onClose?.()
    } catch (err) {
      setConflict({
        code: err.code,
        message: err.message,
        items: err.raw?.detail?.conflicts || null,
      })
    }
  }

  const handleRelease = async (reason) => {
    if (!assignment) return
    setReleasing(true)
    try {
      await bookingApi.cancelAssignment(assignment.id, { reason })
      toast.success(`Released allocation for ${assignment.booking_code}.`)
      setShowReleaseConfirm(false)
      onUpdated?.()
      onClose?.()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setReleasing(false)
    }
  }

  return (
    <>
      <Drawer
        open={Boolean(assignment)}
        onClose={onClose}
        title={assignment ? `${assignment.booking_code} — Assignment` : 'Assignment'}
        description={
          assignment
            ? `${assignment.farmer_name || 'Farmer'} · ${assignment.village_name || 'Indore'}`
            : ''
        }
        size="md"
        footer={
          assignment && (
            <>
              {canModify && (
                <Button
                  variant="dangerOutline"
                  size="sm"
                  onClick={() => setShowReleaseConfirm(true)}
                  className="mr-auto"
                >
                  Release Slot
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={onClose}>
                Close
              </Button>
              {canModify && (
                <Button
                  size="sm"
                  type="submit"
                  form="reschedule-form"
                  loading={isSubmitting}
                >
                  Confirm Reschedule
                </Button>
              )}
            </>
          )
        }
      >
        {assignment && (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-2 rounded-xl border border-border-subtle bg-canvas/70 p-3.5 text-xs">
              <div>
                <p className="font-semibold text-charcoal">Current Scheduled Slot</p>
                <p className="mt-0.5 text-charcoal-muted">
                  {formatTimeRange(assignment.start_at, assignment.end_at)}
                </p>
                <p className="mt-0.5 text-[11px] text-charcoal-subtle">
                  Buffers: {assignment.buffer_before_minutes}m before /{' '}
                  {assignment.buffer_after_minutes}m after
                </p>
              </div>
              <StatusBadge status={assignment.status} />
            </div>

            <Link
              to={`/bookings/${assignment.booking_id}`}
              className="flex items-center justify-between rounded-lg border border-border-subtle px-3 py-2 text-xs font-medium text-forest-800 transition-colors hover:bg-forest-50"
            >
              <span>Open booking details</span>
              <IconArrowRight className="h-3.5 w-3.5" />
            </Link>

            {canModify ? (
              <form
                id="reschedule-form"
                onSubmit={handleSubmit(onReschedule)}
                noValidate
                className="space-y-4"
              >
                <FormGrid>
                  <FormField
                    label="New start time"
                    htmlFor="rs-start"
                    required
                    error={errors.start_local?.message}
                  >
                    <DateTimeInput
                      id="rs-start"
                      error={Boolean(errors.start_local)}
                      {...register('start_local', { onChange: () => setConflict(null) })}
                    />
                  </FormField>
                  <FormField
                    label="New end time"
                    htmlFor="rs-end"
                    required
                    error={errors.end_local?.message}
                  >
                    <DateTimeInput
                      id="rs-end"
                      error={Boolean(errors.end_local)}
                      {...register('end_local', { onChange: () => setConflict(null) })}
                    />
                  </FormField>
                </FormGrid>

                <FormGrid>
                  <FormField
                    label="Buffer before"
                    htmlFor="rs-buf-b"
                    error={errors.buffer_before_minutes?.message}
                  >
                    <Input
                      id="rs-buf-b"
                      type="number"
                      min="0"
                      step="5"
                      suffix="min"
                      {...register('buffer_before_minutes')}
                    />
                  </FormField>
                  <FormField
                    label="Buffer after"
                    htmlFor="rs-buf-a"
                    error={errors.buffer_after_minutes?.message}
                  >
                    <Input
                      id="rs-buf-a"
                      type="number"
                      min="0"
                      step="5"
                      suffix="min"
                      {...register('buffer_after_minutes')}
                    />
                  </FormField>
                </FormGrid>

                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="w-full"
                  loading={checking}
                  onClick={handleCheckAvailability}
                >
                  Check Backend Availability for New Window
                </Button>

                {availability && (
                  <FormGrid>
                    <FormField
                      label="Machine"
                      htmlFor="rs-mac"
                      error={errors.machine_id?.message}
                    >
                      <Select id="rs-mac" {...register('machine_id')}>
                        {(availability.machines || []).map((m) => (
                          <option key={m.machine_id} value={m.machine_id}>
                            {m.name} ({m.asset_code}) —{' '}
                            {m.available ? 'Free' : `Conflict${m.reason ? `: ${m.reason}` : ''}`}
                          </option>
                        ))}
                      </Select>
                    </FormField>
                    <FormField
                      label="Operator"
                      htmlFor="rs-op"
                      error={errors.operator_id?.message}
                    >
                      <Select id="rs-op" {...register('operator_id')}>
                        {(availability.operators || []).map((op) => (
                          <option key={op.operator_id} value={op.operator_id}>
                            {op.full_name} —{' '}
                            {op.available ? 'Free' : `Busy${op.reason ? `: ${op.reason}` : ''}`}
                          </option>
                        ))}
                      </Select>
                    </FormField>
                  </FormGrid>
                )}

                {conflict && (
                  <div
                    role="alert"
                    className="space-y-1.5 rounded-lg border border-status-danger-border bg-status-danger-bg p-3 text-xs text-status-danger"
                  >
                    <div className="flex items-start gap-2 font-semibold">
                      <IconAlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>
                        Reschedule Conflict {conflict.code ? `(${conflict.code})` : ''}
                      </span>
                    </div>
                    {conflict.items?.length ? (
                      <ul className="ml-6 list-disc space-y-0.5">
                        {conflict.items.map((item, idx) => (
                          <li key={idx}>
                            <strong className="uppercase">{item.type}:</strong>{' '}
                            {item.message}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="ml-6">{conflict.message}</p>
                    )}
                  </div>
                )}
              </form>
            ) : (
              <p className="rounded-lg border border-border-subtle bg-surface-subtle/60 p-3 text-xs text-charcoal-muted">
                This assignment is in <strong>{assignment.status}</strong> status and can no
                longer be rescheduled from the schedule board.
              </p>
            )}
          </div>
        )}
      </Drawer>

      <ConfirmDialog
        open={showReleaseConfirm}
        onClose={() => setShowReleaseConfirm(false)}
        onConfirm={handleRelease}
        loading={releasing}
        requireReason
        title="Release Allocation?"
        description="The machine and operator slot will be freed and the booking returned to confirmed status."
        confirmLabel="Release Slot"
      />
    </>
  )
}
