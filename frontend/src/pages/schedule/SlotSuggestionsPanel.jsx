import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { bookingApi } from '../../services/bookingApi'
import { slotSuggestSchema } from '../../utils/schemas'
import { formatTimeRange } from '../../utils/format'
import { Card, CardBody, CardHeader } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { FormField, Input, Select } from '../../components/ui/Input'
import { FormGrid } from '../../components/ui/FormLayout'
import { EmptyState } from '../../components/common/StateViews'
import {
  IconAlertCircle,
  IconCalendar,
  IconSparkles,
  IconTractor,
  IconUserCheck,
} from '../../components/ui/Icons'

/**
 * Advisory Slot Suggestions panel embedded on SchedulePage.
 * Never auto-allocates — clicking a slot prefills the existing allocation form.
 */
export function SlotSuggestionsPanel({
  services = [],
  villages = [],
  defaultDate,
  defaultServiceId = '',
  onSelectSlot,
}) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)

  const machineServices = services.filter((s) => s.requires_machine !== false)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(slotSuggestSchema),
    defaultValues: {
      service_id: defaultServiceId || machineServices[0]?.id || '',
      search_date: defaultDate || new Date().toISOString().slice(0, 10),
      from_time: '06:00',
      to_time: '18:00',
      duration_minutes: 120,
      village_id: '',
      buffer_before_minutes: 30,
      buffer_after_minutes: 30,
    },
  })

  const onSearch = async (values) => {
    setLoading(true)
    setError('')
    try {
      const fromAt = `${values.search_date}T${values.from_time}:00+05:30`
      const toAt = `${values.search_date}T${values.to_time}:00+05:30`
      const res = await bookingApi.suggestSlots({
        service_id: values.service_id,
        from_at: fromAt,
        to_at: toAt,
        duration_minutes: Number(values.duration_minutes),
        village_id: values.village_id || undefined,
        buffer_before_minutes: Number(values.buffer_before_minutes || 0),
        buffer_after_minutes: Number(values.buffer_after_minutes || 0),
      })
      setResult(res)
    } catch (err) {
      setResult(null)
      setError(err?.message || 'Unable to fetch slot suggestions.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Card className="mb-6">
      <CardHeader
        title="Suggest Available Slots"
        description="Advisory suggestions from GET /availability/slots (max 20, buffers included). Click a slot to prefill the allocation form — nothing is reserved automatically."
        action={<Badge tone="info">Advisory</Badge>}
      />
      <CardBody className="space-y-4">
        <form
          onSubmit={handleSubmit(onSearch)}
          noValidate
          className="space-y-3"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <FormField
              label="Service"
              htmlFor="ss-srv"
              required
              error={errors.service_id?.message}
            >
              <Select
                id="ss-srv"
                error={Boolean(errors.service_id)}
                {...register('service_id')}
              >
                <option value="">Select service…</option>
                {machineServices.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField
              label="Date"
              htmlFor="ss-date"
              required
              error={errors.search_date?.message}
            >
              <Input
                id="ss-date"
                type="date"
                error={Boolean(errors.search_date)}
                {...register('search_date')}
              />
            </FormField>

            <FormGrid>
              <FormField label="From (IST)" htmlFor="ss-from" error={errors.from_time?.message}>
                <Input id="ss-from" type="time" {...register('from_time')} />
              </FormField>
              <FormField label="To (IST)" htmlFor="ss-to" error={errors.to_time?.message}>
                <Input id="ss-to" type="time" {...register('to_time')} />
              </FormField>
            </FormGrid>

            <FormField
              label="Duration (min)"
              htmlFor="ss-dur"
              required
              error={errors.duration_minutes?.message}
            >
              <Input
                id="ss-dur"
                type="number"
                min="1"
                max="1440"
                step="15"
                suffix="min"
                {...register('duration_minutes')}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <FormField label="Village (optional)" htmlFor="ss-vil">
              <Select id="ss-vil" {...register('village_id')}>
                <option value="">Any village</option>
                {villages.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField label="Buffer Before" htmlFor="ss-bb">
              <Input
                id="ss-bb"
                type="number"
                min="0"
                max="240"
                step="5"
                suffix="min"
                {...register('buffer_before_minutes')}
              />
            </FormField>

            <FormField label="Buffer After" htmlFor="ss-ba">
              <Input
                id="ss-ba"
                type="number"
                min="0"
                max="240"
                step="5"
                suffix="min"
                {...register('buffer_after_minutes')}
              />
            </FormField>

            <div className="flex items-end">
              <Button
                type="submit"
                fullWidth
                loading={loading}
                icon={<IconSparkles className="h-4 w-4" />}
              >
                Suggest Slots
              </Button>
            </div>
          </div>
        </form>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-status-danger-border bg-status-danger-bg px-3 py-2 text-xs text-status-danger"
          >
            <IconAlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {result && (
          result.slots?.length ? (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {result.slots.map((slot, idx) => (
                <button
                  key={`${slot.start_at}-${slot.machine_id}-${slot.operator_id}-${idx}`}
                  type="button"
                  onClick={() =>
                    onSelectSlot?.({
                      ...slot,
                      service_id: result.service_id,
                      buffer_before_minutes: result.buffer_before_minutes,
                      buffer_after_minutes: result.buffer_after_minutes,
                    })
                  }
                  className="interactive-card cursor-pointer rounded-xl border border-border-subtle bg-canvas p-3 text-left hover:border-forest-600/50 hover:bg-forest-50/40"
                >
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-forest-800">
                    <IconCalendar className="h-3.5 w-3.5 shrink-0" />
                    {formatTimeRange(slot.start_at, slot.end_at)}
                  </p>
                  <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-charcoal">
                    <IconTractor className="h-3.5 w-3.5 shrink-0 text-charcoal-subtle" />
                    <span>
                      {slot.machine_name}{' '}
                      <span className="font-mono text-[10px] text-charcoal-subtle">
                        ({slot.machine_asset_code})
                      </span>
                    </span>
                  </p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs text-charcoal-muted">
                    <IconUserCheck className="h-3.5 w-3.5 shrink-0 text-charcoal-subtle" />
                    {slot.operator_name}
                  </p>
                  <p className="mt-1.5 text-[10px] text-charcoal-subtle">
                    {result.duration_minutes} min · Buffers {result.buffer_before_minutes}/
                    {result.buffer_after_minutes} min · Click to prefill
                  </p>
                </button>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={IconCalendar}
              title="No matching free slots found"
              description="Try widening the working window, reducing buffers, or choosing another date."
              className="py-6"
            />
          )
        )}
      </CardBody>
    </Card>
  )
}
