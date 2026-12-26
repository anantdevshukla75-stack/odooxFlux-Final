import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { bookingApi } from '../../services/bookingApi'
import { fleetApi } from '../../services/fleetApi'
import { useAsync } from '../../hooks/useAsync'
import { useToast } from '../../context/ToastContext'
import {
  formatAcres,
  formatTimeRange,
  fromISTDateTimeLocal,
  toISTDateTimeLocal,
} from '../../utils/format'
import { validateDateRange } from '../../utils/validation'
import { PageTransition } from '../../animations'
import { PageHeader } from '../../components/common/PageHeader'
import { Card, CardBody, CardHeader } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Badge, StatusBadge } from '../../components/ui/Badge'
import { FormField, Input, Select, Textarea } from '../../components/ui/Input'
import { TableContainer, TableHead, Td, Th, Tr } from '../../components/ui/Table'
import { EmptyState, ErrorState, LoadingRows } from '../../components/common/StateViews'
import {
  IconAlertCircle,
  IconAlertTriangle,
  IconCalendar,
  IconCheckCircle,
  IconTractor,
  IconUserCheck,
} from '../../components/ui/Icons'

export function SchedulePage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const preselectedBookingId = searchParams.get('booking_id') || ''
  const toast = useToast()

  const queue = useAsync(() => bookingApi.getQueue(), [])
  const services = useAsync(() => fleetApi.listServices(), [])

  const [selectedBookingId, setSelectedBookingId] = useState(preselectedBookingId)
  const [serviceId, setServiceId] = useState('')
  const [startLocal, setStartLocal] = useState('')
  const [endLocal, setEndLocal] = useState('')
  const [bufferBefore, setBufferBefore] = useState('30')
  const [bufferAfter, setBufferAfter] = useState('30')
  const [selectedMachineId, setSelectedMachineId] = useState('')
  const [selectedOperatorId, setSelectedOperatorId] = useState('')
  const [notes, setNotes] = useState('')
  const [conflictError, setConflictError] = useState(null)
  const [allocating, setAllocating] = useState(false)

  const selectedBooking = (queue.data || []).find((b) => b.id === selectedBookingId)

  // Prefill window & service when selecting a queued booking
  useEffect(() => {
    if (!selectedBooking) return
    setServiceId(selectedBooking.rental_service_id)
    if (selectedBooking.requested_start_at) {
      setStartLocal(toISTDateTimeLocal(selectedBooking.requested_start_at))
    }
    if (selectedBooking.requested_end_at) {
      setEndLocal(toISTDateTimeLocal(selectedBooking.requested_end_at))
    }
    setConflictError(null)
  }, [selectedBooking])

  const startIso = fromISTDateTimeLocal(startLocal)
  const endIso = fromISTDateTimeLocal(endLocal)
  const dateErr = validateDateRange(startIso, endIso)

  const availability = useAsync(
    () =>
      bookingApi.getAvailability({
        service_id: serviceId || undefined,
        start_at: !dateErr && startIso ? startIso : undefined,
        end_at: !dateErr && endIso ? endIso : undefined,
        buffer_before_minutes: bufferBefore,
        buffer_after_minutes: bufferAfter,
      }),
    [serviceId, startIso, endIso, dateErr, bufferBefore, bufferAfter],
  )

  const handleAllocate = async (e) => {
    e.preventDefault()
    setConflictError(null)

    if (!selectedBookingId) {
      toast.error('Select a queued or confirmed booking to allocate.')
      return
    }
    if (!startIso || !endIso || dateErr) {
      toast.error(dateErr || 'Specify valid start and end times in IST.')
      return
    }
    if (!selectedMachineId || !selectedOperatorId) {
      toast.error('Select both a machine and an operator.')
      return
    }

    setAllocating(true)
    try {
      const updated = await bookingApi.allocateBooking(selectedBookingId, {
        machine_id: selectedMachineId,
        operator_id: selectedOperatorId,
        start_at: startIso,
        end_at: endIso,
        buffer_before_minutes: Number(bufferBefore) || 0,
        buffer_after_minutes: Number(bufferAfter) || 0,
        notes: notes.trim() || null,
      })
      toast.success(
        `Allocated ${updated.assignment?.machine_name || 'machine'} & ${updated.assignment?.operator_name || 'operator'} to ${updated.booking_code}.`,
        'Slot reserved',
      )
      setSelectedBookingId('')
      setSelectedMachineId('')
      setSelectedOperatorId('')
      setNotes('')
      queue.refetch()
      availability.refetch()
    } catch (err) {
      setConflictError({
        code: err.code,
        message: err.message,
      })
      toast.error(err.message, 'Allocation rejected')
    } finally {
      setAllocating(false)
    }
  }

  return (
    <PageTransition>
      <PageHeader
        title="Schedule & Allocation"
        description="Check compatible machines, operator availability, and manual travel buffers. Overlapping reservations are blocked by the backend."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Allocation Builder */}
        <Card className="lg:col-span-5">
          <CardHeader
            title="Allocate a Booking"
            description="No automatic GPS routing — enter travel buffer minutes manually."
          />
          <CardBody>
            <form onSubmit={handleAllocate} className="space-y-4">
              <FormField label="Booking from queue" htmlFor="sch-bkg" required>
                <Select
                  id="sch-bkg"
                  value={selectedBookingId}
                  onChange={(e) => setSelectedBookingId(e.target.value)}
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
                    setSelectedMachineId('')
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

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField label="Start time (IST)" htmlFor="sch-start" required>
                  <Input
                    id="sch-start"
                    type="datetime-local"
                    value={startLocal}
                    onChange={(e) => {
                      setStartLocal(e.target.value)
                      setConflictError(null)
                    }}
                  />
                </FormField>
                <FormField
                  label="End time (IST)"
                  htmlFor="sch-end"
                  required
                  error={dateErr}
                >
                  <Input
                    id="sch-end"
                    type="datetime-local"
                    value={endLocal}
                    onChange={(e) => {
                      setEndLocal(e.target.value)
                      setConflictError(null)
                    }}
                  />
                </FormField>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <FormField label="Buffer before" htmlFor="sch-buf-b">
                  <Input
                    id="sch-buf-b"
                    type="number"
                    min="0"
                    step="5"
                    value={bufferBefore}
                    onChange={(e) => setBufferBefore(e.target.value)}
                    suffix="min"
                  />
                </FormField>
                <FormField label="Buffer after" htmlFor="sch-buf-a">
                  <Input
                    id="sch-buf-a"
                    type="number"
                    min="0"
                    step="5"
                    value={bufferAfter}
                    onChange={(e) => setBufferAfter(e.target.value)}
                    suffix="min"
                  />
                </FormField>
              </div>

              <FormField label="Machine" htmlFor="sch-mac" required>
                <Select
                  id="sch-mac"
                  value={selectedMachineId}
                  onChange={(e) => {
                    setSelectedMachineId(e.target.value)
                    setConflictError(null)
                  }}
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

              <FormField label="Operator" htmlFor="sch-op" required>
                <Select
                  id="sch-op"
                  value={selectedOperatorId}
                  onChange={(e) => {
                    setSelectedOperatorId(e.target.value)
                    setConflictError(null)
                  }}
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
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Travel instructions, landmark, implement setup…"
                />
              </FormField>

              {conflictError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-status-danger-border bg-status-danger-bg p-3 text-xs text-status-danger"
                >
                  <IconAlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-semibold">
                      Allocation Conflict ({conflictError.code})
                    </p>
                    <p className="mt-0.5">{conflictError.message}</p>
                  </div>
                </div>
              )}

              <Button type="submit" className="w-full" loading={allocating}>
                <IconCalendar className="h-4 w-4" />
                Reserve Machine &amp; Operator
              </Button>
            </form>
          </CardBody>
        </Card>

        {/* Availability Board */}
        <div className="space-y-6 lg:col-span-7">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Card>
              <CardHeader
                title="Machine Availability"
                description={
                  startIso && endIso && !dateErr
                    ? 'For selected window + buffers'
                    : 'Current status snapshot'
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
                            setSelectedMachineId(m.id)
                            setConflictError(null)
                          }}
                          className={`flex w-full cursor-pointer items-start justify-between gap-2 px-4 py-3 text-left transition-colors ${
                            isSelected ? 'bg-forest-50' : 'hover:bg-canvas/70'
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
                            setSelectedOperatorId(op.id)
                            setConflictError(null)
                          }}
                          className={`flex w-full cursor-pointer items-start justify-between gap-2 px-4 py-3 text-left transition-colors ${
                            isSelected ? 'bg-forest-50' : 'hover:bg-canvas/70'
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
              title="Scheduled Assignments"
              description="All reserved, active, and completed slots including travel buffers"
            />
            {availability.loading ? (
              <LoadingRows rows={3} />
            ) : !availability.data?.active_assignments?.length ? (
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
                  {availability.data.active_assignments.map((a) => (
                    <Tr
                      key={a.id}
                      onClick={() => navigate(`/bookings/${a.booking_id}`)}
                    >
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
    </PageTransition>
  )
}
