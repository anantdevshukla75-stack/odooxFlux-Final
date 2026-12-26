import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toolApi } from '../../services/toolApi'
import { useToast } from '../../context/ToastContext'
import { toolIssueSchema } from '../../utils/schemas'
import { formatDateTime, formatINR, fromISTDateTimeLocal, toISTDateTimeLocal } from '../../utils/format'
import { Drawer } from '../../components/ui/Drawer'
import { Button } from '../../components/ui/Button'
import { FormField, Input, Select, Textarea } from '../../components/ui/Input'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { IconAlertCircle, IconInfo } from '../../components/ui/Icons'

function getDefaultExpectedReturnLocal() {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000)
  return toISTDateTimeLocal(tomorrow.toISOString())
}

export function IssueToolDrawer({
  open,
  onClose,
  tools = [],
  farmers = [],
  initialToolId = '',
  onIssued,
}) {
  const toast = useToast()
  const [serverError, setServerError] = useState('')
  const [pendingValues, setPendingValues] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  const availableTools = tools.filter((t) => t.status === 'available')

  const {
    register,
    handleSubmit,
    watch,
    reset,
    setValue,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(toolIssueSchema),
    defaultValues: {
      tool_id: '',
      farmer_id: '',
      expected_return_local: getDefaultExpectedReturnLocal(),
      deposit_amount: '',
      checkout_condition: 'Good',
      notes: '',
    },
  })

  const selectedToolId = watch('tool_id')
  const selectedFarmerId = watch('farmer_id')
  const depositAmount = watch('deposit_amount')
  const expectedReturnLocal = watch('expected_return_local')

  const selectedTool = availableTools.find((t) => t.id === selectedToolId)
  const selectedFarmer = farmers.find((f) => f.id === selectedFarmerId)

  useEffect(() => {
    if (!open) return
    const preTool = availableTools.find((t) => t.id === initialToolId)
    reset({
      tool_id: preTool ? preTool.id : '',
      farmer_id: '',
      expected_return_local: getDefaultExpectedReturnLocal(),
      deposit_amount: preTool?.default_deposit != null ? String(preTool.default_deposit) : '',
      checkout_condition: preTool?.condition || 'Good',
      notes: '',
    })
    setServerError('')
    setPendingValues(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialToolId, reset])

  const handleToolChange = (e) => {
    const nextId = e.target.value
    setValue('tool_id', nextId, { shouldValidate: true })
    const tool = availableTools.find((t) => t.id === nextId)
    if (tool) {
      if (tool.default_deposit != null) {
        setValue('deposit_amount', String(tool.default_deposit), { shouldValidate: true })
      }
      if (tool.condition) {
        setValue('checkout_condition', tool.condition, { shouldValidate: true })
      }
    }
    setServerError('')
  }

  const onValidate = (values) => {
    setServerError('')
    setPendingValues(values)
  }

  const handleConfirmIssue = async () => {
    if (!pendingValues) return
    setSubmitting(true)
    setServerError('')
    try {
      const payload = {
        tool_id: pendingValues.tool_id,
        farmer_id: pendingValues.farmer_id,
        expected_return_at: fromISTDateTimeLocal(pendingValues.expected_return_local),
        deposit_amount: Number(pendingValues.deposit_amount),
        checkout_condition: pendingValues.checkout_condition.trim(),
        notes: pendingValues.notes?.trim() || null,
      }
      const created = await toolApi.issueTool(payload)
      toast.success(
        `${selectedTool?.name || 'Tool'} issued to ${selectedFarmer?.full_name || 'farmer'} with ${formatINR(created.deposit_amount)} deposit.`,
        'Tool Issued',
      )
      setPendingValues(null)
      onIssued?.(created)
      onClose?.()
    } catch (err) {
      setPendingValues(null)
      if (err?.fieldErrors) {
        Object.entries(err.fieldErrors).forEach(([field, msg]) => {
          const mapped = field === 'expected_return_at' ? 'expected_return_local' : field
          setError(mapped, { type: 'server', message: msg })
        })
      }
      setServerError(err?.message || 'Unable to issue tool. Please check details and try again.')
      toast.error(err?.message || 'Issue failed', err?.code || 'Action failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <Drawer
        open={open}
        onClose={() => !submitting && onClose?.()}
        title="Issue Small Tool"
        description="Select an available tool, farmer, expected return window, and security deposit collected."
        size="md"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button
              size="sm"
              type="submit"
              form="issue-tool-form"
              loading={submitting}
              disabled={!availableTools.length}
            >
              Review &amp; Issue Tool
            </Button>
          </>
        }
      >
        <form
          id="issue-tool-form"
          onSubmit={handleSubmit(onValidate)}
          noValidate
          className="space-y-4"
        >
          {serverError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-status-danger-border bg-status-danger-bg px-3 py-2.5 text-xs text-status-danger"
            >
              <IconAlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{serverError}</span>
            </div>
          )}

          {!availableTools.length && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-100 bg-amber-50/80 px-3 py-2.5 text-xs text-amber-700">
              <IconInfo className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                No tools are currently <strong>available</strong> for issuing. Tools in{' '}
                <em>issued</em>, <em>repair</em>, or <em>retired</em> status cannot be checked out.
              </span>
            </div>
          )}

          <FormField
            label="Tool"
            htmlFor="issue-tool-id"
            required
            error={errors.tool_id?.message}
          >
            <Select
              id="issue-tool-id"
              error={Boolean(errors.tool_id)}
              value={selectedToolId}
              onChange={handleToolChange}
            >
              <option value="">Select available tool…</option>
              {availableTools.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.asset_code} — {t.name} ({formatINR(t.daily_rate)}/day)
                </option>
              ))}
            </Select>
          </FormField>

          <FormField
            label="Farmer"
            htmlFor="issue-farmer-id"
            required
            error={errors.farmer_id?.message}
          >
            <Select
              id="issue-farmer-id"
              error={Boolean(errors.farmer_id)}
              {...register('farmer_id')}
            >
              <option value="">Select farmer…</option>
              {farmers.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.full_name} {f.phone ? `· ${f.phone}` : ''}
                </option>
              ))}
            </Select>
          </FormField>

          <FormField
            label="Expected Return Date & Time (IST)"
            htmlFor="issue-return-at"
            required
            hint="Submitted with +05:30 timezone offset."
            error={errors.expected_return_local?.message}
          >
            <Input
              id="issue-return-at"
              type="datetime-local"
              suffix="IST"
              error={Boolean(errors.expected_return_local)}
              {...register('expected_return_local')}
            />
          </FormField>

          <FormField
            label="Security Deposit Collected (INR)"
            htmlFor="issue-deposit"
            required
            hint={
              selectedTool?.default_deposit != null
                ? `Default deposit for this tool: ${formatINR(selectedTool.default_deposit)}`
                : 'Enter the exact deposit amount collected from the farmer.'
            }
            error={errors.deposit_amount?.message}
          >
            <Input
              id="issue-deposit"
              type="number"
              min="0"
              step="1"
              prefix="₹"
              placeholder="1000"
              error={Boolean(errors.deposit_amount)}
              {...register('deposit_amount')}
            />
          </FormField>

          <FormField
            label="Checkout Condition"
            htmlFor="issue-condition"
            required
            error={errors.checkout_condition?.message}
          >
            <Input
              id="issue-condition"
              placeholder="e.g. Good, no leaks"
              error={Boolean(errors.checkout_condition)}
              {...register('checkout_condition')}
            />
          </FormField>

          <FormField label="Notes" htmlFor="issue-notes" error={errors.notes?.message}>
            <Textarea
              id="issue-notes"
              rows={2}
              placeholder="Optional handover notes, accessories included…"
              {...register('notes')}
            />
          </FormField>

          {(selectedTool || selectedFarmer) && (
            <div className="rounded-xl border border-sage-200 bg-sage-50 p-3.5 text-xs">
              <p className="font-semibold text-charcoal">Checkout Summary</p>
              <dl className="mt-2 space-y-1.5 text-charcoal-muted">
                <div className="flex justify-between gap-2">
                  <dt>Tool</dt>
                  <dd className="font-medium text-charcoal">
                    {selectedTool ? `${selectedTool.asset_code} · ${selectedTool.name}` : '—'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Daily Rate</dt>
                  <dd className="tabular-nums text-charcoal">
                    {selectedTool ? `${formatINR(selectedTool.daily_rate)}/day` : '—'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Farmer</dt>
                  <dd className="font-medium text-charcoal">{selectedFarmer?.full_name || '—'}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Expected Return</dt>
                  <dd className="text-charcoal">
                    {expectedReturnLocal
                      ? formatDateTime(fromISTDateTimeLocal(expectedReturnLocal))
                      : '—'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2 border-t border-border-subtle pt-1.5">
                  <dt className="font-semibold text-charcoal">Deposit to Collect</dt>
                  <dd className="font-display font-bold text-forest-800 tabular-nums">
                    {depositAmount !== '' ? formatINR(depositAmount) : '—'}
                  </dd>
                </div>
              </dl>
            </div>
          )}
        </form>
      </Drawer>

      <ConfirmDialog
        open={Boolean(pendingValues)}
        onClose={() => !submitting && setPendingValues(null)}
        onConfirm={handleConfirmIssue}
        loading={submitting}
        variant="primary"
        title="Confirm Tool Issue?"
        description={
          pendingValues
            ? `Issue ${selectedTool?.name || 'selected tool'} (${selectedTool?.asset_code || ''}) to ${selectedFarmer?.full_name || 'selected farmer'} and record a security deposit of ${formatINR(pendingValues.deposit_amount)}?`
            : ''
        }
        confirmLabel="Confirm & Issue"
      />
    </>
  )
}
