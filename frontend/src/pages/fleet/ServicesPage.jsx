import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { fleetApi } from '../../services/fleetApi'
import { useAsync } from '../../hooks/useAsync'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { BILLING_UNIT_LABELS } from '../../constants/domain'
import { serviceRateSchema } from '../../utils/schemas'
import { formatINR } from '../../utils/format'
import { PageTransition } from '../../animations'
import { PageHeader } from '../../components/common/PageHeader'
import { Card } from '../../components/ui/Card'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { FormField, Input, Textarea } from '../../components/ui/Input'
import { Modal } from '../../components/ui/Modal'
import { EmptyState, ErrorState, LoadingRows } from '../../components/common/StateViews'
import { IconEdit, IconInfo, IconTag } from '../../components/ui/Icons'

export function ServicesPage() {
  const { hasRole } = useAuth()
  const isAdmin = hasRole('admin')
  const toast = useToast()

  const services = useAsync(() => fleetApi.listServices(), [])
  const [editing, setEditing] = useState(null)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(serviceRateSchema),
    defaultValues: { base_rate: '', description: '' },
  })

  const openEdit = (srv) => {
    setEditing(srv)
    reset({
      base_rate: String(srv.base_rate),
      description: srv.description || '',
    })
  }

  const onSave = async (values) => {
    try {
      await fleetApi.updateService(editing.id, {
        base_rate: values.base_rate,
        description: values.description || null,
      })
      toast.success(`${editing.name} rate updated. Existing invoices remain unchanged.`)
      setEditing(null)
      services.refetch()
    } catch (err) {
      toast.error(err.message)
    }
  }

  return (
    <PageTransition>
      <PageHeader
        title="Rental Catalogue"
        description="Standard service tariffs and billing units used when confirming bookings. Agreed rates are snapshotted per booking."
      />

      <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-sage-200 bg-sage-50 px-4 py-3 text-xs text-charcoal-muted">
        <IconInfo className="mt-0.5 h-4 w-4 shrink-0 text-forest-700" />
        <span>
          MVP rental invoices carry <strong>0% GST</strong> (no GST added). Historical
          confirmed bookings and issued invoices keep their snapshotted rates when base
          rates change.
        </span>
      </div>

      {services.loading ? (
        <Card>
          <LoadingRows rows={4} />
        </Card>
      ) : services.error ? (
        <ErrorState error={services.error} onRetry={services.refetch} />
      ) : !services.data?.length ? (
        <Card>
          <EmptyState icon={IconTag} title="No rental services configured" />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {services.data.map((srv) => (
            <Card key={srv.id} glare className="flex flex-col justify-between p-5">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-base font-bold text-charcoal">
                      {srv.name}
                    </h2>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <Badge tone={srv.is_active ? 'forest' : 'neutral'} dot>
                        {srv.is_active ? 'Active' : 'Inactive'}
                      </Badge>
                      <Badge tone="neutral">
                        Billed per {BILLING_UNIT_LABELS[srv.billing_unit] || srv.billing_unit}
                      </Badge>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-display text-xl font-bold text-forest-800 tabular-nums">
                      {formatINR(srv.base_rate)}
                    </p>
                    <p className="text-[11px] text-charcoal-subtle">
                      / {srv.billing_unit}
                    </p>
                  </div>
                </div>
                {srv.description && (
                  <p className="mt-3 text-sm leading-relaxed text-charcoal-muted">
                    {srv.description}
                  </p>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-border-subtle/70 pt-3 text-xs text-charcoal-subtle">
                <span>
                  {srv.requires_machine ? 'Machine required' : 'Store checkout'} ·{' '}
                  {srv.requires_operator ? 'Operator included' : 'Self-operated'}
                </span>
                {isAdmin && (
                  <Button variant="ghost" size="xs" onClick={() => openEdit(srv)}>
                    <IconEdit className="h-3.5 w-3.5" />
                    Update rate
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={`Update ${editing?.name || 'Service'}`}
        description="Applies only to future bookings. Confirmed bookings keep their agreed rate."
        size="sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              type="submit"
              form="service-edit-form"
              loading={isSubmitting}
            >
              Save Rate
            </Button>
          </>
        }
      >
        <form
          id="service-edit-form"
          onSubmit={handleSubmit(onSave)}
          noValidate
          className="space-y-4"
        >
          <FormField
            label="Base rate (INR)"
            htmlFor="srv-rate"
            required
            error={errors.base_rate?.message}
          >
            <Input
              id="srv-rate"
              type="number"
              min="1"
              step="1"
              prefix="₹"
              suffix={`/ ${editing?.billing_unit || 'unit'}`}
              error={Boolean(errors.base_rate)}
              {...register('base_rate')}
            />
          </FormField>
          <FormField label="Description" htmlFor="srv-desc">
            <Textarea id="srv-desc" rows={2} {...register('description')} />
          </FormField>
        </form>
      </Modal>
    </PageTransition>
  )
}
