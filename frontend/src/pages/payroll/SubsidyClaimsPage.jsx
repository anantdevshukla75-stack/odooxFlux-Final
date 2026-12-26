import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { payrollApi } from '../../services/payrollApi'
import { fleetApi } from '../../services/fleetApi'
import { useAsync } from '../../hooks/useAsync'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { SUBSIDY_STATUS_OPTIONS, SUBSIDY_TRANSITIONS } from '../../constants/domain'
import { subsidyClaimCreateSchema } from '../../utils/schemas'
import { formatDate, formatINR } from '../../utils/format'
import { PageTransition } from '../../animations'
import { PageHeader } from '../../components/common/PageHeader'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { StatusBadge } from '../../components/ui/Badge'
import { FormField, Input, Select, Textarea } from '../../components/ui/Input'
import { FormGrid } from '../../components/ui/FormLayout'
import { Modal } from '../../components/ui/Modal'
import { Drawer } from '../../components/ui/Drawer'
import { Pagination } from '../../components/ui/Pagination'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { TableContainer, TableHead, Td, Th, Tr } from '../../components/ui/Table'
import { EmptyState, ErrorState, LoadingRows } from '../../components/common/StateViews'
import {
  IconAlertCircle,
  IconCheckCircle,
  IconInfo,
  IconLandmark,
  IconPlus,
  IconX,
} from '../../components/ui/Icons'

const PAGE_LIMIT = 20

const TIMELINE_STEPS = [
  { key: 'planned', label: 'Planned' },
  { key: 'documents_pending', label: 'Docs Pending' },
  { key: 'submitted', label: 'Submitted' },
  { key: 'approved', label: 'Approved' },
  { key: 'received', label: 'Received' },
]

function shortId(id) {
  return id ? String(id).slice(0, 8) : '—'
}

export function SubsidyClaimsPage() {
  const toast = useToast()
  const { hasRole } = useAuth()
  const isAdmin = hasRole('admin')

  const [statusFilter, setStatusFilter] = useState('')
  const [offset, setOffset] = useState(0)

  const [showCreate, setShowCreate] = useState(false)
  const [createServerError, setCreateServerError] = useState('')

  const [activeClaimId, setActiveClaimId] = useState(null)
  const [drawerError, setDrawerError] = useState('')
  const [receivedInput, setReceivedInput] = useState('')
  const [notesInput, setNotesInput] = useState('')
  const [pendingStatus, setPendingStatus] = useState(null)
  const [updating, setUpdating] = useState(false)

  const claims = useAsync(
    () =>
      payrollApi.listSubsidyClaims({
        status: statusFilter || undefined,
        limit: PAGE_LIMIT,
        offset,
      }),
    [statusFilter, offset],
  )

  const machines = useAsync(() => fleetApi.listMachines({ limit: 100 }), [])

  const machineMap = useMemo(() => {
    const map = {}
    for (const m of machines.data || []) map[m.id] = m
    return map
  }, [machines.data])

  const activeClaim = (claims.data || []).find((c) => c.id === activeClaimId) || null

  const createForm = useForm({
    resolver: zodResolver(subsidyClaimCreateSchema),
    defaultValues: {
      machine_id: '',
      scheme_name: '',
      purchase_amount: '',
      expected_subsidy_percent: '',
      claimed_at: '',
      notes: '',
    },
  })

  const openClaimDrawer = (claim) => {
    setActiveClaimId(claim.id)
    setDrawerError('')
    setReceivedInput(claim.received_amount != null ? String(claim.received_amount) : '')
    setNotesInput(claim.notes || '')
    setPendingStatus(null)
  }

  const onCreate = async (values) => {
    setCreateServerError('')
    try {
      // Never send expected_amount — backend computes it authoritatively
      const created = await payrollApi.createSubsidyClaim({
        machine_id: values.machine_id,
        scheme_name: values.scheme_name.trim(),
        purchase_amount: Number(values.purchase_amount),
        expected_subsidy_percent: Number(values.expected_subsidy_percent),
        claimed_at: values.claimed_at || null,
        notes: values.notes?.trim() || null,
      })
      toast.success(
        `Claim created. Backend-computed expected subsidy: ${formatINR(created.expected_amount)}.`,
        'Claim Created',
      )
      setShowCreate(false)
      claims.refetch()
    } catch (err) {
      if (err?.fieldErrors) {
        Object.entries(err.fieldErrors).forEach(([field, msg]) => {
          createForm.setError(field, { type: 'server', message: msg })
        })
      }
      setCreateServerError(err?.message || 'Unable to create subsidy claim.')
    }
  }

  const handleTransitionRequest = (nextStatus) => {
    setDrawerError('')
    if (nextStatus === 'received') {
      const num = Number(receivedInput)
      if (receivedInput === '' || !Number.isFinite(num) || num < 0) {
        setDrawerError('Enter the actual received subsidy amount before marking received.')
        return
      }
    }
    setPendingStatus(nextStatus)
  }

  const handleConfirmTransition = async () => {
    if (!activeClaim || !pendingStatus) return
    setUpdating(true)
    setDrawerError('')
    try {
      // Never send expected_amount — backend recomputes it on every PATCH
      const payload = {
        status: pendingStatus,
        notes: notesInput.trim() || null,
      }
      if (pendingStatus === 'received') {
        payload.received_amount = Number(receivedInput)
      }
      const updated = await payrollApi.updateSubsidyClaim(activeClaim.id, payload)
      toast.success(`Claim moved to ${updated.status.replace(/_/g, ' ')}.`, 'Claim Updated')
      setPendingStatus(null)
      claims.refetch()
    } catch (err) {
      setPendingStatus(null)
      setDrawerError(err?.message || 'Unable to update claim status.')
      toast.error(err?.message || 'Update failed', err?.code || 'Error')
      if (err?.code === 'INVALID_STATUS_TRANSITION') {
        claims.refetch()
      }
    } finally {
      setUpdating(false)
    }
  }

  const allowedNext = activeClaim ? SUBSIDY_TRANSITIONS[activeClaim.status] || [] : []
  const currentStepIdx = activeClaim
    ? TIMELINE_STEPS.findIndex((s) => s.key === activeClaim.status)
    : -1

  return (
    <PageTransition>
      <PageHeader
        title="Subsidy Claims"
        description="Track machinery subsidy applications, server-computed expected amounts, and payout receipt. Does not submit to external government portals."
        actions={
          isAdmin && (
            <Button
              size="sm"
              icon={<IconPlus className="h-4 w-4" />}
              iconEffect="plus"
              onClick={() => {
                createForm.reset({
                  machine_id: '',
                  scheme_name: '',
                  purchase_amount: '',
                  expected_subsidy_percent: '',
                  claimed_at: '',
                  notes: '',
                })
                setCreateServerError('')
                setShowCreate(true)
              }}
            >
              New Subsidy Claim
            </Button>
          )
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-border-subtle p-4 sm:flex-row sm:items-center">
          <Select
            aria-label="Filter claims by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value)
              setOffset(0)
            }}
            className="w-full sm:w-52"
          >
            <option value="">All statuses</option>
            {SUBSIDY_STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>

          {statusFilter && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setStatusFilter('')
                setOffset(0)
              }}
            >
              <IconX className="h-3.5 w-3.5" />
              Clear
            </Button>
          )}
        </div>

        {claims.loading ? (
          <LoadingRows rows={5} />
        ) : claims.error ? (
          <div className="p-5">
            <ErrorState
              title={
                claims.error.status === 403
                  ? 'Access denied'
                  : 'Could not load subsidy claims'
              }
              error={claims.error}
              onRetry={claims.refetch}
            />
          </div>
        ) : !claims.data?.length ? (
          <EmptyState
            icon={IconLandmark}
            title="No subsidy claims found"
            description={
              statusFilter
                ? 'Try clearing your status filter.'
                : 'Track equipment subsidy eligibility and payouts here.'
            }
            action={
              isAdmin && !statusFilter ? (
                <Button size="sm" onClick={() => setShowCreate(true)}>
                  <IconPlus className="h-4 w-4" />
                  New Subsidy Claim
                </Button>
              ) : null
            }
          />
        ) : (
          <>
            <TableContainer>
              <TableHead>
                <tr>
                  <Th>Scheme &amp; Machine</Th>
                  <Th align="right">Purchase Amt</Th>
                  <Th align="right">%</Th>
                  <Th align="right">Expected Subsidy</Th>
                  <Th align="right">Received</Th>
                  <Th>Claim Date</Th>
                  <Th>Status</Th>
                  <Th align="right">Action</Th>
                </tr>
              </TableHead>
              <tbody>
                {claims.data.map((c) => {
                  const mac = machineMap[c.machine_id]
                  return (
                    <Tr key={c.id} onClick={() => openClaimDrawer(c)}>
                      <Td>
                        <p className="font-semibold text-charcoal">{c.scheme_name}</p>
                        <p className="font-mono text-[11px] text-charcoal-subtle">
                          {mac ? `${mac.asset_code} · ${mac.name}` : shortId(c.machine_id)}
                        </p>
                      </Td>
                      <Td align="right" className="tabular-nums text-charcoal-muted">
                        {formatINR(c.purchase_amount)}
                      </Td>
                      <Td align="right" className="tabular-nums text-charcoal-muted">
                        {c.expected_subsidy_percent}%
                      </Td>
                      <Td align="right" className="font-semibold text-forest-800 tabular-nums">
                        {formatINR(c.expected_amount)}
                      </Td>
                      <Td align="right" className="tabular-nums">
                        {c.received_amount != null ? formatINR(c.received_amount) : '—'}
                      </Td>
                      <Td className="text-xs whitespace-nowrap text-charcoal-muted">
                        {c.claimed_at ? formatDate(c.claimed_at) : '—'}
                      </Td>
                      <Td>
                        <StatusBadge status={c.status} />
                      </Td>
                      <Td align="right">
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={(e) => {
                            e.stopPropagation()
                            openClaimDrawer(c)
                          }}
                        >
                          {isAdmin ? 'Manage' : 'View'}
                        </Button>
                      </Td>
                    </Tr>
                  )
                })}
              </tbody>
            </TableContainer>

            <Pagination
              offset={offset}
              limit={PAGE_LIMIT}
              count={claims.data?.length || 0}
              total={claims.data?.total ?? null}
              onChange={setOffset}
            />
          </>
        )}
      </Card>

      {/* Create Subsidy Claim Modal (Admin only) */}
      <Modal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="New Subsidy Claim"
        description="Expected subsidy amount is always calculated server-side from purchase amount × percentage."
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              type="submit"
              form="subsidy-create-form"
              loading={createForm.formState.isSubmitting}
              icon={<IconCheckCircle className="h-4 w-4" />}
            >
              Create Claim
            </Button>
          </>
        }
      >
        <form
          id="subsidy-create-form"
          onSubmit={createForm.handleSubmit(onCreate)}
          noValidate
          className="space-y-4"
        >
          {createServerError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-status-danger-border bg-status-danger-bg px-3 py-2 text-xs text-status-danger"
            >
              <IconAlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{createServerError}</span>
            </div>
          )}

          <FormField
            label="Machine"
            htmlFor="sc-machine"
            required
            error={createForm.formState.errors.machine_id?.message}
          >
            <Select
              id="sc-machine"
              error={Boolean(createForm.formState.errors.machine_id)}
              {...createForm.register('machine_id')}
            >
              <option value="">Select machine…</option>
              {(machines.data || []).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.asset_code} — {m.name}
                </option>
              ))}
            </Select>
          </FormField>

          <FormField
            label="Scheme Name"
            htmlFor="sc-scheme"
            required
            error={createForm.formState.errors.scheme_name?.message}
          >
            <Input
              id="sc-scheme"
              placeholder="e.g. Agricultural Mechanisation Subsidy"
              error={Boolean(createForm.formState.errors.scheme_name)}
              {...createForm.register('scheme_name')}
            />
          </FormField>

          <FormGrid>
            <FormField
              label="Purchase Amount (INR)"
              htmlFor="sc-purchase"
              required
              error={createForm.formState.errors.purchase_amount?.message}
            >
              <Input
                id="sc-purchase"
                type="number"
                min="1"
                step="0.01"
                prefix="₹"
                error={Boolean(createForm.formState.errors.purchase_amount)}
                {...createForm.register('purchase_amount')}
              />
            </FormField>

            <FormField
              label="Expected Subsidy (%)"
              htmlFor="sc-pct"
              required
              error={createForm.formState.errors.expected_subsidy_percent?.message}
            >
              <Input
                id="sc-pct"
                type="number"
                min="0"
                max="100"
                step="0.1"
                suffix="%"
                error={Boolean(createForm.formState.errors.expected_subsidy_percent)}
                {...createForm.register('expected_subsidy_percent')}
              />
            </FormField>
          </FormGrid>

          <FormField label="Claim Date (optional)" htmlFor="sc-date">
            <Input id="sc-date" type="date" {...createForm.register('claimed_at')} />
          </FormField>

          <FormField label="Notes (optional)" htmlFor="sc-notes">
            <Textarea
              id="sc-notes"
              rows={2}
              placeholder="Document checklist, application reference…"
              {...createForm.register('notes')}
            />
          </FormField>

          <div className="flex items-start gap-2 rounded-lg border border-sage-200 bg-sage-50 p-2.5 text-[11px] text-charcoal-muted">
            <IconInfo className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest-700" />
            <span>
              Tracker only — this application does not submit claims directly to government
              portals.
            </span>
          </div>
        </form>
      </Modal>

      {/* Claim Detail & Status Workflow Drawer */}
      <Drawer
        open={Boolean(activeClaim)}
        onClose={() => !updating && setActiveClaimId(null)}
        title={activeClaim?.scheme_name || 'Subsidy Claim'}
        description={
          activeClaim
            ? machineMap[activeClaim.machine_id]
              ? `${machineMap[activeClaim.machine_id].name} (${machineMap[activeClaim.machine_id].asset_code})`
              : shortId(activeClaim.machine_id)
            : ''
        }
        size="lg"
      >
        {activeClaim && (
          <div className="space-y-5">
            {/* Step timeline */}
            <ol className="flex items-center gap-2 overflow-x-auto rounded-xl border border-border-subtle bg-canvas p-3">
              {TIMELINE_STEPS.map((step, idx) => {
                const done = currentStepIdx >= 0 && idx < currentStepIdx
                const current = activeClaim.status === step.key
                return (
                  <li key={step.key} className="flex shrink-0 items-center gap-1.5 text-[11px]">
                    <span
                      className={
                        done || current
                          ? 'flex h-5 w-5 items-center justify-center rounded-full bg-forest-800 text-[10px] font-bold text-white dark:text-[#071A11]'
                          : 'flex h-5 w-5 items-center justify-center rounded-full bg-sage-100 text-[10px] font-semibold text-charcoal-subtle'
                      }
                    >
                      {idx + 1}
                    </span>
                    <span
                      className={
                        current
                          ? 'font-semibold text-charcoal'
                          : done
                            ? 'text-charcoal-muted'
                            : 'text-charcoal-subtle'
                      }
                    >
                      {step.label}
                    </span>
                  </li>
                )
              })}
            </ol>

            {/* Summary */}
            <dl className="grid grid-cols-2 gap-4 rounded-xl border border-border-subtle bg-surface p-4 text-xs">
              <div>
                <dt className="text-charcoal-subtle">Status</dt>
                <dd className="mt-1">
                  <StatusBadge status={activeClaim.status} />
                </dd>
              </div>
              <div>
                <dt className="text-charcoal-subtle">Claim Date</dt>
                <dd className="mt-1 font-medium text-charcoal">
                  {activeClaim.claimed_at ? formatDate(activeClaim.claimed_at) : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-charcoal-subtle">Purchase Amount</dt>
                <dd className="mt-1 font-semibold text-charcoal tabular-nums">
                  {formatINR(activeClaim.purchase_amount, { exact: true })}
                </dd>
              </div>
              <div>
                <dt className="text-charcoal-subtle">Subsidy Percent</dt>
                <dd className="mt-1 font-semibold text-charcoal tabular-nums">
                  {activeClaim.expected_subsidy_percent}%
                </dd>
              </div>
              <div>
                <dt className="text-charcoal-subtle">Expected Amount (Server)</dt>
                <dd className="mt-1 font-display text-base font-bold text-forest-800 tabular-nums">
                  {formatINR(activeClaim.expected_amount, { exact: true })}
                </dd>
              </div>
              <div>
                <dt className="text-charcoal-subtle">Received Amount</dt>
                <dd className="mt-1 font-display text-base font-bold text-charcoal tabular-nums">
                  {activeClaim.received_amount != null
                    ? formatINR(activeClaim.received_amount, { exact: true })
                    : 'Not received'}
                </dd>
              </div>
            </dl>

            {drawerError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-status-danger-border bg-status-danger-bg px-3 py-2 text-xs text-status-danger"
              >
                <IconAlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{drawerError}</span>
              </div>
            )}

            {isAdmin && allowedNext.length > 0 && (
              <div className="space-y-3 rounded-xl border border-border-subtle bg-surface p-4">
                <p className="text-xs font-semibold text-charcoal">Update Status</p>

                {allowedNext.includes('received') && (
                  <FormField
                    label="Actual Received Amount (INR)"
                    htmlFor="sc-received"
                    required
                    hint="Required when moving to received. Do not assume expected amount."
                  >
                    <Input
                      id="sc-received"
                      type="number"
                      min="0"
                      step="0.01"
                      prefix="₹"
                      value={receivedInput}
                      onChange={(e) => setReceivedInput(e.target.value)}
                      placeholder="Enter exact amount credited"
                    />
                  </FormField>
                )}

                <FormField label="Notes" htmlFor="sc-upd-notes">
                  <Textarea
                    id="sc-upd-notes"
                    rows={2}
                    value={notesInput}
                    onChange={(e) => setNotesInput(e.target.value)}
                    placeholder="Application remarks, approval number, rejection reason…"
                  />
                </FormField>

                <div className="flex flex-wrap gap-2">
                  {allowedNext.map((next) => (
                    <Button
                      key={next}
                      size="sm"
                      variant={
                        next === 'received'
                          ? 'success'
                          : next === 'rejected'
                            ? 'dangerOutline'
                            : 'primary'
                      }
                      disabled={updating}
                      onClick={() => handleTransitionRequest(next)}
                    >
                      Move to {next.replace(/_/g, ' ')}
                    </Button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Drawer>

      <ConfirmDialog
        open={Boolean(pendingStatus)}
        onClose={() => !updating && setPendingStatus(null)}
        onConfirm={handleConfirmTransition}
        loading={updating}
        variant={pendingStatus === 'rejected' ? 'danger' : 'primary'}
        title={`Move claim to ${pendingStatus?.replace(/_/g, ' ')}?`}
        description={
          pendingStatus === 'received'
            ? `Record received amount of ${formatINR(receivedInput, { exact: true })} and mark this subsidy claim as received?`
            : `Update claim status from ${activeClaim?.status?.replace(/_/g, ' ')} to ${pendingStatus?.replace(/_/g, ' ')}.`
        }
        confirmLabel="Confirm Update"
      />
    </PageTransition>
  )
}
