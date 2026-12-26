import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toolApi } from '../../services/toolApi'
import { farmerApi } from '../../services/farmerApi'
import { useAsync } from '../../hooks/useAsync'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { toolReturnSchema } from '../../utils/schemas'
import {
  formatDateTime,
  formatINR,
  fromISTDateTimeLocal,
  toISTDateTimeLocal,
} from '../../utils/format'
import { PageTransition } from '../../animations'
import { PageHeader } from '../../components/common/PageHeader'
import { Card, CardBody, CardHeader } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { StatusBadge } from '../../components/ui/Badge'
import { FormField, Input, Textarea } from '../../components/ui/Input'
import { Modal } from '../../components/ui/Modal'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { ErrorState, PageLoader } from '../../components/common/StateViews'
import {
  IconAlertCircle,
  IconAlertTriangle,
  IconCheckCircle,
  IconInfo,
  IconRupee,
} from '../../components/ui/Icons'

export function ToolRentalDetailPage() {
  const { rentalId } = useParams()
  const toast = useToast()
  const { hasRole } = useAuth()
  const canManage = hasRole('admin', 'manager')

  const detail = useAsync(() => toolApi.getRental(rentalId), [rentalId])
  const allTools = useAsync(() => toolApi.listTools({ limit: 100 }), [])
  const farmers = useAsync(() => farmerApi.listFarmers({ limit: 100 }), [])

  const [showReturnModal, setShowReturnModal] = useState(false)
  const [pendingReturnValues, setPendingReturnValues] = useState(null)
  const [returnServerError, setReturnServerError] = useState('')
  const [returning, setReturning] = useState(false)

  const [showRefundConfirm, setShowRefundConfirm] = useState(false)
  const [refundNotes, setRefundNotes] = useState('')
  const [refundServerError, setRefundServerError] = useState('')
  const [refunding, setRefunding] = useState(false)

  const returnForm = useForm({
    resolver: zodResolver(toolReturnSchema),
    defaultValues: {
      returned_local: '',
      return_condition: '',
      damage_charge: 0,
      notes: '',
    },
  })

  if (detail.loading) return <PageLoader label="Loading tool rental…" />
  if (detail.error) {
    return (
      <PageTransition>
        <PageHeader
          title="Tool Rental Detail"
          breadcrumbs={[
            { label: 'Small Tools', to: '/tools' },
            { label: 'Rental Details' },
          ]}
        />
        <ErrorState
          title={detail.error.status === 403 ? 'Access denied' : 'Unable to load rental'}
          error={detail.error}
          onRetry={detail.refetch}
        />
      </PageTransition>
    )
  }

  const rental = detail.data
  const tool = (allTools.data || []).find((t) => t.id === rental.tool_id)
  const farmer = (farmers.data || []).find((f) => f.id === rental.farmer_id)

  const isActive = rental.status === 'issued' || rental.status === 'overdue'
  const isOverdue = rental.status === 'overdue'
  const canReturn = canManage && isActive
  const canRefund =
    canManage &&
    rental.status === 'returned' &&
    Number(rental.refund_due) > 0 &&
    Number(rental.refund_paid) <= 0

  const openReturnModal = () => {
    returnForm.reset({
      returned_local: toISTDateTimeLocal(new Date().toISOString()),
      return_condition: tool?.condition || 'Good',
      damage_charge: 0,
      notes: '',
    })
    setReturnServerError('')
    setPendingReturnValues(null)
    setShowReturnModal(true)
  }

  const onValidateReturn = (values) => {
    setReturnServerError('')
    setPendingReturnValues(values)
  }

  const handleConfirmReturn = async () => {
    if (!pendingReturnValues) return
    setReturning(true)
    setReturnServerError('')
    try {
      // Never send late_charge — backend calculates late_days, late_charge & refund_due
      const updated = await toolApi.returnTool(rental.id, {
        returned_at: fromISTDateTimeLocal(pendingReturnValues.returned_local),
        return_condition: pendingReturnValues.return_condition.trim(),
        damage_charge: Number(pendingReturnValues.damage_charge || 0),
        notes: pendingReturnValues.notes?.trim() || null,
      })
      detail.setData(updated)
      allTools.refetch()
      setPendingReturnValues(null)
      setShowReturnModal(false)
      toast.success(
        `Return recorded. Server-calculated refund due: ${formatINR(updated.refund_due, { exact: true })}.`,
        'Tool Returned',
      )
    } catch (err) {
      setPendingReturnValues(null)
      if (err?.fieldErrors) {
        Object.entries(err.fieldErrors).forEach(([field, msg]) => {
          const mapped = field === 'returned_at' ? 'returned_local' : field
          returnForm.setError(mapped, { type: 'server', message: msg })
        })
      }
      setReturnServerError(err?.message || 'Unable to process tool return.')
      toast.error(err?.message || 'Return failed', err?.code || 'Action failed')
    } finally {
      setReturning(false)
    }
  }

  const handleConfirmRefund = async () => {
    setRefunding(true)
    setRefundServerError('')
    try {
      const updated = await toolApi.refundRental(rental.id, {
        notes: refundNotes.trim() || null,
      })
      detail.setData(updated)
      allTools.refetch()
      setShowRefundConfirm(false)
      setRefundNotes('')
      toast.success(
        `Refund of ${formatINR(updated.refund_paid, { exact: true })} recorded and rental closed.`,
        'Deposit Refunded',
      )
    } catch (err) {
      setShowRefundConfirm(false)
      setRefundServerError(err?.message || 'Unable to record refund payout.')
      toast.error(err?.message || 'Refund failed', err?.code || 'Action failed')
    } finally {
      setRefunding(false)
    }
  }

  return (
    <PageTransition>
      <PageHeader
        title={tool ? `${tool.name} (${tool.asset_code})` : 'Tool Rental Detail'}
        description={`Issued to ${farmer?.full_name || 'Farmer'} on ${formatDateTime(rental.issued_at)}`}
        breadcrumbs={[
          { label: 'Small Tools', to: '/tools' },
          { label: tool?.asset_code || 'Rental Detail' },
        ]}
        badge={<StatusBadge status={rental.status} />}
        actions={
          <>
            {canReturn && (
              <Button size="sm" onClick={openReturnModal}>
                <IconCheckCircle className="h-4 w-4" />
                Record Return
              </Button>
            )}
            {canRefund && (
              <Button
                size="sm"
                variant="success"
                onClick={() => {
                  setRefundServerError('')
                  setShowRefundConfirm(true)
                }}
              >
                <IconRupee className="h-4 w-4" />
                Refund {formatINR(rental.refund_due, { exact: true })}
              </Button>
            )}
          </>
        }
      />

      {isOverdue && (
        <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-status-danger-border bg-status-danger-bg px-4 py-3 text-xs text-status-danger">
          <IconAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">This tool rental is overdue.</p>
            <p className="mt-0.5">
              Expected return was <strong>{formatDateTime(rental.expected_return_at)}</strong>.
              Late days and late charges will be computed authoritatively by the backend when the
              return is recorded.
            </p>
          </div>
        </div>
      )}

      {refundServerError && (
        <div
          role="alert"
          className="mb-5 flex items-start gap-2 rounded-xl border border-status-danger-border bg-status-danger-bg px-4 py-3 text-xs text-status-danger"
        >
          <IconAlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{refundServerError}</span>
        </div>
      )}

      {rental.status === 'returned' && Number(rental.damage_charge) > 0 && (
        <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-100 bg-amber-50/80 px-4 py-3 text-xs text-amber-700">
          <IconInfo className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Damage charge of <strong>{formatINR(rental.damage_charge, { exact: true })}</strong>{' '}
            was recorded. The backend automatically moves damaged tools into{' '}
            <strong>repair</strong> status
            {tool ? ` (current tool status: ${tool.status})` : ''}.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Server-computed Deposit & Charges Ledger */}
        <div className="space-y-6 lg:col-span-7">
          <Card>
            <CardHeader
              title="Security Deposit & Settlement"
              description="All late days, late charges, and refund balances are computed by the backend."
            />
            <CardBody>
              <dl className="space-y-3 text-sm">
                <div className="flex items-center justify-between">
                  <dt className="text-charcoal-muted">Deposit Collected at Issue</dt>
                  <dd className="font-semibold text-charcoal tabular-nums">
                    {formatINR(rental.deposit_amount, { exact: true })}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-charcoal-muted">Late Days (Server Calculated)</dt>
                  <dd className="font-medium text-charcoal tabular-nums">
                    {rental.late_days} day(s)
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-charcoal-muted">Late Charge</dt>
                  <dd
                    className={`font-medium tabular-nums ${
                      Number(rental.late_charge) > 0 ? 'text-amber-700' : 'text-charcoal'
                    }`}
                  >
                    {formatINR(rental.late_charge, { exact: true })}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-charcoal-muted">Damage Charge</dt>
                  <dd
                    className={`font-medium tabular-nums ${
                      Number(rental.damage_charge) > 0 ? 'text-status-danger' : 'text-charcoal'
                    }`}
                  >
                    {formatINR(rental.damage_charge, { exact: true })}
                  </dd>
                </div>

                <div className="flex items-center justify-between border-t border-border-subtle pt-3">
                  <dt className="font-semibold text-charcoal">Refund Due</dt>
                  <dd className="font-display text-lg font-bold text-forest-800 tabular-nums">
                    {isActive ? 'Calculated on return' : formatINR(rental.refund_due, { exact: true })}
                  </dd>
                </div>

                <div className="flex items-center justify-between">
                  <dt className="text-charcoal-muted">Refund Paid Out</dt>
                  <dd className="font-semibold text-charcoal tabular-nums">
                    {formatINR(rental.refund_paid, { exact: true })}
                  </dd>
                </div>
              </dl>

              {rental.status === 'returned' && Number(rental.refund_due) === 0 && (
                <div className="mt-4 flex items-start gap-2 rounded-lg border border-border-subtle bg-canvas p-3 text-xs text-charcoal-muted">
                  <IconInfo className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    No refund is due because server-calculated charges covered the deposit amount.
                  </span>
                </div>
              )}

              {canRefund && (
                <div className="mt-5 space-y-3 border-t border-border-subtle pt-4">
                  <FormField label="Optional payout note" htmlFor="refund-notes">
                    <Input
                      id="refund-notes"
                      value={refundNotes}
                      onChange={(e) => setRefundNotes(e.target.value)}
                      placeholder="e.g. Refunded cash at store counter"
                    />
                  </FormField>
                  <Button
                    variant="success"
                    fullWidth
                    loading={refunding}
                    onClick={() => {
                      setRefundServerError('')
                      setShowRefundConfirm(true)
                    }}
                    icon={<IconRupee className="h-4 w-4" />}
                  >
                    Pay Out Refund ({formatINR(rental.refund_due, { exact: true })}) &amp; Close
                  </Button>
                </div>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Handover & Condition Timeline" />
            <CardBody>
              <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-charcoal-subtle">Issued At (IST)</dt>
                  <dd className="mt-0.5 font-medium text-charcoal">
                    {formatDateTime(rental.issued_at)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-charcoal-subtle">Expected Return (IST)</dt>
                  <dd
                    className={`mt-0.5 font-medium ${
                      isOverdue ? 'text-status-danger' : 'text-charcoal'
                    }`}
                  >
                    {formatDateTime(rental.expected_return_at)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-charcoal-subtle">Checkout Condition</dt>
                  <dd className="mt-0.5 text-charcoal">{rental.checkout_condition}</dd>
                </div>
                <div>
                  <dt className="text-xs text-charcoal-subtle">Returned At (IST)</dt>
                  <dd className="mt-0.5 text-charcoal">
                    {rental.returned_at ? formatDateTime(rental.returned_at) : 'Not returned yet'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-charcoal-subtle">Return Condition</dt>
                  <dd className="mt-0.5 text-charcoal">{rental.return_condition || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-charcoal-subtle">Notes</dt>
                  <dd className="mt-0.5 text-charcoal-muted">{rental.notes || '—'}</dd>
                </div>
              </dl>
            </CardBody>
          </Card>
        </div>

        {/* Right: Tool & Farmer Reference */}
        <div className="space-y-6 lg:col-span-5">
          <Card className="p-5">
            <h3 className="text-sm font-semibold text-charcoal">Tool Information</h3>
            <dl className="mt-3 space-y-2.5 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-charcoal-subtle">Tool Name</dt>
                <dd className="font-semibold text-charcoal">{tool?.name || '—'}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-charcoal-subtle">Asset Code</dt>
                <dd className="font-mono text-charcoal">{tool?.asset_code || rental.tool_id}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-charcoal-subtle">Current Status</dt>
                <dd>{tool ? <StatusBadge status={tool.status} /> : '—'}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-charcoal-subtle">Daily Rate</dt>
                <dd className="font-medium tabular-nums text-charcoal">
                  {tool ? `${formatINR(tool.daily_rate)}/day` : '—'}
                </dd>
              </div>
            </dl>
          </Card>

          <Card className="p-5">
            <h3 className="text-sm font-semibold text-charcoal">Farmer Details</h3>
            <dl className="mt-3 space-y-2.5 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-charcoal-subtle">Name</dt>
                <dd className="font-semibold">
                  {farmer ? (
                    <Link
                      to={`/farmers/${farmer.id}`}
                      className="text-forest-800 hover:underline"
                    >
                      {farmer.full_name}
                    </Link>
                  ) : (
                    <span className="font-mono text-charcoal">{rental.farmer_id}</span>
                  )}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-charcoal-subtle">Phone</dt>
                <dd className="font-mono text-charcoal">{farmer?.phone || '—'}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-charcoal-subtle">Rental Reference</dt>
                <dd className="font-mono text-[11px] text-charcoal-subtle">{rental.id}</dd>
              </div>
            </dl>
          </Card>
        </div>
      </div>

      {/* Return Tool Modal (NO client-side late fee / refund preview) */}
      <Modal
        open={showReturnModal}
        onClose={() => !returning && setShowReturnModal(false)}
        title="Record Tool Return"
        description="Late days, late charges, and refund due are calculated authoritatively by the server after submission."
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowReturnModal(false)}
              disabled={returning}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              type="submit"
              form="tool-return-form"
              loading={returning}
              icon={<IconCheckCircle className="h-4 w-4" />}
            >
              Review &amp; Submit Return
            </Button>
          </>
        }
      >
        <form
          id="tool-return-form"
          onSubmit={returnForm.handleSubmit(onValidateReturn)}
          noValidate
          className="space-y-4"
        >
          {returnServerError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-status-danger-border bg-status-danger-bg px-3 py-2 text-xs text-status-danger"
            >
              <IconAlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{returnServerError}</span>
            </div>
          )}

          <div className="rounded-lg border border-sage-200 bg-sage-50 p-3 text-xs text-charcoal-muted">
            <div className="flex justify-between">
              <span>Original Deposit Held</span>
              <strong className="text-charcoal tabular-nums">
                {formatINR(rental.deposit_amount, { exact: true })}
              </strong>
            </div>
            <div className="mt-1 flex justify-between">
              <span>Expected Return</span>
              <span className="text-charcoal">{formatDateTime(rental.expected_return_at)}</span>
            </div>
          </div>

          <FormField
            label="Actual Return Date & Time (IST)"
            htmlFor="ret-at"
            required
            error={returnForm.formState.errors.returned_local?.message}
          >
            <Input
              id="ret-at"
              type="datetime-local"
              suffix="IST"
              error={Boolean(returnForm.formState.errors.returned_local)}
              {...returnForm.register('returned_local')}
            />
          </FormField>

          <FormField
            label="Return Condition"
            htmlFor="ret-cond"
            required
            error={returnForm.formState.errors.return_condition?.message}
          >
            <Input
              id="ret-cond"
              placeholder="e.g. Good, or Cracked nozzle / damaged tank"
              error={Boolean(returnForm.formState.errors.return_condition)}
              {...returnForm.register('return_condition')}
            />
          </FormField>

          <FormField
            label="Damage Charge Assessed (INR)"
            htmlFor="ret-damage"
            hint="Enter 0 if undamaged. Any amount above 0 automatically moves the tool into repair."
            error={returnForm.formState.errors.damage_charge?.message}
          >
            <Input
              id="ret-damage"
              type="number"
              min="0"
              step="1"
              prefix="₹"
              error={Boolean(returnForm.formState.errors.damage_charge)}
              {...returnForm.register('damage_charge')}
            />
          </FormField>

          <FormField label="Inspection Notes" htmlFor="ret-notes">
            <Textarea
              id="ret-notes"
              rows={2}
              placeholder="Optional damage or inspection details…"
              {...returnForm.register('notes')}
            />
          </FormField>

          <div className="flex items-start gap-2 rounded-lg border border-amber-100 bg-amber-50/70 p-2.5 text-[11px] text-amber-700">
            <IconInfo className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Late charge is <strong>not</strong> entered here — the server computes late days and
              the exact refund due according to rental policy when submitted.
            </span>
          </div>
        </form>
      </Modal>

      {/* Return Confirmation */}
      <ConfirmDialog
        open={Boolean(pendingReturnValues)}
        onClose={() => !returning && setPendingReturnValues(null)}
        onConfirm={handleConfirmReturn}
        loading={returning}
        variant={Number(pendingReturnValues?.damage_charge) > 0 ? 'danger' : 'primary'}
        title="Confirm Tool Return?"
        description={
          pendingReturnValues
            ? `Submit return with assessed damage charge of ${formatINR(pendingReturnValues.damage_charge)}? The server will calculate final late charges and refund due.${
                Number(pendingReturnValues.damage_charge) > 0
                  ? ' Because damage is recorded, the tool will move to repair status.'
                  : ''
              }`
            : ''
        }
        confirmLabel="Confirm Return"
      />

      {/* Separate Refund Confirmation */}
      <ConfirmDialog
        open={showRefundConfirm}
        onClose={() => !refunding && setShowRefundConfirm(false)}
        onConfirm={handleConfirmRefund}
        loading={refunding}
        variant="primary"
        title="Confirm Security Deposit Refund?"
        description={`Pay out the server-calculated refund of ${formatINR(rental.refund_due, { exact: true })} to ${farmer?.full_name || 'the farmer'} and close this rental? This financial action cannot be undone.`}
        confirmLabel={`Pay Out ${formatINR(rental.refund_due, { exact: true })}`}
      />
    </PageTransition>
  )
}
