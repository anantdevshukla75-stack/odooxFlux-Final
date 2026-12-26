import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { farmerApi } from '../../services/farmerApi'
import { fleetApi } from '../../services/fleetApi'
import { bookingApi } from '../../services/bookingApi'
import { useAsync } from '../../hooks/useAsync'
import { useDebounce } from '../../hooks/useDebounce'
import { useToast } from '../../context/ToastContext'
import { CROP_SUGGESTIONS, REQUEST_SOURCE_OPTIONS } from '../../constants/domain'
import { newBookingSchema } from '../../utils/schemas'
import { fromISTDateTimeLocal, formatAcres, formatINR } from '../../utils/format'
import { PageTransition } from '../../animations'
import { PageHeader } from '../../components/common/PageHeader'
import { Card, CardBody, CardHeader } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import {
  DateTimeInput,
  FormField,
  Input,
  SearchInput,
  Select,
  Textarea,
} from '../../components/ui/Input'
import { FormGrid, FormSection } from '../../components/ui/FormLayout'
import { IconInfo, IconMapPin } from '../../components/ui/Icons'

export function NewBookingPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const preselectedFarmerId = searchParams.get('farmer_id') || ''
  const toast = useToast()
  const prefillAppliedRef = useRef(false)

  const [farmerSearch, setFarmerSearch] = useState('')
  const debouncedFarmerSearch = useDebounce(farmerSearch, 250)

  const farmers = useAsync(
    () =>
      farmerApi.listFarmers({
        search: debouncedFarmerSearch || undefined,
        limit: 50,
      }),
    [debouncedFarmerSearch],
  )
  const services = useAsync(() => fleetApi.listServices(), [])

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(newBookingSchema),
    defaultValues: {
      farmer_id: preselectedFarmerId,
      field_id: '',
      rental_service_id: '',
      request_source: 'call',
      crop: 'wheat',
      requested_start: '',
      requested_end: '',
      requested_quantity: '',
      notes: '',
    },
  })

  const farmerId = watch('farmer_id')
  const fieldId = watch('field_id')
  const rentalServiceId = watch('rental_service_id')

  // Apply voice assistant prefill safely without auto-submitting
  useEffect(() => {
    if (prefillAppliedRef.current) return
    const prefill = location.state?.assistantPrefill
    if (!prefill || !services.data?.length) return
    prefillAppliedRef.current = true

    if (prefill.rental_service_id) {
      setValue('rental_service_id', prefill.rental_service_id)
    } else if (prefill.service_name) {
      const match = services.data.find((s) =>
        s.name.toLowerCase().includes(String(prefill.service_name).toLowerCase()),
      )
      if (match) setValue('rental_service_id', match.id)
    }
    if (prefill.area_acres != null) {
      setValue('requested_quantity', String(prefill.area_acres))
    }
    if (prefill.requested_date) {
      const time = prefill.requested_time || '08:00'
      setValue('requested_start', `${prefill.requested_date}T${time}`)
    }
    if (prefill.crop) {
      setValue('crop', String(prefill.crop).toLowerCase())
    }
    if (prefill.notes) {
      setValue('notes', prefill.notes)
    }
    toast.info(
      'Voice details prefilled. Please select the exact farmer and field before submitting.',
      'Draft Prefilled',
    )
  }, [location.state, services.data, setValue, toast])

  const [selectedFarmerMeta, setSelectedFarmerMeta] = useState(null)
  const [fields, setFields] = useState([])
  const [fieldsLoading, setFieldsLoading] = useState(false)

  // Keep selected farmer metadata synced even when search filters change
  useEffect(() => {
    if (!farmerId) {
      setSelectedFarmerMeta(null)
      return
    }
    const found = (farmers.data || []).find((f) => f.id === farmerId)
    if (found) {
      setSelectedFarmerMeta(found)
      return
    }
    let active = true
    farmerApi
      .getFarmer(farmerId)
      .then((res) => {
        if (active) setSelectedFarmerMeta(res)
      })
      .catch(() => { })
    return () => {
      active = false
    }
  }, [farmerId, farmers.data])

  // Load fields whenever farmer changes
  useEffect(() => {
    let active = true
    async function loadFields() {
      if (!farmerId) {
        setFields([])
        return
      }
      setFieldsLoading(true)
      try {
        const list = await farmerApi.listFarmerFields(farmerId)
        if (!active) return
        setFields(list)
        const currentField = getValues('field_id')
        const nextFieldId = list.some((f) => f.id === currentField)
          ? currentField
          : list[0]?.id || ''
        setValue('field_id', nextFieldId, { shouldValidate: false })
        if (list[0]) {
          setValue('requested_quantity', String(list[0].area_acres))
        }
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
  }, [farmerId, setValue, getValues])

  // Default to first active machine-based service
  useEffect(() => {
    if (!rentalServiceId && services.data?.length) {
      const first = services.data.find((s) => s.requires_machine) || services.data[0]
      setValue('rental_service_id', first.id)
    }
  }, [services.data, rentalServiceId, setValue])

  const selectedField = fields.find((f) => f.id === fieldId)
  const selectedService = (services.data || []).find((s) => s.id === rentalServiceId)

  const onSubmit = async (values) => {
    try {
      const created = await bookingApi.createBooking({
        farmer_id: values.farmer_id,
        field_id: values.field_id,
        rental_service_id: values.rental_service_id,
        request_source: values.request_source,
        crop: values.crop.toLowerCase(),
        requested_start_at: fromISTDateTimeLocal(values.requested_start),
        requested_end_at: fromISTDateTimeLocal(values.requested_end),
        requested_quantity:
          values.requested_quantity !== ''
            ? Number(values.requested_quantity)
            : selectedField?.area_acres ?? 1,
        area_acres_snapshot: selectedField?.area_acres ?? null,
        notes: values.notes || null,
      })
      toast.success(
        `Added to queue as ${created.booking_code} (position #${created.queue_position ?? '—'}).`,
        'Booking created',
      )
      navigate(`/bookings/${created.id}`)
    } catch (err) {
      toast.error(err.message)
    }
  }

  return (
    <PageTransition>
      <PageHeader
        title="New Booking Request"
        description="Manually record a farmer enquiry from a phone call, missed call, WhatsApp voice note, or walk-in."
        breadcrumbs={[
          { label: 'Bookings', to: '/bookings' },
          { label: 'New Booking' },
        ]}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <CardHeader
            title="Booking Request Form"
            description="All requested times use Asia/Kolkata (IST). No automated WhatsApp or telephony capture."
          />
          <CardBody>
            <form
              id="new-booking-form"
              onSubmit={handleSubmit(onSubmit)}
              noValidate
              className="space-y-6"
            >
              <FormSection
                title="Farmer & Field"
                description="Search by farmer name or phone number to select a saved record."
              >
                <SearchInput
                  value={farmerSearch}
                  onChange={(e) => setFarmerSearch(e.target.value)}
                  onClear={() => setFarmerSearch('')}
                  placeholder="Search farmer by name or phone number…"
                  aria-label="Search farmers"
                />

                <FormGrid>
                  <FormField
                    label="Farmer"
                    htmlFor="bk-farmer"
                    required
                    error={errors.farmer_id?.message}
                  >
                    <Select
                      id="bk-farmer"
                      error={Boolean(errors.farmer_id)}
                      {...register('farmer_id', {
                        onChange: () => setValue('field_id', ''),
                      })}
                    >
                      <option value="">
                        {farmers.loading ? 'Searching farmers…' : 'Select farmer…'}
                      </option>
                      {selectedFarmerMeta &&
                        !(farmers.data || []).some((f) => f.id === selectedFarmerMeta.id) && (
                          <option value={selectedFarmerMeta.id}>
                            {selectedFarmerMeta.full_name} ({selectedFarmerMeta.phone}) —{' '}
                            {selectedFarmerMeta.village_name}
                          </option>
                        )}
                      {(farmers.data || []).map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.full_name} ({f.phone}) — {f.village_name}
                        </option>
                      ))}
                    </Select>
                    {selectedFarmerMeta?.village_name && (
                      <p className="mt-1 flex items-center gap-1 text-xs text-forest-800">
                        <IconMapPin className="h-3 w-3 shrink-0" />
                        Village: <strong>{selectedFarmerMeta.village_name}</strong>
                      </p>
                    )}
                  </FormField>

                  <FormField
                    label="Field (in acres)"
                    htmlFor="bk-field"
                    required
                    error={errors.field_id?.message}
                    hint={
                      farmerId && !fieldsLoading && fields.length === 0 ? (
                        <span>
                          No fields saved yet.{' '}
                          <Link
                            to={`/farmers/${farmerId}`}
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
                      disabled={!farmerId || fieldsLoading}
                      error={Boolean(errors.field_id)}
                      {...register('field_id', {
                        onChange: (e) => {
                          const nextField = fields.find((f) => f.id === e.target.value)
                          if (nextField) {
                            setValue('requested_quantity', String(nextField.area_acres))
                          }
                        },
                      })}
                    >
                      <option value="">
                        {!farmerId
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
                </FormGrid>
              </FormSection>

              <FormSection title="Service & Work Details">
                <FormGrid>
                  <FormField
                    label="Rental service"
                    htmlFor="bk-service"
                    required
                    error={errors.rental_service_id?.message}
                    hint={selectedService?.description || null}
                  >
                    <Select
                      id="bk-service"
                      error={Boolean(errors.rental_service_id)}
                      {...register('rental_service_id')}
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
                    label="Request source"
                    htmlFor="bk-source"
                    hint="Manual staff record for calls or WhatsApp notes."
                  >
                    <Select id="bk-source" {...register('request_source')}>
                      {REQUEST_SOURCE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                </FormGrid>

                <FormGrid>
                  <FormField
                    label="Crop"
                    htmlFor="bk-crop"
                    required
                    error={errors.crop?.message}
                  >
                    <Select id="bk-crop" {...register('crop')}>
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
                    error={errors.requested_quantity?.message}
                  >
                    <Input
                      id="bk-qty"
                      type="number"
                      step="0.25"
                      min="0.25"
                      suffix={selectedService?.billing_unit || 'unit'}
                      error={Boolean(errors.requested_quantity)}
                      {...register('requested_quantity')}
                    />
                  </FormField>
                </FormGrid>
              </FormSection>

              <FormSection title="Requested Time Window & Notes">
                <FormGrid>
                  <FormField label="Requested start" htmlFor="bk-start">
                    <DateTimeInput id="bk-start" {...register('requested_start')} />
                  </FormField>
                  <FormField
                    label="Requested end"
                    htmlFor="bk-end"
                    error={errors.requested_end?.message}
                  >
                    <DateTimeInput
                      id="bk-end"
                      error={Boolean(errors.requested_end)}
                      {...register('requested_end')}
                    />
                  </FormField>
                </FormGrid>

                <FormField label="Staff notes" htmlFor="bk-notes">
                  <Textarea
                    id="bk-notes"
                    placeholder="Summary of phone call or WhatsApp voice note, soil moisture, access notes…"
                    rows={3}
                    {...register('notes')}
                  />
                </FormField>
              </FormSection>

              <div className="flex items-center justify-end gap-3 border-t border-border-subtle pt-4">
                <Link to="/bookings">
                  <Button variant="outline" size="md">
                    Cancel
                  </Button>
                </Link>
                <Button type="submit" size="md" loading={isSubmitting}>
                  Create &amp; Add to Queue
                </Button>
              </div>
            </form>
          </CardBody>
        </Card>

        <div className="space-y-4 lg:col-span-4">
          <Card className="p-5">
            <h3 className="text-sm font-semibold text-charcoal">Booking Snapshot</h3>
            <dl className="mt-3 space-y-2.5 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-charcoal-subtle">Farmer Village</dt>
                <dd className="font-medium text-charcoal">
                  {selectedFarmerMeta?.village_name || '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-charcoal-subtle">Field Area Snapshot</dt>
                <dd className="font-semibold text-charcoal tabular-nums">
                  {selectedField ? formatAcres(selectedField.area_acres) : '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-charcoal-subtle">Billing Unit</dt>
                <dd className="font-medium capitalize text-charcoal">
                  {selectedService?.billing_unit || '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-charcoal-subtle">Catalogue Rate</dt>
                <dd className="font-semibold text-charcoal tabular-nums">
                  {selectedService
                    ? `${formatINR(selectedService.base_rate)} / ${selectedService.billing_unit}`
                    : '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-charcoal-subtle">GST (MVP Rule)</dt>
                <dd className="font-medium text-forest-800">₹0 (No GST)</dd>
              </div>
            </dl>
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-sage-200 bg-sage-50 p-3 text-[11px] leading-relaxed text-charcoal-muted">
              <IconInfo className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest-700" />
              <span>
                The booking enters the backend FIFO queue immediately. Billable amounts are
                calculated server-side only after job execution and farmer confirmation.
              </span>
            </div>
          </Card>
        </div>
      </div>
    </PageTransition>
  )
}
