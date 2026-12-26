import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toolApi } from '../../services/toolApi'
import { farmerApi } from '../../services/farmerApi'
import { useAsync } from '../../hooks/useAsync'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import {
  TOOL_RENTAL_STATUS_OPTIONS,
  TOOL_STATUS_OPTIONS,
} from '../../constants/domain'
import { toolCreateSchema, toolUpdateSchema } from '../../utils/schemas'
import { formatDateTime, formatINR } from '../../utils/format'
import { PageTransition } from '../../animations'
import { PageHeader } from '../../components/common/PageHeader'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Badge, StatusBadge } from '../../components/ui/Badge'
import { FormField, Input, SearchInput, Select } from '../../components/ui/Input'
import { FormGrid } from '../../components/ui/FormLayout'
import { Modal } from '../../components/ui/Modal'
import { Pagination } from '../../components/ui/Pagination'
import { Tabs } from '../../components/ui/Tabs'
import { TableContainer, TableHead, Td, Th, Tr } from '../../components/ui/Table'
import { EmptyState, ErrorState, LoadingRows } from '../../components/common/StateViews'
import { IssueToolDrawer } from './IssueToolDrawer'
import {
  IconAlertCircle,
  IconArrowRight,
  IconCheckCircle,
  IconClipboardList,
  IconEdit,
  IconPlus,
  IconWrench,
} from '../../components/ui/Icons'

const PAGE_LIMIT = 20

function shortId(id) {
  return id ? String(id).slice(0, 8) : '—'
}

export function ToolsPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const { hasRole } = useAuth()
  const canManage = hasRole('admin', 'manager')
  const canUpdate = hasRole('admin', 'manager', 'mechanic')

  const [tab, setTab] = useState('inventory') // 'inventory' | 'active' | 'rentals'
  const [search, setSearch] = useState('')
  const [toolStatus, setToolStatus] = useState('')
  const [toolOffset, setToolOffset] = useState(0)

  const [rentalStatus, setRentalStatus] = useState('')
  const [rentalOffset, setRentalOffset] = useState(0)

  // Primary paginated lists
  const tools = useAsync(
    () =>
      toolApi.listTools({
        status: toolStatus || undefined,
        limit: PAGE_LIMIT,
        offset: toolOffset,
      }),
    [toolStatus, toolOffset],
  )

  const rentals = useAsync(
    () =>
      toolApi.listRentals({
        status: tab === 'rentals' ? rentalStatus || undefined : undefined,
        limit: PAGE_LIMIT,
        offset: rentalOffset,
      }),
    [tab, rentalStatus, rentalOffset],
  )

  // Lookup lists for resolving tool names/codes and farmer names on rental rows
  const allTools = useAsync(() => toolApi.listTools({ limit: 100 }), [])
  const farmers = useAsync(() => farmerApi.listFarmers({ limit: 100 }), [])

  const toolMap = useMemo(() => {
    const map = {}
    for (const t of allTools.data || []) map[t.id] = t
    return map
  }, [allTools.data])

  const farmerMap = useMemo(() => {
    const map = {}
    for (const f of farmers.data || []) map[f.id] = f
    return map
  }, [farmers.data])

  // Summary counts from full tools lookup
  const toolCounts = useMemo(() => {
    const list = allTools.data || []
    return {
      total: allTools.data?.total ?? list.length,
      available: list.filter((t) => t.status === 'available').length,
      issued: list.filter((t) => t.status === 'issued').length,
      repair: list.filter((t) => t.status === 'repair').length,
    }
  }, [allTools.data])

  // Map tool_id -> active rental (issued / overdue) so inventory rows show current renter
  const activeRentalByTool = useMemo(() => {
    const map = {}
    for (const r of rentals.data || []) {
      if (r.status === 'issued' || r.status === 'overdue') {
        map[r.tool_id] = r
      }
    }
    return map
  }, [rentals.data])

  const visibleTools = useMemo(() => {
    const list = tools.data || []
    const q = search.trim().toLowerCase()
    if (!q) return list
    return list.filter(
      (t) =>
        t.name?.toLowerCase().includes(q) ||
        t.asset_code?.toLowerCase().includes(q) ||
        t.condition?.toLowerCase().includes(q),
    )
  }, [tools.data, search])

  const visibleRentals = useMemo(() => {
    const list = rentals.data || []
    if (tab === 'active') {
      return list.filter((r) => r.status === 'issued' || r.status === 'overdue')
    }
    return list
  }, [rentals.data, tab])

  // Modals / Drawer state
  const [showCreate, setShowCreate] = useState(false)
  const [createServerError, setCreateServerError] = useState('')
  const [editingTool, setEditingTool] = useState(null)
  const [editServerError, setEditServerError] = useState('')
  const [issueDrawerOpen, setIssueDrawerOpen] = useState(false)
  const [issueToolId, setIssueToolId] = useState('')

  const createForm = useForm({
    resolver: zodResolver(toolCreateSchema),
    defaultValues: {
      asset_code: '',
      name: '',
      condition: 'Good',
      daily_rate: 300,
      default_deposit: '',
    },
  })

  const editForm = useForm({
    resolver: zodResolver(toolUpdateSchema),
    defaultValues: {
      name: '',
      condition: 'Good',
      daily_rate: 0,
      default_deposit: '',
      status: 'available',
    },
  })

  const refreshAll = () => {
    tools.refetch()
    allTools.refetch()
    rentals.refetch()
  }

  const openCreateModal = () => {
    createForm.reset({
      asset_code: '',
      name: '',
      condition: 'Good',
      daily_rate: 300,
      default_deposit: '',
    })
    setCreateServerError('')
    setShowCreate(true)
  }

  const openEditModal = (tool) => {
    setEditingTool(tool)
    setEditServerError('')
    editForm.reset({
      name: tool.name,
      condition: tool.condition,
      daily_rate: tool.daily_rate,
      default_deposit: tool.default_deposit != null ? String(tool.default_deposit) : '',
      status: tool.status,
    })
  }

  const openIssueDrawer = (toolId = '') => {
    setIssueToolId(toolId)
    setIssueDrawerOpen(true)
  }

  const onCreateTool = async (values) => {
    setCreateServerError('')
    try {
      const created = await toolApi.createTool({
        asset_code: values.asset_code.trim(),
        name: values.name.trim(),
        condition: values.condition.trim(),
        daily_rate: Number(values.daily_rate),
        default_deposit:
          values.default_deposit === '' || values.default_deposit == null
            ? null
            : Number(values.default_deposit),
      })
      toast.success(`${created.name} (${created.asset_code}) registered.`)
      setShowCreate(false)
      refreshAll()
    } catch (err) {
      if (err?.fieldErrors) {
        Object.entries(err.fieldErrors).forEach(([field, msg]) => {
          createForm.setError(field, { type: 'server', message: msg })
        })
      }
      setCreateServerError(err?.message || 'Unable to register tool.')
    }
  }

  const onUpdateTool = async (values) => {
    if (!editingTool) return
    setEditServerError('')
    try {
      // toolApi.updateTool strips asset_code defensively and never sends it
      const updated = await toolApi.updateTool(editingTool.id, {
        name: values.name.trim(),
        condition: values.condition.trim(),
        daily_rate: Number(values.daily_rate),
        default_deposit:
          values.default_deposit === '' || values.default_deposit == null
            ? null
            : Number(values.default_deposit),
        status: values.status,
      })
      toast.success(`${updated.name} updated.`)
      setEditingTool(null)
      refreshAll()
    } catch (err) {
      if (err?.fieldErrors) {
        Object.entries(err.fieldErrors).forEach(([field, msg]) => {
          editForm.setError(field, { type: 'server', message: msg })
        })
      }
      setEditServerError(err?.message || 'Unable to update tool.')
    }
  }

  return (
    <PageTransition>
      <PageHeader
        title="Small Tools & Deposits"
        description="Track battery sprayers, pumps, and store tools—issue with security deposits and process server-calculated returns and refunds."
        actions={
          canManage && (
            <>
              <Button variant="outline" size="sm" onClick={() => openIssueDrawer('')}>
                <IconArrowRight className="h-4 w-4" />
                Issue Tool
              </Button>
              <Button
                size="sm"
                icon={<IconPlus className="h-4 w-4" />}
                iconEffect="plus"
                onClick={openCreateModal}
              >
                Register Tool
              </Button>
            </>
          )
        }
      />

      {/* Quick KPI Strip */}
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-border-subtle bg-surface px-4 py-3 shadow-[var(--shadow-card)]">
          <p className="text-[11px] font-medium text-charcoal-subtle">Total Tools</p>
          <p className="mt-0.5 font-display text-xl font-bold text-charcoal tabular-nums">
            {allTools.loading ? '—' : toolCounts.total}
          </p>
        </div>
        <div className="rounded-xl border border-border-subtle bg-surface px-4 py-3 shadow-[var(--shadow-card)]">
          <p className="text-[11px] font-medium text-charcoal-subtle">Available</p>
          <p className="mt-0.5 font-display text-xl font-bold text-forest-800 tabular-nums">
            {allTools.loading ? '—' : toolCounts.available}
          </p>
        </div>
        <div className="rounded-xl border border-border-subtle bg-surface px-4 py-3 shadow-[var(--shadow-card)]">
          <p className="text-[11px] font-medium text-charcoal-subtle">Issued</p>
          <p className="mt-0.5 font-display text-xl font-bold text-status-info tabular-nums">
            {allTools.loading ? '—' : toolCounts.issued}
          </p>
        </div>
        <div className="rounded-xl border border-border-subtle bg-surface px-4 py-3 shadow-[var(--shadow-card)]">
          <p className="text-[11px] font-medium text-charcoal-subtle">In Repair</p>
          <p className="mt-0.5 font-display text-xl font-bold text-amber-700 tabular-nums">
            {allTools.loading ? '—' : toolCounts.repair}
          </p>
        </div>
      </div>

      <Card>
        <div className="border-b border-border-subtle px-5 pt-2">
          <Tabs
            variant="underline"
            active={tab}
            onChange={(next) => {
              setTab(next)
              setRentalOffset(0)
            }}
            items={[
              { value: 'inventory', label: 'Tool Inventory', count: tools.data?.total },
              {
                value: 'active',
                label: 'Active Rentals',
                count: (rentals.data || []).filter(
                  (r) => r.status === 'issued' || r.status === 'overdue',
                ).length,
              },
              { value: 'rentals', label: 'All Rentals', count: rentals.data?.total },
            ]}
          />
        </div>

        {/* INVENTORY TAB */}
        {tab === 'inventory' && (
          <>
            <div className="flex flex-col gap-3 border-b border-border-subtle p-4 sm:flex-row sm:items-center">
              <SearchInput
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, asset code, or condition…"
                className="flex-1 sm:max-w-sm"
              />
              <Select
                value={toolStatus}
                onChange={(e) => {
                  setToolStatus(e.target.value)
                  setToolOffset(0)
                }}
                aria-label="Filter tools by status"
                className="w-full sm:w-48"
              >
                <option value="">All statuses</option>
                {TOOL_STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </div>

            {tools.loading ? (
              <LoadingRows rows={5} />
            ) : tools.error ? (
              <div className="p-5">
                <ErrorState
                  title={
                    tools.error.status === 403
                      ? 'Access denied'
                      : 'Could not load small tools'
                  }
                  error={tools.error}
                  onRetry={tools.refetch}
                />
              </div>
            ) : !visibleTools.length ? (
              <EmptyState
                icon={IconWrench}
                title="No tools found"
                description={
                  search || toolStatus
                    ? 'Try clearing your search or status filter.'
                    : 'Register your first battery sprayer, water pump, or small tool.'
                }
                action={
                  canManage && !search && !toolStatus ? (
                    <Button size="sm" onClick={openCreateModal}>
                      <IconPlus className="h-4 w-4" />
                      Register Tool
                    </Button>
                  ) : null
                }
              />
            ) : (
              <>
                <TableContainer>
                  <TableHead>
                    <tr>
                      <Th>Tool</Th>
                      <Th>Condition</Th>
                      <Th align="right">Daily Rate</Th>
                      <Th align="right">Default Deposit</Th>
                      <Th>Status</Th>
                      <Th>Current Rental</Th>
                      <Th align="right">Actions</Th>
                    </tr>
                  </TableHead>
                  <tbody>
                    {visibleTools.map((t) => {
                      const activeRental = activeRentalByTool[t.id]
                      const renter = activeRental ? farmerMap[activeRental.farmer_id] : null
                      return (
                        <Tr key={t.id}>
                          <Td>
                            <p className="font-semibold text-charcoal">{t.name}</p>
                            <p className="font-mono text-[11px] text-charcoal-subtle">
                              {t.asset_code}
                            </p>
                          </Td>
                          <Td className="text-xs text-charcoal-muted">{t.condition || '—'}</Td>
                          <Td align="right" className="font-medium tabular-nums">
                            {formatINR(t.daily_rate)}/day
                          </Td>
                          <Td align="right" className="text-xs text-charcoal-muted tabular-nums">
                            {t.default_deposit != null ? formatINR(t.default_deposit) : '—'}
                          </Td>
                          <Td>
                            <StatusBadge status={t.status} />
                          </Td>
                          <Td className="text-xs">
                            {activeRental ? (
                              <button
                                type="button"
                                onClick={() => navigate(`/tool-rentals/${activeRental.id}`)}
                                className="cursor-pointer text-left hover:underline"
                              >
                                <span className="font-medium text-forest-800">
                                  {renter?.full_name || `Farmer ${shortId(activeRental.farmer_id)}`}
                                </span>
                                {activeRental.status === 'overdue' && (
                                  <Badge tone="danger" className="ml-1.5 px-1.5 py-0 text-[10px]">
                                    Overdue
                                  </Badge>
                                )}
                              </button>
                            ) : (
                              <span className="text-charcoal-subtle">—</span>
                            )}
                          </Td>
                          <Td align="right">
                            <div className="flex items-center justify-end gap-1.5">
                              {canManage && t.status === 'available' && (
                                <Button
                                  size="xs"
                                  variant="primary"
                                  onClick={() => openIssueDrawer(t.id)}
                                >
                                  Issue
                                </Button>
                              )}
                              {canUpdate && (
                                <Button
                                  size="xs"
                                  variant="outline"
                                  onClick={() => openEditModal(t)}
                                >
                                  <IconEdit className="h-3.5 w-3.5" />
                                  Edit
                                </Button>
                              )}
                            </div>
                          </Td>
                        </Tr>
                      )
                    })}
                  </tbody>
                </TableContainer>

                <Pagination
                  offset={toolOffset}
                  limit={PAGE_LIMIT}
                  count={tools.data?.length || 0}
                  total={tools.data?.total ?? null}
                  onChange={setToolOffset}
                />
              </>
            )}
          </>
        )}

        {/* ACTIVE / ALL RENTALS TAB */}
        {(tab === 'active' || tab === 'rentals') && (
          <>
            {tab === 'rentals' && (
              <div className="flex flex-col gap-3 border-b border-border-subtle p-4 sm:flex-row sm:items-center">
                <Select
                  value={rentalStatus}
                  onChange={(e) => {
                    setRentalStatus(e.target.value)
                    setRentalOffset(0)
                  }}
                  aria-label="Filter rentals by status"
                  className="w-full sm:w-52"
                >
                  <option value="">All rental statuses</option>
                  {TOOL_RENTAL_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
              </div>
            )}

            {rentals.loading ? (
              <LoadingRows rows={5} />
            ) : rentals.error ? (
              <div className="p-5">
                <ErrorState
                  title={
                    rentals.error.status === 403
                      ? 'Access denied'
                      : 'Could not load tool rentals'
                  }
                  error={rentals.error}
                  onRetry={rentals.refetch}
                />
              </div>
            ) : !visibleRentals.length ? (
              <EmptyState
                icon={IconClipboardList}
                title={tab === 'active' ? 'No active tool rentals' : 'No tool rentals found'}
                description={
                  tab === 'active'
                    ? 'All issued tools have been returned.'
                    : 'Issue a tool to track deposits, returns, and refunds.'
                }
                action={
                  canManage ? (
                    <Button size="sm" onClick={() => openIssueDrawer('')}>
                      <IconArrowRight className="h-4 w-4" />
                      Issue Tool
                    </Button>
                  ) : null
                }
              />
            ) : (
              <>
                <TableContainer>
                  <TableHead>
                    <tr>
                      <Th>Tool</Th>
                      <Th>Farmer</Th>
                      <Th>Issued (IST)</Th>
                      <Th>Expected Return</Th>
                      <Th align="right">Deposit</Th>
                      <Th align="right">Refund Due</Th>
                      <Th>Status</Th>
                      <Th align="right">Action</Th>
                    </tr>
                  </TableHead>
                  <tbody>
                    {visibleRentals.map((r) => {
                      const tool = toolMap[r.tool_id]
                      const farmer = farmerMap[r.farmer_id]
                      const isOverdue = r.status === 'overdue'
                      return (
                        <Tr
                          key={r.id}
                          onClick={() => navigate(`/tool-rentals/${r.id}`)}
                          className={isOverdue ? 'bg-status-danger-bg/35' : undefined}
                        >
                          <Td>
                            <p className="font-semibold text-charcoal">
                              {tool?.name || `Tool ${shortId(r.tool_id)}`}
                            </p>
                            <p className="font-mono text-[11px] text-charcoal-subtle">
                              {tool?.asset_code || shortId(r.tool_id)}
                            </p>
                          </Td>
                          <Td>
                            <p className="font-medium text-charcoal">
                              {farmer?.full_name || `Farmer ${shortId(r.farmer_id)}`}
                            </p>
                            {farmer?.phone && (
                              <p className="font-mono text-[11px] text-charcoal-subtle">
                                {farmer.phone}
                              </p>
                            )}
                          </Td>
                          <Td className="text-xs text-charcoal-muted">
                            {formatDateTime(r.issued_at)}
                          </Td>
                          <Td
                            className={`text-xs ${
                              isOverdue
                                ? 'font-semibold text-status-danger'
                                : 'text-charcoal-muted'
                            }`}
                          >
                            {formatDateTime(r.expected_return_at)}
                          </Td>
                          <Td align="right" className="font-medium tabular-nums">
                            {formatINR(r.deposit_amount)}
                          </Td>
                          <Td align="right" className="font-semibold tabular-nums">
                            {r.status === 'returned' || r.status === 'closed'
                              ? formatINR(r.refund_due)
                              : '—'}
                          </Td>
                          <Td>
                            <StatusBadge status={r.status} />
                          </Td>
                          <Td align="right">
                            <Button
                              size="xs"
                              variant="outline"
                              onClick={(e) => {
                                e.stopPropagation()
                                navigate(`/tool-rentals/${r.id}`)
                              }}
                            >
                              {r.status === 'returned' && Number(r.refund_due) > 0 && canManage
                                ? 'Refund'
                                : isOverdue && canManage
                                  ? 'Process Return'
                                  : 'Details'}
                            </Button>
                          </Td>
                        </Tr>
                      )
                    })}
                  </tbody>
                </TableContainer>

                <Pagination
                  offset={rentalOffset}
                  limit={PAGE_LIMIT}
                  count={rentals.data?.length || 0}
                  total={rentals.data?.total ?? null}
                  onChange={setRentalOffset}
                />
              </>
            )}
          </>
        )}
      </Card>

      {/* Register Tool Modal (Admin/Manager) */}
      <Modal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Register Small Tool"
        description="Asset code is permanent and cannot be modified later."
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              type="submit"
              form="tool-create-form"
              loading={createForm.formState.isSubmitting}
              icon={<IconCheckCircle className="h-4 w-4" />}
            >
              Register Tool
            </Button>
          </>
        }
      >
        <form
          id="tool-create-form"
          onSubmit={createForm.handleSubmit(onCreateTool)}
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

          <FormGrid>
            <FormField
              label="Asset code"
              htmlFor="tc-code"
              required
              error={createForm.formState.errors.asset_code?.message}
            >
              <Input
                id="tc-code"
                placeholder="e.g. BSP-001"
                error={Boolean(createForm.formState.errors.asset_code)}
                {...createForm.register('asset_code')}
              />
            </FormField>

            <FormField
              label="Condition"
              htmlFor="tc-cond"
              required
              error={createForm.formState.errors.condition?.message}
            >
              <Input
                id="tc-cond"
                placeholder="e.g. Good"
                error={Boolean(createForm.formState.errors.condition)}
                {...createForm.register('condition')}
              />
            </FormField>
          </FormGrid>

          <FormField
            label="Tool name"
            htmlFor="tc-name"
            required
            error={createForm.formState.errors.name?.message}
          >
            <Input
              id="tc-name"
              placeholder="e.g. Battery Sprayer 16L"
              error={Boolean(createForm.formState.errors.name)}
              {...createForm.register('name')}
            />
          </FormField>

          <FormGrid>
            <FormField
              label="Daily rental rate (INR)"
              htmlFor="tc-rate"
              required
              error={createForm.formState.errors.daily_rate?.message}
            >
              <Input
                id="tc-rate"
                type="number"
                min="0"
                step="1"
                prefix="₹"
                error={Boolean(createForm.formState.errors.daily_rate)}
                {...createForm.register('daily_rate')}
              />
            </FormField>

            <FormField
              label="Default deposit (optional)"
              htmlFor="tc-dep"
              error={createForm.formState.errors.default_deposit?.message}
            >
              <Input
                id="tc-dep"
                type="number"
                min="0"
                step="1"
                prefix="₹"
                placeholder="e.g. 1000"
                error={Boolean(createForm.formState.errors.default_deposit)}
                {...createForm.register('default_deposit')}
              />
            </FormField>
          </FormGrid>
        </form>
      </Modal>

      {/* Update Tool Modal (Admin/Manager/Mechanic) */}
      <Modal
        open={Boolean(editingTool)}
        onClose={() => setEditingTool(null)}
        title={`Update ${editingTool?.name || 'Tool'}`}
        description={
          editingTool
            ? `Asset code ${editingTool.asset_code} is read-only and never included in updates.`
            : ''
        }
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setEditingTool(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              type="submit"
              form="tool-edit-form"
              loading={editForm.formState.isSubmitting}
            >
              Save Changes
            </Button>
          </>
        }
      >
        <form
          id="tool-edit-form"
          onSubmit={editForm.handleSubmit(onUpdateTool)}
          noValidate
          className="space-y-4"
        >
          {editServerError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-status-danger-border bg-status-danger-bg px-3 py-2 text-xs text-status-danger"
            >
              <IconAlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{editServerError}</span>
            </div>
          )}

          <FormField label="Asset code (immutable)" htmlFor="te-code">
            <Input id="te-code" value={editingTool?.asset_code || ''} disabled />
          </FormField>

          <FormField
            label="Tool name"
            htmlFor="te-name"
            required
            error={editForm.formState.errors.name?.message}
          >
            <Input
              id="te-name"
              error={Boolean(editForm.formState.errors.name)}
              {...editForm.register('name')}
            />
          </FormField>

          <FormGrid>
            <FormField label="Status" htmlFor="te-status">
              <Select id="te-status" {...editForm.register('status')}>
                {TOOL_STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField
              label="Condition"
              htmlFor="te-cond"
              required
              error={editForm.formState.errors.condition?.message}
            >
              <Input
                id="te-cond"
                error={Boolean(editForm.formState.errors.condition)}
                {...editForm.register('condition')}
              />
            </FormField>
          </FormGrid>

          <FormGrid>
            <FormField
              label="Daily rental rate (INR)"
              htmlFor="te-rate"
              required
              error={editForm.formState.errors.daily_rate?.message}
            >
              <Input
                id="te-rate"
                type="number"
                min="0"
                step="1"
                prefix="₹"
                error={Boolean(editForm.formState.errors.daily_rate)}
                {...editForm.register('daily_rate')}
              />
            </FormField>

            <FormField
              label="Default deposit (optional)"
              htmlFor="te-dep"
              error={editForm.formState.errors.default_deposit?.message}
            >
              <Input
                id="te-dep"
                type="number"
                min="0"
                step="1"
                prefix="₹"
                error={Boolean(editForm.formState.errors.default_deposit)}
                {...editForm.register('default_deposit')}
              />
            </FormField>
          </FormGrid>
        </form>
      </Modal>

      {/* Issue Tool Drawer */}
      <IssueToolDrawer
        open={issueDrawerOpen}
        onClose={() => setIssueDrawerOpen(false)}
        tools={allTools.data || []}
        farmers={farmers.data || []}
        initialToolId={issueToolId}
        onIssued={(created) => {
          refreshAll()
          navigate(`/tool-rentals/${created.id}`)
        }}
      />
    </PageTransition>
  )
}
