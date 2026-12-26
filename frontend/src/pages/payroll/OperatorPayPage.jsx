import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { payrollApi } from '../../services/payrollApi'
import { fleetApi } from '../../services/fleetApi'
import { useAsync } from '../../hooks/useAsync'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { PAY_STATUS_OPTIONS } from '../../constants/domain'
import { operatorPayCalcSchema, operatorRateSchema } from '../../utils/schemas'
import { formatDate, formatDateTime, formatINR } from '../../utils/format'
import { PageTransition } from '../../animations'
import { PageHeader } from '../../components/common/PageHeader'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { StatusBadge } from '../../components/ui/Badge'
import { FormField, Input, Select } from '../../components/ui/Input'
import { FormGrid } from '../../components/ui/FormLayout'
import { Modal } from '../../components/ui/Modal'
import { Pagination } from '../../components/ui/Pagination'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { TableContainer, TableHead, Td, Th, Tr } from '../../components/ui/Table'
import { EmptyState, ErrorState, LoadingRows } from '../../components/common/StateViews'
import {
  IconAlertCircle,
  IconAlertTriangle,
  IconCheckCircle,
  IconPlus,
  IconRupee,
  IconUserCheck,
  IconX,
} from '../../components/ui/Icons'

const PAGE_LIMIT = 20

function shortId(id) {
  return id ? String(id).slice(0, 8) : '—'
}

export function OperatorPayPage() {
  const toast = useToast()
  const { hasRole } = useAuth()
  const isAdmin = hasRole('admin')

  const [operatorFilter, setOperatorFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [offset, setOffset] = useState(0)

  const [showCalc, setShowCalc] = useState(false)
  const [calcServerError, setCalcServerError] = useState('')
  const [pendingCalc, setPendingCalc] = useState(null)
  const [calculating, setCalculating] = useState(false)
  const [duplicateOperatorId, setDuplicateOperatorId] = useState('')

  const [rateTarget, setRateTarget] = useState(null)
  const [rateError, setRateError] = useState('')

  const [pendingAction, setPendingAction] = useState(null) // { type: 'approve'|'paid', record }
  const [actionBusy, setActionBusy] = useState(false)

  const records = useAsync(
    () =>
      payrollApi.listOperatorPay({
        operator_id: operatorFilter || undefined,
        status: statusFilter || undefined,
        limit: PAGE_LIMIT,
        offset,
      }),
    [operatorFilter, statusFilter, offset],
  )

  const operators = useAsync(() => fleetApi.listOperators({ limit: 100 }), [])

  const operatorMap = useMemo(() => {
    const map = {}
    for (const op of operators.data || []) map[op.id] = op
    return map
  }, [operators.data])

  const calcForm = useForm({
    resolver: zodResolver(operatorPayCalcSchema),
    defaultValues: { operator_id: '', period_start: '', period_end: '' },
  })

  const rateForm = useForm({
    resolver: zodResolver(operatorRateSchema),
    defaultValues: { hourly_rate: '' },
  })

  const selectedOpId = calcForm.watch('operator_id')
  const selectedOp = selectedOpId ? operatorMap[selectedOpId] : null
  const rateMissing = Boolean(selectedOp && selectedOp.hourly_rate == null)

  const openCalcModal = () => {
    calcForm.reset({ operator_id: '', period_start: '', period_end: '' })
    setCalcServerError('')
    setDuplicateOperatorId('')
    setPendingCalc(null)
    setShowCalc(true)
  }

  const onValidateCalc = (values) => {
    setCalcServerError('')
    setDuplicateOperatorId('')
    const op = operatorMap[values.operator_id]
    if (!op || op.hourly_rate == null) {
      setCalcServerError(
        `Please set an hourly rate for ${op?.full_name || 'this operator'} before calculating period pay.`,
      )
      return
    }
    setPendingCalc(values)
  }

  const handleConfirmCalc = async () => {
    if (!pendingCalc) return
    setCalculating(true)
    setCalcServerError('')
    try {
      const created = await payrollApi.calculateOperatorPay({
        operator_id: pendingCalc.operator_id,
        period_start: pendingCalc.period_start,
        period_end: pendingCalc.period_end,
      })
      toast.success(
        `Calculated ${created.hours_worked} hrs × ${formatINR(created.rate_per_hour)}/hr = ${formatINR(created.amount, { exact: true })} (pending).`,
        'Pay Calculated',
      )
      setPendingCalc(null)
      setShowCalc(false)
      records.refetch()
    } catch (err) {
      setPendingCalc(null)
      if (err?.code === 'PAY_RECORD_ALREADY_EXISTS') {
        setDuplicateOperatorId(pendingCalc.operator_id)
      }
      setCalcServerError(err?.message || 'Unable to calculate operator pay.')
      toast.error(err?.message || 'Calculation failed', err?.code || 'Action failed')
    } finally {
      setCalculating(false)
    }
  }

  const onSaveRate = async (values) => {
    if (!rateTarget) return
    setRateError('')
    try {
      await fleetApi.updateOperator(rateTarget.id, {
        hourly_rate: Number(values.hourly_rate),
      })
      toast.success(
        `Hourly rate set to ${formatINR(values.hourly_rate)}/hr for ${rateTarget.full_name}.`,
      )
      setRateTarget(null)
      setCalcServerError('')
      await operators.refetch()
    } catch (err) {
      setRateError(err?.message || 'Unable to update hourly rate.')
    }
  }

  const handleConfirmAction = async () => {
    if (!pendingAction) return
    setActionBusy(true)
    try {
      const { type, record } = pendingAction
      if (type === 'approve') {
        await payrollApi.approveOperatorPay(record.id)
        toast.success('Pay record approved.')
      } else {
        const updated = await payrollApi.markOperatorPayPaid(record.id)
        toast.success(
          `Marked paid (${formatINR(updated.amount, { exact: true })}).`,
          'Payment Recorded',
        )
      }
      setPendingAction(null)
      records.refetch()
    } catch (err) {
      setPendingAction(null)
      toast.error(err?.message || 'Action failed', err?.code || 'Error')
      records.refetch()
    } finally {
      setActionBusy(false)
    }
  }

  const hasFilters = Boolean(operatorFilter || statusFilter)

  return (
    <PageTransition>
      <PageHeader
        title="Operator Pay"
        description="Calculate server-computed operator pay from completed job windows, approve pending records, and mark payouts as paid."
        actions={
          <Button
            size="sm"
            icon={<IconPlus className="h-4 w-4" />}
            iconEffect="plus"
            onClick={openCalcModal}
          >
            Calculate Period Pay
          </Button>
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-border-subtle p-4 sm:flex-row sm:items-center">
          <Select
            aria-label="Filter by operator"
            value={operatorFilter}
            onChange={(e) => {
              setOperatorFilter(e.target.value)
              setOffset(0)
            }}
            className="w-full sm:w-56"
          >
            <option value="">All operators</option>
            {(operators.data || []).map((op) => (
              <option key={op.id} value={op.id}>
                {op.full_name}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter by pay status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value)
              setOffset(0)
            }}
            className="w-full sm:w-44"
          >
            <option value="">All statuses</option>
            {PAY_STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>

          {hasFilters && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setOperatorFilter('')
                setStatusFilter('')
                setOffset(0)
              }}
            >
              <IconX className="h-3.5 w-3.5" />
              Clear
            </Button>
          )}
        </div>

        {records.loading ? (
          <LoadingRows rows={5} />
        ) : records.error ? (
          <div className="p-5">
            <ErrorState
              title={
                records.error.status === 403
                  ? 'Access denied'
                  : 'Could not load operator pay records'
              }
              error={records.error}
              onRetry={records.refetch}
            />
          </div>
        ) : !records.data?.length ? (
          <EmptyState
            icon={IconUserCheck}
            title="No pay records found"
            description={
              hasFilters
                ? 'Try clearing your operator or status filters.'
                : 'Calculate period pay to aggregate completed job hours for an operator.'
            }
            action={
              !hasFilters ? (
                <Button size="sm" onClick={openCalcModal}>
                  <IconPlus className="h-4 w-4" />
                  Calculate Period Pay
                </Button>
              ) : null
            }
          />
        ) : (
          <>
            <TableContainer>
              <TableHead>
                <tr>
                  <Th>Operator</Th>
                  <Th>Period</Th>
                  <Th align="right">Hours Worked</Th>
                  <Th align="right">Rate / Hr</Th>
                  <Th align="right">Amount</Th>
                  <Th>Status</Th>
                  <Th>Paid At (IST)</Th>
                  {isAdmin && <Th align="right">Actions</Th>}
                </tr>
              </TableHead>
              <tbody>
                {records.data.map((r) => {
                  const op = operatorMap[r.operator_id]
                  return (
                    <Tr key={r.id}>
                      <Td className="font-semibold text-charcoal">
                        {op?.full_name || `Operator ${shortId(r.operator_id)}`}
                      </Td>
                      <Td className="text-xs whitespace-nowrap text-charcoal-muted">
                        {formatDate(r.period_start)} – {formatDate(r.period_end)}
                      </Td>
                      <Td align="right" className="tabular-nums text-charcoal-muted">
                        {Number(r.hours_worked).toFixed(2)} hrs
                      </Td>
                      <Td align="right" className="tabular-nums text-charcoal-muted">
                        {formatINR(r.rate_per_hour)}
                      </Td>
                      <Td align="right" className="font-semibold tabular-nums">
                        {formatINR(r.amount, { exact: true })}
                      </Td>
                      <Td>
                        <StatusBadge status={r.status} />
                      </Td>
                      <Td className="text-xs whitespace-nowrap text-charcoal-subtle">
                        {r.paid_at ? formatDateTime(r.paid_at) : '—'}
                      </Td>
                      {isAdmin && (
                        <Td align="right">
                          <div className="flex items-center justify-end gap-1.5">
                            {r.status === 'pending' && (
                              <Button
                                size="xs"
                                variant="primary"
                                onClick={() => setPendingAction({ type: 'approve', record: r })}
                              >
                                <IconCheckCircle className="h-3.5 w-3.5" />
                                Approve
                              </Button>
                            )}
                            {r.status === 'approved' && (
                              <Button
                                size="xs"
                                variant="success"
                                onClick={() => setPendingAction({ type: 'paid', record: r })}
                              >
                                <IconRupee className="h-3.5 w-3.5" />
                                Mark Paid
                              </Button>
                            )}
                          </div>
                        </Td>
                      )}
                    </Tr>
                  )
                })}
              </tbody>
            </TableContainer>

            <Pagination
              offset={offset}
              limit={PAGE_LIMIT}
              count={records.data?.length || 0}
              total={records.data?.total ?? null}
              onChange={setOffset}
            />
          </>
        )}
      </Card>

      {/* Calculate Period Pay Modal */}
      <Modal
        open={showCalc}
        onClose={() => !calculating && setShowCalc(false)}
        title="Calculate Operator Pay"
        description="Hours are aggregated from completed jobs inside the selected date range using the operator's saved hourly rate."
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowCalc(false)}
              disabled={calculating}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              type="submit"
              form="calc-pay-form"
              loading={calculating}
              disabled={rateMissing}
            >
              Review &amp; Calculate
            </Button>
          </>
        }
      >
        <form
          id="calc-pay-form"
          onSubmit={calcForm.handleSubmit(onValidateCalc)}
          noValidate
          className="space-y-4"
        >
          {calcServerError && (
            <div
              role="alert"
              className="space-y-2 rounded-lg border border-status-danger-border bg-status-danger-bg px-3 py-2.5 text-xs text-status-danger"
            >
              <div className="flex items-start gap-2">
                <IconAlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{calcServerError}</span>
              </div>
              {duplicateOperatorId && (
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => {
                    setOperatorFilter(duplicateOperatorId)
                    setShowCalc(false)
                  }}
                >
                  View Existing Record
                </Button>
              )}
            </div>
          )}

          <FormField
            label="Operator"
            htmlFor="pay-op"
            required
            error={calcForm.formState.errors.operator_id?.message}
          >
            <Select
              id="pay-op"
              error={Boolean(calcForm.formState.errors.operator_id)}
              {...calcForm.register('operator_id', {
                onChange: () => {
                  setCalcServerError('')
                  setDuplicateOperatorId('')
                },
              })}
            >
              <option value="">Select operator…</option>
              {(operators.data || []).map((op) => (
                <option key={op.id} value={op.id}>
                  {op.full_name} (
                  {op.hourly_rate != null ? `${formatINR(op.hourly_rate)}/hr` : 'Rate not set'})
                </option>
              ))}
            </Select>
          </FormField>

          {selectedOp && rateMissing && (
            <div className="flex flex-col gap-2 rounded-lg border border-amber-100 bg-amber-50/80 p-3 text-xs text-amber-700 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2">
                <IconAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  <strong>{selectedOp.full_name}</strong> does not have an hourly rate set yet. Set
                  one before calculating pay.
                </span>
              </div>
              <Button
                size="xs"
                variant="amber"
                onClick={() => {
                  setRateError('')
                  rateForm.reset({ hourly_rate: '' })
                  setRateTarget(selectedOp)
                }}
              >
                Set Hourly Rate
              </Button>
            </div>
          )}

          {selectedOp && !rateMissing && (
            <div className="rounded-lg border border-sage-200 bg-sage-50 px-3 py-2 text-xs text-charcoal-muted">
              Current snapshotted rate:{' '}
              <strong className="text-charcoal">{formatINR(selectedOp.hourly_rate)}/hr</strong>
            </div>
          )}

          <FormGrid>
            <FormField
              label="Period Start"
              htmlFor="pay-start"
              required
              error={calcForm.formState.errors.period_start?.message}
            >
              <Input
                id="pay-start"
                type="date"
                error={Boolean(calcForm.formState.errors.period_start)}
                {...calcForm.register('period_start')}
              />
            </FormField>
            <FormField
              label="Period End"
              htmlFor="pay-end"
              required
              error={calcForm.formState.errors.period_end?.message}
            >
              <Input
                id="pay-end"
                type="date"
                error={Boolean(calcForm.formState.errors.period_end)}
                {...calcForm.register('period_end')}
              />
            </FormField>
          </FormGrid>
        </form>
      </Modal>

      {/* Quick Set Hourly Rate Modal */}
      <Modal
        open={Boolean(rateTarget)}
        onClose={() => setRateTarget(null)}
        title={`Set Hourly Rate — ${rateTarget?.full_name || ''}`}
        description="Updates PATCH /operators/{id} so payroll can snapshot the authoritative rate."
        size="sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setRateTarget(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              type="submit"
              form="set-rate-form"
              loading={rateForm.formState.isSubmitting}
            >
              Save Rate
            </Button>
          </>
        }
      >
        <form
          id="set-rate-form"
          onSubmit={rateForm.handleSubmit(onSaveRate)}
          noValidate
          className="space-y-4"
        >
          {rateError && (
            <p
              role="alert"
              className="rounded-lg border border-status-danger-border bg-status-danger-bg px-3 py-2 text-xs text-status-danger"
            >
              {rateError}
            </p>
          )}
          <FormField
            label="Hourly Rate (INR/hr)"
            htmlFor="quick-rate"
            required
            error={rateForm.formState.errors.hourly_rate?.message}
          >
            <Input
              id="quick-rate"
              type="number"
              min="1"
              step="0.01"
              prefix="₹"
              placeholder="Enter agreed rate"
              error={Boolean(rateForm.formState.errors.hourly_rate)}
              {...rateForm.register('hourly_rate')}
            />
          </FormField>
        </form>
      </Modal>

      {/* Calculate Confirmation */}
      <ConfirmDialog
        open={Boolean(pendingCalc)}
        onClose={() => !calculating && setPendingCalc(null)}
        onConfirm={handleConfirmCalc}
        loading={calculating}
        variant="primary"
        title="Calculate Period Pay?"
        description={
          pendingCalc
            ? `Calculate pending pay for ${operatorMap[pendingCalc.operator_id]?.full_name || 'operator'} from ${pendingCalc.period_start} to ${pendingCalc.period_end}? The backend will sum completed job hours and apply their configured hourly rate.`
            : ''
        }
        confirmLabel="Calculate Pay"
      />

      {/* Approve / Mark Paid Confirmation (Admin only) */}
      <ConfirmDialog
        open={Boolean(pendingAction)}
        onClose={() => !actionBusy && setPendingAction(null)}
        onConfirm={handleConfirmAction}
        loading={actionBusy}
        variant="primary"
        title={
          pendingAction?.type === 'approve'
            ? 'Approve Operator Pay?'
            : 'Mark Pay Record as Paid?'
        }
        description={
          pendingAction
            ? `${
                pendingAction.type === 'approve' ? 'Approve' : 'Record payout and mark as paid'
              } for ${operatorMap[pendingAction.record.operator_id]?.full_name || 'operator'} (${formatINR(pendingAction.record.amount, { exact: true })}, current status: ${pendingAction.record.status})?${
                pendingAction.type === 'paid'
                  ? ' The backend will stamp paid_at automatically.'
                  : ''
              }`
            : ''
        }
        confirmLabel={pendingAction?.type === 'approve' ? 'Approve' : 'Mark Paid'}
      />
    </PageTransition>
  )
}
