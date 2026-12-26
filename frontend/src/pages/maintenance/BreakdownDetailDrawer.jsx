import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { maintenanceApi } from '../../services/maintenanceApi'
import { sparePartsApi } from '../../services/sparePartsApi'
import { useAsync } from '../../hooks/useAsync'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import {
  BREAKDOWN_SEVERITY_OPTIONS,
  BREAKDOWN_TRANSITIONS,
} from '../../constants/domain'
import { breakdownUpdateSchema, sparePartUsageSchema } from '../../utils/schemas'
import { formatDateTime, formatINR } from '../../utils/format'
import { Drawer } from '../../components/ui/Drawer'
import { Button } from '../../components/ui/Button'
import { StatusBadge } from '../../components/ui/Badge'
import { FormField, Input, Select, Textarea } from '../../components/ui/Input'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import {
  IconAlertCircle,
  IconAlertTriangle,
  IconCheckCircle,
  IconInfo,
  IconPackage,
} from '../../components/ui/Icons'

const TRANSITION_LABELS = {
  in_repair: 'Move to In Repair',
  resolved: 'Mark Resolved',
  closed: 'Close Breakdown',
}

export function BreakdownDetailDrawer({
  breakdown,
  machine,
  open,
  onClose,
  onUpdated,
}) {
  const toast = useToast()
  const { user, hasRole } = useAuth()
  const canUpdate = hasRole('admin', 'manager', 'mechanic')
  const canRecordParts = hasRole('admin', 'mechanic')
  const isMechanic = user?.role === 'mechanic'

  const parts = useAsync(
    () => sparePartsApi.listSpareParts({ limit: 100 }),
    [],
    { immediate: open && canRecordParts },
  )

  const [serverError, setServerError] = useState('')
  const [partsError, setPartsError] = useState('')
  const [pendingStatus, setPendingStatus] = useState(null)
  const [updating, setUpdating] = useState(false)

  const [pendingPartUsage, setPendingPartUsage] = useState(null)
  const [recordingPart, setRecordingPart] = useState(false)
  const [sessionUsages, setSessionUsages] = useState([])

  const updateForm = useForm({
    resolver: zodResolver(breakdownUpdateSchema),
    defaultValues: {
      severity: 'high',
      assigned_mechanic_user_id: '',
      resolution_notes: '',
    },
  })

  const partForm = useForm({
    resolver: zodResolver(sparePartUsageSchema),
    defaultValues: {
      spare_part_id: '',
      quantity_used: 1,
    },
  })

  useEffect(() => {
    if (!open || !breakdown) return
    updateForm.reset({
      severity: breakdown.severity || 'high',
      assigned_mechanic_user_id: breakdown.assigned_mechanic_user_id || '',
      resolution_notes: breakdown.resolution_notes || '',
    })
    partForm.reset({ spare_part_id: '', quantity_used: 1 })
    setServerError('')
    setPartsError('')
    setPendingStatus(null)
    setPendingPartUsage(null)
    setSessionUsages([])
    if (canRecordParts) {
      parts.refetch().catch(() => {})
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, breakdown?.id])

  if (!breakdown) return null

  const allowedNextStatuses = BREAKDOWN_TRANSITIONS[breakdown.status] || []
  const isActive = breakdown.status === 'open' || breakdown.status === 'in_repair'
  const selectedPartId = partForm.watch('spare_part_id')
  const selectedPart = (parts.data || []).find((p) => p.id === selectedPartId)

  const handleSaveDetails = async (values) => {
    setUpdating(true)
    setServerError('')
    try {
      const payload = {
        severity: values.severity,
        resolution_notes: values.resolution_notes?.trim() || null,
      }
      if (values.assigned_mechanic_user_id?.trim()) {
        payload.assigned_mechanic_user_id = values.assigned_mechanic_user_id.trim()
      }
      const updated = await maintenanceApi.updateBreakdown(breakdown.id, payload)
      toast.success('Breakdown details updated.')
      onUpdated?.(updated)
    } catch (err) {
      if (err?.fieldErrors) {
        Object.entries(err.fieldErrors).forEach(([field, msg]) => {
          updateForm.setError(field, { type: 'server', message: msg })
        })
      }
      if (err?.code === 'USER_NOT_FOUND') {
        updateForm.setError('assigned_mechanic_user_id', {
          type: 'server',
          message: err.message || 'User UUID not found.',
        })
      }
      setServerError(err?.message || 'Unable to update breakdown.')
    } finally {
      setUpdating(false)
    }
  }

  const handleConfirmStatusChange = async () => {
    if (!pendingStatus) return
    setUpdating(true)
    setServerError('')
    try {
      const vals = updateForm.getValues()
      const payload = {
        status: pendingStatus,
        severity: vals.severity,
        resolution_notes: vals.resolution_notes?.trim() || null,
      }
      if (vals.assigned_mechanic_user_id?.trim()) {
        payload.assigned_mechanic_user_id = vals.assigned_mechanic_user_id.trim()
      }
      const updated = await maintenanceApi.updateBreakdown(breakdown.id, payload)
      toast.success(
        `Breakdown moved to ${pendingStatus.replace(/_/g, ' ')}.${
          pendingStatus === 'resolved'
            ? ' Machine status refreshed from the backend.'
            : ''
        }`,
        'Status Updated',
      )
      setPendingStatus(null)
      onUpdated?.(updated)
    } catch (err) {
      setPendingStatus(null)
      setServerError(err?.message || 'Invalid status transition.')
      toast.error(err?.message || 'Update failed', err?.code || 'Action failed')
      // Refresh stale breakdown state on conflict
      if (err?.code === 'INVALID_STATUS_TRANSITION') {
        onUpdated?.()
      }
    } finally {
      setUpdating(false)
    }
  }

  const onValidatePartUsage = (values) => {
    setPartsError('')
    setPendingPartUsage(values)
  }

  const handleConfirmPartUsage = async () => {
    if (!pendingPartUsage) return
    setRecordingPart(true)
    setPartsError('')
    try {
      const usage = await maintenanceApi.recordPartUsed(breakdown.id, {
        spare_part_id: pendingPartUsage.spare_part_id,
        quantity_used: Number(pendingPartUsage.quantity_used),
      })
      const partRef = (parts.data || []).find((p) => p.id === usage.spare_part_id)
      setSessionUsages((prev) => [
        { ...usage, part_name: partRef?.name, part_sku: partRef?.sku, unit: partRef?.unit },
        ...prev,
      ])
      setPendingPartUsage(null)
      partForm.reset({ spare_part_id: '', quantity_used: 1 })
      // Refresh inventory from backend — never decrement stock locally
      await parts.refetch()
      onUpdated?.()
      toast.success(
        `Recorded ${usage.quantity_used} ${partRef?.unit || 'unit'}(s) of ${partRef?.name || 'spare part'} at ${formatINR(usage.unit_cost_snapshot, { exact: true })}/unit.`,
        'Part Usage Recorded',
      )
    } catch (err) {
      setPendingPartUsage(null)
      setPartsError(err?.message || 'Unable to record spare-part usage.')
      toast.error(err?.message || 'Usage failed', err?.code || 'Action failed')
      // Refresh stock on conflict so user sees authoritative count
      if (err?.code === 'INSUFFICIENT_STOCK' || err?.code === 'INVALID_STATUS_TRANSITION') {
        parts.refetch().catch(() => {})
        onUpdated?.()
      }
    } finally {
      setRecordingPart(false)
    }
  }

  return (
    <>
      <Drawer
        open={open}
        onClose={() => !updating && !recordingPart && onClose?.()}
        title={machine ? `${machine.name} (${machine.asset_code})` : 'Breakdown Details'}
        description={`Reported ${formatDateTime(breakdown.reported_at)}`}
        size="lg"
      >
        <div className="space-y-5">
          {/* Summary */}
          <div className="rounded-xl border border-border-subtle bg-canvas p-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={breakdown.status} />
              <StatusBadge status={breakdown.severity} dot={false} />
              {breakdown.job_id && (
                <Link
                  to={`/jobs/${breakdown.job_id}`}
                  className="ml-auto font-mono text-xs text-forest-800 hover:underline"
                >
                  View linked job
                </Link>
              )}
            </div>
            <p className="mt-3 text-sm leading-relaxed text-charcoal">
              {breakdown.description}
            </p>
            <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-border-subtle pt-3 text-xs">
              <div>
                <dt className="text-charcoal-subtle">Machine Status</dt>
                <dd className="mt-1">
                  {machine ? <StatusBadge status={machine.status} /> : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-charcoal-subtle">Resolved At</dt>
                <dd className="mt-1 text-charcoal">
                  {breakdown.resolved_at ? formatDateTime(breakdown.resolved_at) : '—'}
                </dd>
              </div>
            </dl>
          </div>

          {serverError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-status-danger-border bg-status-danger-bg px-3 py-2.5 text-xs text-status-danger"
            >
              <IconAlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{serverError}</span>
            </div>
          )}

          {/* Lifecycle Actions */}
          {canUpdate && allowedNextStatuses.length > 0 && (
            <div className="space-y-2 rounded-xl border border-border-subtle bg-surface p-4">
              <p className="text-xs font-semibold text-charcoal">Status Transition</p>
              <p className="text-[11px] text-charcoal-subtle">
                Flow: open → in repair → resolved → closed (open → resolved allowed for quick
                fixes). Resolving returns the machine to service if no other breakdown is active.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {allowedNextStatuses.map((next) => (
                  <Button
                    key={next}
                    size="sm"
                    variant={next === 'resolved' ? 'success' : next === 'in_repair' ? 'amber' : 'outline'}
                    disabled={updating}
                    onClick={() => setPendingStatus(next)}
                    icon={<IconCheckCircle className="h-3.5 w-3.5" />}
                  >
                    {TRANSITION_LABELS[next] || next}
                  </Button>
                ))}
              </div>
            </div>
          )}

          {/* Edit Details & Mechanic Assignment */}
          {canUpdate && (
            <form
              onSubmit={updateForm.handleSubmit(handleSaveDetails)}
              noValidate
              className="space-y-3 rounded-xl border border-border-subtle bg-surface p-4"
            >
              <p className="text-xs font-semibold text-charcoal">Assignment &amp; Notes</p>

              <FormField label="Severity" htmlFor="bd-sev">
                <Select id="bd-sev" {...updateForm.register('severity')}>
                  {BREAKDOWN_SEVERITY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
              </FormField>

              <FormField
                label="Assigned Mechanic User ID (UUID)"
                htmlFor="bd-mech"
                hint="Backend does not expose a /users directory endpoint yet; paste a mechanic UUID or click Assign to me."
                error={updateForm.formState.errors.assigned_mechanic_user_id?.message}
              >
                <div className="flex gap-2">
                  <Input
                    id="bd-mech"
                    placeholder="Optional user UUID"
                    className="font-mono text-xs"
                    error={Boolean(updateForm.formState.errors.assigned_mechanic_user_id)}
                    {...updateForm.register('assigned_mechanic_user_id')}
                  />
                  {isMechanic && user?.id && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        updateForm.setValue('assigned_mechanic_user_id', user.id, {
                          shouldValidate: true,
                        })
                      }
                    >
                      Assign to me
                    </Button>
                  )}
                </div>
              </FormField>

              <FormField label="Resolution Notes" htmlFor="bd-notes">
                <Textarea
                  id="bd-notes"
                  rows={3}
                  placeholder="Diagnosis, repair steps, testing notes…"
                  {...updateForm.register('resolution_notes')}
                />
              </FormField>

              <Button type="submit" size="sm" variant="outline" loading={updating}>
                Save Details
              </Button>
            </form>
          )}

          {/* Record Spare Parts Used (Admin / Mechanic, active breakdowns only) */}
          {canRecordParts && isActive && (
            <div className="space-y-3 rounded-xl border border-border-subtle bg-surface p-4">
              <div className="flex items-center gap-2">
                <IconPackage className="h-4 w-4 text-forest-700" />
                <p className="text-xs font-semibold text-charcoal">Record Spare Parts Used</p>
              </div>
              <p className="text-[11px] text-charcoal-subtle">
                Stock is verified and decremented transactionally on the backend with unit cost
                snapshotted at use time.
              </p>

              {partsError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-status-danger-border bg-status-danger-bg px-3 py-2 text-xs text-status-danger"
                >
                  <IconAlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{partsError}</span>
                </div>
              )}

              <form
                onSubmit={partForm.handleSubmit(onValidatePartUsage)}
                noValidate
                className="space-y-3"
              >
                <FormField
                  label="Spare Part"
                  htmlFor="pu-part"
                  required
                  error={partForm.formState.errors.spare_part_id?.message}
                >
                  <Select
                    id="pu-part"
                    error={Boolean(partForm.formState.errors.spare_part_id)}
                    {...partForm.register('spare_part_id')}
                  >
                    <option value="">Select spare part…</option>
                    {(parts.data || []).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.sku} — {p.name} ({p.quantity_on_hand} {p.unit} on hand ·{' '}
                        {formatINR(p.unit_cost)}/{p.unit})
                      </option>
                    ))}
                  </Select>
                </FormField>

                <FormField
                  label="Quantity Used"
                  htmlFor="pu-qty"
                  required
                  hint={
                    selectedPart
                      ? `Current backend stock: ${selectedPart.quantity_on_hand} ${selectedPart.unit}(s)`
                      : undefined
                  }
                  error={partForm.formState.errors.quantity_used?.message}
                >
                  <Input
                    id="pu-qty"
                    type="number"
                    min="0.01"
                    step="0.5"
                    inputMode="decimal"
                    suffix={selectedPart?.unit || 'unit'}
                    error={Boolean(partForm.formState.errors.quantity_used)}
                    {...partForm.register('quantity_used')}
                  />
                </FormField>

                <Button
                  type="submit"
                  size="sm"
                  loading={recordingPart}
                  icon={<IconPackage className="h-3.5 w-3.5" />}
                >
                  Review &amp; Deduct Part
                </Button>
              </form>

              {sessionUsages.length > 0 && (
                <div className="border-t border-border-subtle pt-3">
                  <p className="text-[11px] font-semibold text-charcoal-subtle">
                    Recorded this session
                  </p>
                  <ul className="mt-2 space-y-1.5 text-xs">
                    {sessionUsages.map((u) => (
                      <li
                        key={u.id}
                        className="flex items-center justify-between rounded-lg bg-canvas px-3 py-2"
                      >
                        <span className="font-medium text-charcoal">
                          {u.part_sku || u.spare_part_id.slice(0, 8)} — {u.quantity_used}{' '}
                          {u.unit || 'unit'}(s)
                        </span>
                        <span className="tabular-nums text-charcoal-muted">
                          {formatINR(u.unit_cost_snapshot, { exact: true })}/unit
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex items-start gap-2 rounded-lg bg-sage-50 p-2 text-[11px] text-charcoal-subtle">
                <IconInfo className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  Historical parts-used rows are reflected in the Machine Running Cost summary; no
                  list endpoint exists for past usage items per breakdown.
                </span>
              </div>
            </div>
          )}

          {!isActive && (
            <div className="flex items-start gap-2 rounded-lg border border-border-subtle bg-canvas p-3 text-xs text-charcoal-muted">
              <IconAlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                Spare parts can only be recorded while a breakdown is <strong>open</strong> or{' '}
                <strong>in repair</strong>.
              </span>
            </div>
          )}
        </div>
      </Drawer>

      <ConfirmDialog
        open={Boolean(pendingStatus)}
        onClose={() => !updating && setPendingStatus(null)}
        onConfirm={handleConfirmStatusChange}
        loading={updating}
        variant={pendingStatus === 'resolved' ? 'primary' : 'primary'}
        title={`Move breakdown to ${pendingStatus?.replace(/_/g, ' ')}?`}
        description={
          pendingStatus === 'resolved'
            ? 'The backend will return the machine to available status automatically if no other open or in-repair breakdown exists.'
            : `Update breakdown status from ${breakdown.status.replace(/_/g, ' ')} to ${pendingStatus?.replace(/_/g, ' ')}.`
        }
        confirmLabel={TRANSITION_LABELS[pendingStatus] || 'Confirm'}
      />

      <ConfirmDialog
        open={Boolean(pendingPartUsage)}
        onClose={() => !recordingPart && setPendingPartUsage(null)}
        onConfirm={handleConfirmPartUsage}
        loading={recordingPart}
        variant="primary"
        title="Confirm Spare Part Usage?"
        description={
          pendingPartUsage
            ? `Deduct ${pendingPartUsage.quantity_used} ${selectedPart?.unit || 'unit'}(s) of ${selectedPart?.name || 'selected part'} (${selectedPart?.sku || ''}) from inventory? Stock is checked atomically on the backend.`
            : ''
        }
        confirmLabel="Record Usage"
      />
    </>
  )
}
