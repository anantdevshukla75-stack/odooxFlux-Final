import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { bookingApi } from '../../services/bookingApi'
import { fleetApi } from '../../services/fleetApi'
import { farmerApi } from '../../services/farmerApi'
import { useAsync } from '../../hooks/useAsync'
import { useToast } from '../../context/ToastContext'
import { allocateSchema } from '../../utils/schemas'
import {
  formatAcres,
  formatTime,
  formatTimeRange,
  fromISTDateTimeLocal,
  toISTDateTimeLocal,
} from '../../utils/format'
import { PageTransition } from '../../animations'
import { PageHeader } from '../../components/common/PageHeader'
import { Card, CardBody, CardHeader } from '../../components/ui/Card'
import { Button, IconButton } from '../../components/ui/Button'
import { Badge, StatusBadge } from '../../components/ui/Badge'
import { DateTimeInput, FormField, Input, Select, Textarea } from '../../components/ui/Input'
import { FormGrid } from '../../components/ui/FormLayout'
import { Tabs } from '../../components/ui/Tabs'
import { TableContainer, TableHead, Td, Th, Tr } from '../../components/ui/Table'
import { EmptyState, ErrorState, LoadingRows } from '../../components/common/StateViews'
import { RescheduleDrawer } from './RescheduleDrawer'
import { SlotSuggestionsPanel } from './SlotSuggestionsPanel'
import {
  IconAlertCircle,
  IconAlertTriangle,
  IconCalendar,
  IconCheckCircle,
  IconChevronLeft,
  IconChevronRight,
  IconInfo,
  IconTractor,
  IconUserCheck,
} from '../../components/ui/Icons'

const TIMELINE_START_HOUR = 5
const TIMELINE_END_HOUR = 21
const TIMELINE_HOURS = Array.from(
  { length: TIMELINE_END_HOUR - TIMELINE_START_HOUR + 1 },
  (_, i) => TIMELINE_START_HOUR + i,
)
const TOTAL_TIMELINE_MINUTES = (TIMELINE_END_HOUR - TIMELINE_START_HOUR) * 60

function toISTDateKey(dateLike) {
  const d = new Date(dateLike)
  if (Number.isNaN(d.getTime())) return ''
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d)
}

function addDays(dateKey, delta) {
  const d = new Date(`${dateKey}T12:00:00+05:30`)
  d.setDate(d.getDate() + delta)
  return toISTDateKey(d)
}

function getISTHourMinutes(isoString) {
  const parts = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(isoString))
  const h = Number(parts.find((p) => p.type === 'hour')?.value || 0)
  const m = Number(parts.find((p) => p.type === 'minute')?.value || 0)
  return (h === 24 ? 0 : h) * 60 + m
}

function formatDayLabel(dateKey) {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  }).format(new Date(`${dateKey}T12:00:00+05:30`))
}

const ASSIGNMENT_TONE = {
  scheduled:
    'bg-status-info-bg border-status-info-border text-status-info hover:bg-[#dfeff7] dark:hover:bg-[#1d344b]',
  started: 'bg-forest-50 border-forest-500/40 text-forest-900 hover:bg-forest-100/80',
  completed: 'bg-surface-subtle border-border-subtle text-charcoal-muted hover:bg-sage-100/60',
}

export function SchedulePage() {
  const [searchParams] = useSearchParams()
  const preselectedBookingId = searchParams.get('booking_id') || ''
  const toast = useToast()

  const [viewMode, setViewMode] = useState('day') // 'day' | 'week'
  const [focusDate, setFocusDate] = useState(() => toISTDateKey(new Date()))
  const [activeAssignment, setActiveAssignment] = useState(null)

  const queue = useAsync(() => bookingApi.getQueue(), [])
  const services = useAsync(() => fleetApi.listServices(), [])
  const allMachines = useAsync(() => fleetApi.listMachines(), [])
  const villages = useAsync(() => farmerApi.listVillages(), [])

  const [serviceId, setServiceId] = useState('')
  const [conflictError, setConflictError] = useState(null)
  const [allocSuccess, setAllocSuccess] = useState(false)

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(allocateSchema),
    defaultValues: {
      booking_id: preselectedBookingId,
      start_local: '',
      end_local: '',
      buffer_before_minutes: 30,
      buffer_after_minutes: 30,
      machine_id: '',
      operator_id: '',
      notes: '',
    },
  })

  const selectedBookingId = watch('booking_id')
  const startLocal = watch('start_local')
  const endLocal = watch('end_local')
  const bufferBefore = watch('buffer_before_minutes')
  const bufferAfter = watch('buffer_after_minutes')
  const selectedMachineId = watch('machine_id')
  const selectedOperatorId = watch('operator_id')

  const selectedBooking = (queue.data || []).find((b) => b.id === selectedBookingId)

  useEffect(() => {
    if (!selectedBooking) return
    setServiceId(selectedBooking.rental_service_id)
    if (selectedBooking.requested_start_at) {
      setValue('start_local', toISTDateTimeLocal(selectedBooking.requested_start_at))
      setFocusDate(toISTDateKey(selectedBooking.requested_start_at))
    }
    if (selectedBooking.requested_end_at) {
      setValue('end_local', toISTDateTimeLocal(selectedBooking.requested_end_at))
    }
    setConflictError(null)
  }, [selectedBooking, setValue])

  const startIso = fromISTDateTimeLocal(startLocal)
  const endIso = fromISTDateTimeLocal(endLocal)
  const hasValidRange = Boolean(startIso && endIso && new Date(endIso) > new Date(startIso))

  const availability = useAsync(
    () =>
      bookingApi.getAvailability({
        service_id: serviceId || undefined,
        village_id: selectedBooking?.village_id || undefined,
        start_at: hasValidRange ? startIso : undefined,
        end_at: hasValidRange ? endIso : undefined,
        buffer_before_minutes: bufferBefore,
        buffer_after_minutes: bufferAfter,
      }),
    [
      serviceId,
      selectedBooking?.village_id,
      startIso,
      endIso,
      hasValidRange,
      bufferBefore,
      bufferAfter,
    ],
  )

  const weekDates = useMemo(() => {
    const base = new Date(`${focusDate}T12:00:00+05:30`)
    const day = base.getDay() // 0 = Sun
    const diffToMon = day === 0 ? -6 : 1 - day
    const startKey = addDays(focusDate, diffToMon)
    return Array.from({ length: 7 }, (_, i) => addDays(startKey, i))
  }, [focusDate])

  // Reserved blocks for the visible period (GET /assignments, window overlap).
  const assignmentsWindow = useMemo(() => {
    const startKey = viewMode === 'week' ? weekDates[0] : focusDate
    const endKey = viewMode === 'week' ? addDays(weekDates[6], 1) : addDays(focusDate, 1)
    return {
      from_at: `${startKey}T00:00:00+05:30`,
      to_at: `${endKey}T00:00:00+05:30`,
      limit: 100,
    }
  }, [viewMode, focusDate, weekDates])

  const assignments = useAsync(
    () => bookingApi.listAssignments(assignmentsWindow),
    [assignmentsWindow.from_at, assignmentsWindow.to_at],
  )

  const activeAssignments = assignments.data || []
  const timelineMachines = allMachines.data || []

  const refreshAll = () => {
    queue.refetch()
    availability.refetch()
    allMachines.refetch()
    assignments.refetch()
  }

  const onAllocate = async (values) => {
    setConflictError(null)
    try {
      const updated = await bookingApi.allocateBooking(values.booking_id, {
        machine_id: values.machine_id,
        operator_id: values.operator_id,
        start_at: fromISTDateTimeLocal(values.start_local),
        end_at: fromISTDateTimeLocal(values.end_local),
        buffer_before_minutes: values.buffer_before_minutes,
        buffer_after_minutes: values.buffer_after_minutes,
        notes: values.notes || null,
      })
      toast.success(
        `Allocated ${updated.assignment?.machine_name || 'machine'} & ${updated.assignment?.operator_name || 'operator'} to ${updated.booking_code}.`,
        'Slot reserved',
      )
      setAllocSuccess(true)
      window.setTimeout(() => setAllocSuccess(false), 2000)
      reset({
        booking_id: '',
        start_local: '',
        end_local: '',
        buffer_before_minutes: 30,
        buffer_after_minutes: 30,
        machine_id: '',
        operator_id: '',
        notes: '',
      })
      refreshAll()
    } catch (err) {
      setConflictError({
        code: err.code,
        message: err.message,
        conflicts: err.raw?.detail?.conflicts || null,
      })
      toast.error(err.message, 'Allocation rejected')
    }
  }

  return (
    <PageTransition>
      <PageHeader
        title="Schedule & Allocation"
        description="Backend-verified machine and operator availability, manual travel buffers, and conflict-checked allocation."
      />

      {/* Advisory Slot Suggestions (GET /availability/slots) */}
      <SlotSuggestionsPanel
        services={services.data || []}
        villages={villages.data || []}
        defaultDate={focusDate}
        defaultServiceId={serviceId}
        onSelectSlot={(slot) => {
          setServiceId(slot.service_id || '')
          setValue('start_local', toISTDateTimeLocal(slot.start_at))
          setValue('end_local', toISTDateTimeLocal(slot.end_at))
          setValue('buffer_before_minutes', slot.buffer_before_minutes ?? 0)
          setValue('buffer_after_minutes', slot.buffer_after_minutes ?? 0)
          setValue('machine_id', slot.machine_id)
          setValue('operator_id', slot.operator_id)
          setFocusDate(toISTDateKey(slot.start_at))
          setConflictError(null)
          toast.info(
            `Prefilled ${slot.machine_name} & ${slot.operator_name}. Review and submit to allocate.`,
            'Suggestion Loaded (Not Reserved)',
          )
        }}
      />

      {/* Timeline Board (Day / Week) */}
      <Card className="mb-6">
        <div className="flex flex-col gap-3 border-b border-border-subtle px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <IconButton
              label="Previous period"
              variant="outline"
              size="sm"
              onClick={() =>
                setFocusDate((d) => addDays(d, viewMode === 'week' ? -7 : -1))
              }
            >
              <IconChevronLeft className="h-4 w-4" />
            </IconButton>
            <Button
              variant="outline"
              size="xs"
              onClick={() => setFocusDate(toISTDateKey(new Date()))}
            >
              Today
            </Button>
            <IconButton
              label="Next period"
              variant="outline"
              size="sm"
              onClick={() =>
                setFocusDate((d) => addDays(d, viewMode === 'week' ? 7 : 1))
              }
            >
              <IconChevronRight className="h-4 w-4" />
            </IconButton>
            <span className="ml-2 font-display text-sm font-bold text-charcoal">
              {viewMode === 'day'
                ? formatDayLabel(focusDate)
                : `${formatDayLabel(weekDates[0])} – ${formatDayLabel(weekDates[6])}`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="hidden items-center gap-3 text-[11px] text-charcoal-subtle md:flex">
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-xs border border-status-info-border bg-status-info-bg" />
                Scheduled
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-xs border border-forest-500/40 bg-forest-50" />
                In progress
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-xs border border-amber-200 bg-amber-50 dark:border-amber-100" />
                Travel buffer
              </span>
            </div>
            <Tabs
              active={viewMode}
              onChange={setViewMode}
              items={[
                { value: 'day', label: 'Day Timeline' },
                { value: 'week', label: 'Week View' },
              ]}
            />
          </div>
        </div>

        {allMachines.loading || availability.loading || assignments.loading ? (
          <LoadingRows rows={4} />
        ) : viewMode === 'day' ? (
          <div className="overflow-x-auto">
            <div className="min-w-[820px]">
              {/* Hour header */}
              <div className="grid grid-cols-[170px_1fr] border-b border-border-subtle bg-canvas/60 text-[10px] font-semibold text-charcoal-subtle">
                <div className="px-4 py-2 uppercase">Machine (IST)</div>
                <div className="relative flex justify-between px-2 py-2">
                  {TIMELINE_HOURS.filter((h) => h % 2 === 1).map((h) => (
                    <span key={h} className="tabular-nums">
                      {String(h).padStart(2, '0')}:00
                    </span>
                  ))}
                </div>
              </div>

              {/* Machine rows */}
              <div className="divide-y divide-border-subtle/70">
                {timelineMachines.map((mac) => {
                  const isDown = ['maintenance', 'breakdown', 'inactive'].includes(mac.status)
                  const slots = activeAssignments.filter(
                    (a) => a.machine_id === mac.id && toISTDateKey(a.start_at) === focusDate,
                  )
                  return (
                    <div
                      key={mac.id}
                      className={`grid min-h-[58px] grid-cols-[170px_1fr] items-stretch ${isDown ? 'bg-status-danger-bg/35' : ''
                        }`}
                    >
                      <div className="flex flex-col justify-center border-r border-border-subtle/70 px-4 py-2">
                        <p className="truncate text-xs font-semibold text-charcoal">
                          {mac.name}
                        </p>
                        <div className="mt-0.5 flex items-center gap-1.5">
                          <span className="font-mono text-[10px] text-charcoal-subtle">
                            {mac.asset_code}
                          </span>
                          {isDown && <StatusBadge status={mac.status} dot={false} className="px-1.5 py-0 text-[10px]" />}
                        </div>
                      </div>

                      <div className="relative bg-[linear-gradient(to_right,rgba(227,224,216,0.45)_1px,transparent_1px)] bg-[length:12.5%_100%] dark:bg-[linear-gradient(to_right,rgba(52,68,58,0.55)_1px,transparent_1px)]">
                        {slots.map((slot) => {
                          const sMin = getISTHourMinutes(slot.start_at) - TIMELINE_START_HOUR * 60
                          const eMin = getISTHourMinutes(slot.end_at) - TIMELINE_START_HOUR * 60
                          const bufB = Number(slot.buffer_before_minutes || 0)
                          const bufA = Number(slot.buffer_after_minutes || 0)

                          const leftPct = Math.max(0, (sMin / TOTAL_TIMELINE_MINUTES) * 100)
                          const widthPct = Math.max(4, ((eMin - sMin) / TOTAL_TIMELINE_MINUTES) * 100)
                          const bufLeftPct = Math.max(
                            0,
                            ((sMin - bufB) / TOTAL_TIMELINE_MINUTES) * 100,
                          )
                          const bufWidthPct = Math.min(
                            100 - bufLeftPct,
                            ((eMin - sMin + bufB + bufA) / TOTAL_TIMELINE_MINUTES) * 100,
                          )

                          return (
                            <div key={slot.id}>
                              {/* Travel buffer wing */}
                              <div
                                aria-hidden="true"
                                style={{
                                  left: `${bufLeftPct}%`,
                                  width: `${bufWidthPct}%`,
                                }}
                                className="absolute top-2 bottom-2 rounded-md border border-dashed border-amber-300/80 bg-amber-50/70 dark:border-[#8C691F]/80"
                              />
                              {/* Booked slot */}
                              <button
                                type="button"
                                onClick={() => setActiveAssignment(slot)}
                                style={{
                                  left: `${leftPct}%`,
                                  width: `${widthPct}%`,
                                }}
                                title={`${slot.booking_code} — click to inspect or reschedule`}
                                className={`absolute top-2 bottom-2 z-10 flex cursor-pointer flex-col justify-center overflow-hidden rounded-md border px-2 text-left transition-colors ${ASSIGNMENT_TONE[slot.status] || ASSIGNMENT_TONE.scheduled
                                  }`}
                              >
                                <span className="truncate font-mono text-[10px] font-bold">
                                  {slot.booking_code}
                                </span>
                                <span className="truncate text-[10px]">
                                  {slot.operator_name} · {formatTime(slot.start_at)}
                                </span>
                              </button>
                            </div>
                          )
                        })}
                        {isDown && slots.length === 0 && (
                          <div className="flex h-full items-center px-3 text-[11px] font-medium text-status-danger">
                            Unavailable — {mac.status}
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        ) : (
          /* Week grid */
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left text-xs">
              <thead className="border-b border-border-subtle bg-canvas/60 text-[11px] text-charcoal-subtle">
                <tr>
                  <th className="w-40 px-4 py-2.5 font-semibold uppercase">Machine</th>
                  {weekDates.map((dk) => (
                    <th
                      key={dk}
                      className={`border-l border-border-subtle/70 px-2 py-2.5 text-center font-semibold ${dk === toISTDateKey(new Date()) ? 'bg-forest-50 text-forest-800' : ''
                        }`}
                    >
                      {formatDayLabel(dk)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle/70">
                {timelineMachines.map((mac) => (
                  <tr key={mac.id}>
                    <td className="px-4 py-3 align-top">
                      <p className="font-semibold text-charcoal">{mac.name}</p>
                      <p className="font-mono text-[10px] text-charcoal-subtle">
                        {mac.asset_code}
                      </p>
                    </td>
                    {weekDates.map((dk) => {
                      const daySlots = activeAssignments.filter(
                        (a) => a.machine_id === mac.id && toISTDateKey(a.start_at) === dk,
                      )
                      return (
                        <td
                          key={dk}
                          className="border-l border-border-subtle/70 p-1.5 align-top"
                        >
                          <div className="space-y-1">
                            {daySlots.map((slot) => (
                              <button
                                key={slot.id}
                                type="button"
                                onClick={() => setActiveAssignment(slot)}
                                className={`block w-full cursor-pointer rounded border px-1.5 py-1 text-left transition-colors ${ASSIGNMENT_TONE[slot.status] || ASSIGNMENT_TONE.scheduled
                                  }`}
                              >
                                <p className="truncate font-mono text-[10px] font-bold">
                                  {slot.booking_code}
                                </p>
                                <p className="truncate text-[10px]">
                                  {formatTime(slot.start_at)}
                                </p>
                              </button>
                            ))}
                          </div>
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Allocation Builder */}
        <Card className="lg:col-span-5">
          <CardHeader
            title="Allocate a Booking"
            description="No frontend-only availability logic — slots are checked by the backend."
          />
          <CardBody>
            <form onSubmit={handleSubmit(onAllocate)} noValidate className="space-y-4">
              <FormField
                label="Booking from queue"
                htmlFor="sch-bkg"
                required
                error={errors.booking_id?.message}
              >
                <Select
                  id="sch-bkg"
                  error={Boolean(errors.booking_id)}
                  {...register('booking_id')}
                >
                  <option value="">Select queued/confirmed booking…</option>
                  {(queue.data || []).map((b) => (
                    <option key={b.id} value={b.id}>
                      #{b.queue_position} · {b.booking_code} — {b.farmer_name} ({b.service_name})
                    </option>
                  ))}
                </Select>
              </FormField>

              {selectedBooking && (
                <div className="rounded-lg border border-sage-200 bg-sage-50 p-3 text-xs text-charcoal-muted">
                  <p className="font-semibold text-charcoal">
                    {selectedBooking.field_name} · {selectedBooking.village_name} (
                    {formatAcres(selectedBooking.area_acres_snapshot)})
                  </p>
                  <p className="mt-0.5">
                    Requested:{' '}
                    {formatTimeRange(
                      selectedBooking.requested_start_at,
                      selectedBooking.requested_end_at,
                    )}
                  </p>
                </div>
              )}

              <FormField label="Filter machines by service" htmlFor="sch-srv">
                <Select
                  id="sch-srv"
                  value={serviceId}
                  onChange={(e) => {
                    setServiceId(e.target.value)
                    setValue('machine_id', '')
                  }}
                >
                  <option value="">All services</option>
                  {(services.data || [])
                    .filter((s) => s.requires_machine)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                </Select>
              </FormField>

              <FormGrid>
                <FormField
                  label="Start time"
                  htmlFor="sch-start"
                  required
                  error={errors.start_local?.message}
                >
                  <DateTimeInput
                    id="sch-start"
                    error={Boolean(errors.start_local)}
                    {...register('start_local', { onChange: () => setConflictError(null) })}
                  />
                </FormField>
                <FormField
                  label="End time"
                  htmlFor="sch-end"
                  required
                  error={errors.end_local?.message}
                >
                  <DateTimeInput
                    id="sch-end"
                    error={Boolean(errors.end_local)}
                    {...register('end_local', { onChange: () => setConflictError(null) })}
                  />
                </FormField>
              </FormGrid>

              <FormGrid>
                <FormField
                  label="Buffer before"
                  htmlFor="sch-buf-b"
                  error={errors.buffer_before_minutes?.message}
                >
                  <Input
                    id="sch-buf-b"
                    type="number"
                    min="0"
                    step="5"
                    suffix="min"
                    {...register('buffer_before_minutes')}
                  />
                </FormField>
                <FormField
                  label="Buffer after"
                  htmlFor="sch-buf-a"
                  error={errors.buffer_after_minutes?.message}
                >
                  <Input
                    id="sch-buf-a"
                    type="number"
                    min="0"
                    step="5"
                    suffix="min"
                    {...register('buffer_after_minutes')}
                  />
                </FormField>
              </FormGrid>

              <FormField
                label="Machine"
                htmlFor="sch-mac"
                required
                error={errors.machine_id?.message}
              >
                <Select
                  id="sch-mac"
                  error={Boolean(errors.machine_id)}
                  {...register('machine_id', { onChange: () => setConflictError(null) })}
                >
                  <option value="">Select machine…</option>
                  {(availability.data?.machines || []).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.asset_code}) —{' '}
                      {m.is_available ? 'Available' : `Conflict: ${m.conflict_reason}`}
                    </option>
                  ))}
                </Select>
              </FormField>

              <FormField
                label="Operator"
                htmlFor="sch-op"
                required
                error={errors.operator_id?.message}
              >
                <Select
                  id="sch-op"
                  error={Boolean(errors.operator_id)}
                  {...register('operator_id', { onChange: () => setConflictError(null) })}
                >
                  <option value="">Select operator…</option>
                  {(availability.data?.operators || []).map((op) => (
                    <option key={op.id} value={op.id}>
                      {op.full_name} —{' '}
                      {op.is_available ? 'Available' : `Conflict: ${op.conflict_reason}`}
                    </option>
                  ))}
                </Select>
              </FormField>

              <FormField label="Dispatch note" htmlFor="sch-note">
                <Textarea
                  id="sch-note"
                  rows={2}
                  placeholder="Travel instructions, landmark, manual notes…"
                  {...register('notes')}
                />
              </FormField>

              {conflictError && (
                <div
                  role="alert"
                  className="space-y-2 rounded-lg border border-status-danger-border bg-status-danger-bg p-3 text-xs text-status-danger"
                >
                  <div className="flex items-start gap-2 font-semibold">
                    <IconAlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>Allocation Conflict ({conflictError.code})</span>
                  </div>
                  {conflictError.conflicts?.length ? (
                    <ul className="ml-6 list-disc space-y-1">
                      {conflictError.conflicts.map((item, idx) => (
                        <li key={idx}>
                          <strong className="uppercase">{item.type} conflict:</strong>{' '}
                          {item.message}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="ml-6">{conflictError.message}</p>
                  )}
                  <div className="ml-6 flex flex-wrap gap-2 pt-1">
                    {conflictError.conflicts?.some((c) => c.type === 'machine') && (
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() => setValue('machine_id', '')}
                      >
                        Choose another machine
                      </Button>
                    )}
                    {conflictError.conflicts?.some((c) => c.type === 'operator') && (
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() => setValue('operator_id', '')}
                      >
                        Choose another operator
                      </Button>
                    )}
                  </div>
                </div>
              )}

              <Button
                type="submit"
                fullWidth
                loading={isSubmitting}
                loadingText="Checking & reserving…"
                success={allocSuccess}
                successText="Slot Reserved"
                icon={<IconCalendar className="h-4 w-4" />}
              >
                Reserve Machine &amp; Operator
              </Button>

              <div className="flex items-start gap-2 rounded-lg border border-amber-100 bg-amber-50/70 p-2.5 text-[11px] text-amber-700">
                <IconInfo className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  <strong>Open decision OD-04:</strong> Compatibility currently maps one service
                  per machine. Joint tractor + implement reservation requires a backend schema
                  update before being claimed as supported.
                </span>
              </div>
            </form>
          </CardBody>
        </Card>

        {/* Availability Lists & Assignment Table */}
        <div className="space-y-6 lg:col-span-7">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Card>
              <CardHeader
                title="Machine Availability"
                description={
                  hasValidRange
                    ? 'From GET /availability with buffers'
                    : 'Current operational status'
                }
              />
              {availability.loading ? (
                <LoadingRows rows={3} />
              ) : availability.error ? (
                <div className="p-4">
                  <ErrorState error={availability.error} onRetry={availability.refetch} />
                </div>
              ) : (
                <ul className="divide-y divide-border-subtle/70">
                  {(availability.data?.machines || []).map((m) => {
                    const isSelected = selectedMachineId === m.id
                    return (
                      <li key={m.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setValue('machine_id', m.id)
                            setConflictError(null)
                          }}
                          className={`flex w-full cursor-pointer items-start justify-between gap-2 px-4 py-3 text-left transition-colors ${isSelected ? 'bg-forest-50' : 'hover:bg-canvas/70'
                            }`}
                        >
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 text-xs font-semibold text-charcoal">
                              <IconTractor className="h-3.5 w-3.5 text-forest-700" />
                              {m.name}
                              <span className="font-mono text-[10px] text-charcoal-subtle">
                                {m.asset_code}
                              </span>
                            </p>
                            {m.conflict_reason && (
                              <p className="mt-1 flex items-center gap-1 text-[11px] text-status-danger">
                                <IconAlertTriangle className="h-3 w-3 shrink-0" />
                                {m.conflict_reason}
                              </p>
                            )}
                          </div>
                          {m.is_available ? (
                            <Badge tone="forest" dot>
                              Free
                            </Badge>
                          ) : (
                            <Badge tone="danger" dot>
                              Conflict
                            </Badge>
                          )}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </Card>

            <Card>
              <CardHeader
                title="Operator Availability"
                description="Checked against off-duty & overlaps"
              />
              {availability.loading ? (
                <LoadingRows rows={3} />
              ) : (
                <ul className="divide-y divide-border-subtle/70">
                  {(availability.data?.operators || []).map((op) => {
                    const isSelected = selectedOperatorId === op.id
                    return (
                      <li key={op.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setValue('operator_id', op.id)
                            setConflictError(null)
                          }}
                          className={`flex w-full cursor-pointer items-start justify-between gap-2 px-4 py-3 text-left transition-colors ${isSelected ? 'bg-forest-50' : 'hover:bg-canvas/70'
                            }`}
                        >
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 text-xs font-semibold text-charcoal">
                              <IconUserCheck className="h-3.5 w-3.5 text-forest-700" />
                              {op.full_name}
                            </p>
                            {op.conflict_reason && (
                              <p className="mt-1 flex items-center gap-1 text-[11px] text-status-danger">
                                <IconAlertTriangle className="h-3 w-3 shrink-0" />
                                {op.conflict_reason}
                              </p>
                            )}
                          </div>
                          {op.is_available ? (
                            <Badge tone="forest" dot>
                              Free
                            </Badge>
                          ) : (
                            <Badge tone="danger" dot>
                              Busy
                            </Badge>
                          )}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </Card>
          </div>

          <Card>
            <CardHeader
              title="All Scheduled Assignments"
              description="Click any row or timeline block to inspect, reschedule, or release."
            />
            {assignments.loading ? (
              <LoadingRows rows={3} />
            ) : !activeAssignments.length ? (
              <EmptyState
                icon={IconCheckCircle}
                title="No assignments scheduled"
                className="py-8"
              />
            ) : (
              <TableContainer>
                <TableHead>
                  <tr>
                    <Th>Booking</Th>
                    <Th>Machine / Operator</Th>
                    <Th>Window (IST)</Th>
                    <Th>Status</Th>
                  </tr>
                </TableHead>
                <tbody>
                  {activeAssignments.map((a) => (
                    <Tr key={a.id} onClick={() => setActiveAssignment(a)}>
                      <Td>
                        <p className="font-mono text-xs font-semibold text-forest-900">
                          {a.booking_code}
                        </p>
                        <p className="text-xs text-charcoal-subtle">
                          {a.farmer_name} · {a.village_name}
                        </p>
                      </Td>
                      <Td>
                        <p className="text-xs font-semibold text-charcoal">
                          {a.machine_name} ({a.machine_asset_code})
                        </p>
                        <p className="text-[11px] text-charcoal-subtle">
                          {a.operator_name}
                        </p>
                      </Td>
                      <Td>
                        <p className="text-xs text-charcoal-muted">
                          {formatTimeRange(a.start_at, a.end_at)}
                        </p>
                        <p className="text-[10px] text-charcoal-subtle">
                          Buffer: {a.buffer_before_minutes}m / {a.buffer_after_minutes}m
                        </p>
                      </Td>
                      <Td>
                        <StatusBadge status={a.status} />
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </TableContainer>
            )}
          </Card>
        </div>
      </div>

      <RescheduleDrawer
        assignment={activeAssignment}
        onClose={() => setActiveAssignment(null)}
        onUpdated={refreshAll}
      />
    </PageTransition>
  )
}
