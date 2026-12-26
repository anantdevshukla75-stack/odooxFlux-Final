import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { farmerApi } from '../../services/farmerApi'
import { fleetApi } from '../../services/fleetApi'
import { bookingApi } from '../../services/bookingApi'
import { useAsync } from '../../hooks/useAsync'
import { useToast } from '../../context/ToastContext'
import {
  CROP_SUGGESTIONS,
  REQUEST_SOURCE_OPTIONS,
} from '../../constants/domain'
import { fromISTDateTimeLocal, formatAcres, formatINR } from '../../utils/format'
import { isPositiveNumber, validateDateRange } from '../../utils/validation'
import { PageTransition } from '../../animations'
import { PageHeader } from '../../components/common/PageHeader'
import { Card, CardBody, CardHeader } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { FormField, Input, Select, Textarea } from '../../components/ui/Input'
import { IconInfo } from '../../components/ui/Icons'

export function NewBookingPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const preselectedFarmerId = searchParams.get('farmer_id') || ''
  const toast = useToast()

  const farmers = useAsync(() => farmerApi.listFarmers({ limit: 100 }), [])
  const services = useAsync(() => fleetApi.listServices(), [])

  const [form, setForm] = useState({
    farmer_id: preselectedFarmerId,
    field_id: '',
    rental_service_id: '',
    request_source: 'call',
    crop: 'wheat',
    requested_start: '',
    requested_end: '',
    requested_quantity: '',
    group_name: '',
    notes: '',
  })
  const [fields, setFields] = useState([])
  const [fieldsLoading, setFieldsLoading] = useState(false)
  const [errors, setErrors] = useState({})
  const [submitting, setSubmitting] = useState(false)

  // Load fields whenever farmer changes
  useEffect(() => {
    let active = true
    async function loadFields() {
      if (!form.farmer_id) {
        setFields([])
        return
      }
      setFieldsLoading(true)
      try {
        const list = await farmerApi.listFarmerFields(form.farmer_id)
        if (!active) return
        setFields(list)
        setForm((prev) => ({
          ...prev,
          field_id: list.some((f) => f.id === prev.field_id)
            ? prev.field_id
            : list[0]?.id || '',
          requested_quantity:
            prev.requested_quantity || (list[0] ? String(list[0].area_acres) : ''),
        }))
      } catch {
        if (active) setFields([])
      } finally {
        if (active) setFieldsLoading(false)
      }
    }
    loadFields()
    return () => {
      active = false
    }
  }, [form.farmer_id])

  // Select default rental service (active machine services)
  useEffect(() => {
    if (!form.rental_service_id && services.data?.length) {
      const first = services.data.find((s) => s.requires_machine) || services.data[0]
      setForm((prev) => ({ ...prev, rental_service_id: first.id }))
    }
  }, [services.data, form.rental_service_id])

  const selectedField = fields.find((f) => f.id === form.field_id)
  const selectedService = (services.data || []).find((s) => s.id === form.rental_service_id)

  const handleSubmit = async (e) => {
    e.preventDefault()
    const errs = {}
    if (!form.farmer_id) errs.farmer_id = 'Select a farmer.'
    if (!form.field_id) errs.field_id = 'Select a field (add one on the farmer profile if needed).'
    if (!form.rental_service_id) errs.rental_service_id = 'Select a rental service.'
    if (!form.crop.trim()) errs.crop = 'Enter the crop.'
    if (form.requested_quantity && !isPositiveNumber(form.requested_quantity)) {
      errs.requested_quantity = 'Requested quantity must be positive.'
    }
    const startIso = fromISTDateTimeLocal(form.requested_start)
    const endIso = fromISTDateTimeLocal(form.requested_end)
    const dateErr = validateDateRange(startIso, endIso)
    if (dateErr) errs.requested_end = dateErr

    if (Object.keys(errs).length > 0) {
      setErrors(errs)
      return
    }
    setErrors({})
    setSubmitting(true)
    try {
      const created = await bookingApi.createBooking({
        farmer_id: form.farmer_id,
        field_id: form.field_id,
        rental_service_id: form.rental_service_id,
        request_source: form.request_source,
        crop: form.crop.trim().toLowerCase(),
        requested_start_at: startIso,
        requested_end_at: endIso,
        requested_quantity: form.requested_quantity
          ? Number(form.requested_quantity)
          : selectedField?.area_acres ?? 1,
        area_acres_snapshot: selectedField?.area_acres ?? null,
        group_name: form.group_name.trim() || null,
        notes: form.notes.trim() || null,
      })
      toast.success(
        `Added to queue as ${created.booking_code} (position #${created.queue_position ?? '—'}).`,
        'Booking created',
      )
      navigate(`/bookings/${created.id}`)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <PageTransition>
      <PageHeader
        title="New Booking Request"
        description="Log a farmer enquiry from a phone call, missed call, WhatsApp voice note, walk-in, or farmer group."
        backTo="/bookings"
        backLabel="Back to Booking Queue"
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <CardHeader title="Booking Details" description="Times are interpreted in Asia/Kolkata (IST)." />
          <CardBody>
            <form id="new-booking-form" onSubmit={handleSubmit} className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField label="Farmer" htmlFor="bk-farmer" required error={errors.farmer_id}>
                  <Select
                    id="bk-farmer"
                    value={form.farmer_id}
                    onChange={(e) =>
                      setForm({ ...form, farmer_id: e.target.value, field_id: '' })
                    }
                  >
                    <option value="">Select farmer…</option>
                    {(farmers.data || []).map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.full_name} ({f.phone}) — {f.village_name}
                      </option>
                    ))}
                  </Select>
                </FormField>

                <FormField
                  label="Field (in acres)"
                  htmlFor="bk-field"
                  required
                  error={errors.field_id}
                  hint={
                    form.farmer_id && !fieldsLoading && fields.length === 0 ? (
                      <span>
                        No fields saved yet.{' '}
                        <Link
                          to={`/farmers/${form.farmer_id}`}
                          className="font-semibold text-forest-700 underline"
                        >
                          Add a field first
                        </Link>
                        .
                      </span>
                    ) : null
                  }
                >
                  <Select
                    id="bk-field"
                    value={form.field_id}
                    disabled={!form.farmer_id || fieldsLoading}
                    onChange={(e) => {
                      const nextField = fields.find((f) => f.id === e.target.value)
                      setForm({
                        ...form,
                        field_id: e.target.value,
                        requested_quantity: nextField
                          ? String(nextField.area_acres)
                          : form.requested_quantity,
                      })
                    }}
                  >
                    <option value="">
                      {!form.farmer_id
                        ? 'Select farmer first'
                        : fieldsLoading
                          ? 'Loading fields…'
                          : 'Select field…'}
                    </option>
                    {fields.map((fld) => (
                      <option key={fld.id} value={fld.id}>
                        {fld.name} — {formatAcres(fld.area_acres)} ({fld.village_name})
                      </option>
                    ))}
                  </Select>
                </FormField>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField
                  label="Rental service"
                  htmlFor="bk-service"
                  required
                  error={errors.rental_service_id}
                >
                  <Select
                    id="bk-service"
                    value={form.rental_service_id}
                    onChange={(e) =>
                      setForm({ ...form, rental_service_id: e.target.value })
                    }
                  >
                    {(services.data || [])
                      .filter((s) => s.requires_machine)
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({formatINR(s.base_rate)}/{s.billing_unit})
                        </option>
                      ))}
                  </Select>
                </FormField>

                <FormField
                  label="Enquiry source"
                  htmlFor="bk-source"
                  hint="Manual staff record for calls or WhatsApp notes."
                >
                  <Select
                    id="bk-source"
                    value={form.request_source}
                    onChange={(e) =>
                      setForm({ ...form, request_source: e.target.value })
                    }
                  >
                    {REQUEST_SOURCE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </Select>
                </FormField>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField label="Crop" htmlFor="bk-crop" required error={errors.crop}>
                  <Select
                    id="bk-crop"
                    value={form.crop}
                    onChange={(e) => setForm({ ...form, crop: e.target.value })}
                  >
                    {CROP_SUGGESTIONS.map((c) => (
                      <option key={c} value={c} className="capitalize">
                        {c.charAt(0).toUpperCase() + c.slice(1)}
                      </option>
                    ))}
                  </Select>
                </FormField>

                <FormField
                  label={`Requested quantity (${selectedService?.billing_unit || 'unit'})`}
                  htmlFor="bk-qty"
                  error={errors.requested_quantity}
                >
                  <Input
                    id="bk-qty"
                    type="number"
                    step="0.25"
                    min="0.25"
                    value={form.requested_quantity}
                    onChange={(e) =>
                      setForm({ ...form, requested_quantity: e.target.value })
                    }
                    suffix={selectedService?.billing_unit || 'unit'}
                  />
                </FormField>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField label="Requested start (IST)" htmlFor="bk-start">
                  <Input
                    id="bk-start"
                    type="datetime-local"
                    value={form.requested_start}
                    onChange={(e) =>
                      setForm({ ...form, requested_start: e.target.value })
                    }
                  />
                </FormField>
                <FormField
                  label="Requested end (IST)"
                  htmlFor="bk-end"
                  error={errors.requested_end}
                >
                  <Input
                    id="bk-end"
                    type="datetime-local"
                    value={form.requested_end}
                    onChange={(e) =>
                      setForm({ ...form, requested_end: e.target.value })
                    }
                  />
                </FormField>
              </div>

              <FormField
                label="Farmer group / Sarpanch cluster (optional)"
                htmlFor="bk-group"
              >
                <Input
                  id="bk-group"
                  value={form.group_name}
                  onChange={(e) => setForm({ ...form, group_name: e.target.value })}
                  placeholder="e.g. Betma West Cluster"
                />
              </FormField>

              <FormField label="Staff notes" htmlFor="bk-notes">
                <Textarea
                  id="bk-notes"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Summary of phone call or WhatsApp voice note, soil moisture, access notes…"
                  rows={3}
                />
              </FormField>

              <div className="flex items-center justify-end gap-3 border-t border-border-subtle pt-4">
                <Link to="/bookings">
                  <Button variant="outline" size="md">
                    Cancel
                  </Button>
                </Link>
                <Button type="submit" size="md" loading={submitting}>
                  Create &amp; Add to Queue
                </Button>
              </div>
            </form>
          </CardBody>
        </Card>

        {/* Reference summary */}
        <div className="space-y-4 lg:col-span-4">
          <Card className="p-5">
            <h3 className="text-sm font-semibold text-charcoal">Booking Snapshot</h3>
            <dl className="mt-3 space-y-2.5 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-charcoal-subtle">Selected Field Area</dt>
                <dd className="font-semibold text-charcoal tabular-nums">
                  {selectedField ? formatAcres(selectedField.area_acres) : '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-charcoal-subtle">Base Rate</dt>
                <dd className="font-semibold text-charcoal tabular-nums">
                  {selectedService
                    ? `${formatINR(selectedService.base_rate)} / ${selectedService.billing_unit}`
                    : '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-charcoal-subtle">Tax (MVP Rule)</dt>
                <dd className="font-medium text-forest-800">No GST</dd>
              </div>
            </dl>
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-sage-200 bg-sage-50 p-3 text-[11px] leading-relaxed text-charcoal-muted">
              <IconInfo className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest-700" />
              <span>
                The booking enters the FIFO queue immediately. Final billable amounts are
                calculated by the backend only after actual job readings and farmer confirmation.
              </span>
            </div>
          </Card>
        </div>
      </div>
    </PageTransition>
  )
}
