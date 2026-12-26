import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { sparePartsApi } from '../../services/sparePartsApi'
import { useAsync } from '../../hooks/useAsync'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { sparePartCreateSchema } from '../../utils/schemas'
import { formatDateTime, formatINR } from '../../utils/format'
import { PageTransition } from '../../animations'
import { PageHeader } from '../../components/common/PageHeader'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { FormField, Input } from '../../components/ui/Input'
import { FormGrid } from '../../components/ui/FormLayout'
import { Modal } from '../../components/ui/Modal'
import { Pagination } from '../../components/ui/Pagination'
import { Tabs } from '../../components/ui/Tabs'
import { TableContainer, TableHead, Td, Th, Tr } from '../../components/ui/Table'
import { EmptyState, ErrorState, LoadingRows } from '../../components/common/StateViews'
import {
  IconAlertCircle,
  IconAlertTriangle,
  IconCheckCircle,
  IconPackage,
  IconPlus,
} from '../../components/ui/Icons'

const PAGE_LIMIT = 20

export function SparePartsPage() {
  const toast = useToast()
  const { hasRole } = useAuth()
  const canCreate = hasRole('admin', 'mechanic')

  const [view, setView] = useState('all') // 'all' | 'low'
  const [offset, setOffset] = useState(0)
  const [showCreate, setShowCreate] = useState(false)
  const [serverError, setServerError] = useState('')

  const parts = useAsync(
    () =>
      sparePartsApi.listSpareParts({
        low_stock: view === 'low' ? true : undefined,
        limit: PAGE_LIMIT,
        offset,
      }),
    [view, offset],
  )

  // Authoritative backend low-stock set (never compute threshold locally)
  const lowStockList = useAsync(
    () => sparePartsApi.listSpareParts({ low_stock: true, limit: 100 }),
    [],
  )

  const lowStockIds = useMemo(() => {
    const set = new Set()
    for (const p of lowStockList.data || []) set.add(p.id)
    return set
  }, [lowStockList.data])

  const createForm = useForm({
    resolver: zodResolver(sparePartCreateSchema),
    defaultValues: {
      sku: '',
      name: '',
      unit: 'pcs',
      quantity_on_hand: 0,
      reorder_level: 2,
      unit_cost: 0,
    },
  })

  const openCreateModal = () => {
    createForm.reset({
      sku: '',
      name: '',
      unit: 'pcs',
      quantity_on_hand: 0,
      reorder_level: 2,
      unit_cost: 0,
    })
    setServerError('')
    setShowCreate(true)
  }

  const onCreate = async (values) => {
    setServerError('')
    try {
      const created = await sparePartsApi.createSparePart({
        sku: values.sku.trim(),
        name: values.name.trim(),
        unit: values.unit.trim(),
        quantity_on_hand: Number(values.quantity_on_hand),
        reorder_level: Number(values.reorder_level),
        unit_cost: Number(values.unit_cost),
      })
      toast.success(`${created.name} (${created.sku}) added to inventory.`)
      setShowCreate(false)
      parts.refetch()
      lowStockList.refetch()
    } catch (err) {
      if (err?.fieldErrors) {
        Object.entries(err.fieldErrors).forEach(([field, msg]) => {
          createForm.setError(field, { type: 'server', message: msg })
        })
      }
      setServerError(err?.message || 'Unable to add spare part.')
    }
  }

  return (
    <PageTransition>
      <PageHeader
        title="Spare Parts Inventory"
        description="Monitor stock quantities, reorder alerts from the backend, and unit costs snapshotted during breakdown repairs."
        actions={
          canCreate && (
            <Button
              size="sm"
              icon={<IconPlus className="h-4 w-4" />}
              iconEffect="plus"
              onClick={openCreateModal}
            >
              Add Spare Part
            </Button>
          )
        }
      />

      {/* Summary Banner */}
      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-border-subtle bg-surface px-4 py-3 shadow-[var(--shadow-card)]">
          <p className="text-[11px] font-medium text-charcoal-subtle">Tracked SKUs</p>
          <p className="mt-0.5 font-display text-2xl font-bold text-charcoal tabular-nums">
            {view === 'all' && parts.data?.total != null ? parts.data.total : '—'}
          </p>
        </div>
        <div className="rounded-xl border border-amber-100 bg-amber-50/70 px-4 py-3">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-medium text-amber-700">Low-Stock Alerts</p>
            <IconAlertTriangle className="h-4 w-4 text-amber-700" />
          </div>
          <p className="mt-0.5 font-display text-2xl font-bold text-amber-700 tabular-nums">
            {lowStockList.loading ? '—' : lowStockList.data?.total ?? 0}
          </p>
        </div>
      </div>

      <Card>
        <div className="border-b border-border-subtle px-5 pt-2">
          <Tabs
            variant="underline"
            active={view}
            onChange={(next) => {
              setView(next)
              setOffset(0)
            }}
            items={[
              { value: 'all', label: 'All Parts', count: view === 'all' ? parts.data?.total : undefined },
              { value: 'low', label: 'Low Stock Only', count: lowStockList.data?.total ?? 0 },
            ]}
          />
        </div>

        {parts.loading ? (
          <LoadingRows rows={6} />
        ) : parts.error ? (
          <div className="p-5">
            <ErrorState
              title={
                parts.error.status === 403
                  ? 'Access denied'
                  : 'Could not load spare parts'
              }
              error={parts.error}
              onRetry={parts.refetch}
            />
          </div>
        ) : !parts.data?.length ? (
          <EmptyState
            icon={IconPackage}
            title={view === 'low' ? 'No low-stock spare parts' : 'No spare parts tracked yet'}
            description={
              view === 'low'
                ? 'All spare parts are currently above their reorder levels.'
                : 'Add spare parts to track stock deductions during breakdown repairs.'
            }
            action={
              canCreate && view === 'all' ? (
                <Button size="sm" onClick={openCreateModal}>
                  <IconPlus className="h-4 w-4" />
                  Add Spare Part
                </Button>
              ) : null
            }
          />
        ) : (
          <>
            <TableContainer>
              <TableHead>
                <tr>
                  <Th>Part</Th>
                  <Th>Unit</Th>
                  <Th align="right">On Hand</Th>
                  <Th align="right">Reorder Level</Th>
                  <Th align="right">Unit Cost</Th>
                  <Th>Stock Status</Th>
                  <Th>Updated (IST)</Th>
                </tr>
              </TableHead>
              <tbody>
                {parts.data.map((p) => {
                  const isLow = view === 'low' || lowStockIds.has(p.id)
                  return (
                    <Tr key={p.id} className={isLow ? 'bg-amber-50/25' : undefined}>
                      <Td>
                        <p className="font-semibold text-charcoal">{p.name}</p>
                        <p className="font-mono text-[11px] text-charcoal-subtle">{p.sku}</p>
                      </Td>
                      <Td className="text-xs text-charcoal-muted">{p.unit}</Td>
                      <Td
                        align="right"
                        className={`font-semibold tabular-nums ${
                          isLow ? 'text-amber-700' : 'text-charcoal'
                        }`}
                      >
                        {p.quantity_on_hand}
                      </Td>
                      <Td align="right" className="text-xs text-charcoal-muted tabular-nums">
                        {p.reorder_level}
                      </Td>
                      <Td align="right" className="font-medium tabular-nums">
                        {formatINR(p.unit_cost, { exact: true })}
                      </Td>
                      <Td>
                        {isLow ? (
                          <Badge tone="amber" dot>
                            Low Stock
                          </Badge>
                        ) : (
                          <Badge tone="forest" dot>
                            In Stock
                          </Badge>
                        )}
                      </Td>
                      <Td className="text-xs whitespace-nowrap text-charcoal-subtle">
                        {formatDateTime(p.updated_at)}
                      </Td>
                    </Tr>
                  )
                })}
              </tbody>
            </TableContainer>

            <Pagination
              offset={offset}
              limit={PAGE_LIMIT}
              count={parts.data?.length || 0}
              total={parts.data?.total ?? null}
              onChange={setOffset}
            />
          </>
        )}
      </Card>

      {/* Create Spare Part Modal (Admin / Mechanic) */}
      <Modal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Add Spare Part"
        description="Register a new spare part SKU in inventory. Duplicates are rejected by the server."
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              type="submit"
              form="spare-part-create-form"
              loading={createForm.formState.isSubmitting}
              icon={<IconCheckCircle className="h-4 w-4" />}
            >
              Save Part
            </Button>
          </>
        }
      >
        <form
          id="spare-part-create-form"
          onSubmit={createForm.handleSubmit(onCreate)}
          noValidate
          className="space-y-4"
        >
          {serverError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-status-danger-border bg-status-danger-bg px-3 py-2 text-xs text-status-danger"
            >
              <IconAlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{serverError}</span>
            </div>
          )}

          <FormGrid>
            <FormField
              label="SKU"
              htmlFor="sp-sku"
              required
              error={createForm.formState.errors.sku?.message}
            >
              <Input
                id="sp-sku"
                placeholder="e.g. FLT-OIL-01"
                error={Boolean(createForm.formState.errors.sku)}
                {...createForm.register('sku')}
              />
            </FormField>

            <FormField
              label="Unit"
              htmlFor="sp-unit"
              required
              error={createForm.formState.errors.unit?.message}
            >
              <Input
                id="sp-unit"
                placeholder="e.g. pcs, ltr, set"
                error={Boolean(createForm.formState.errors.unit)}
                {...createForm.register('unit')}
              />
            </FormField>
          </FormGrid>

          <FormField
            label="Part Name"
            htmlFor="sp-name"
            required
            error={createForm.formState.errors.name?.message}
          >
            <Input
              id="sp-name"
              placeholder="e.g. Engine Oil Filter"
              error={Boolean(createForm.formState.errors.name)}
              {...createForm.register('name')}
            />
          </FormField>

          <FormGrid>
            <FormField
              label="Quantity on Hand"
              htmlFor="sp-qty"
              required
              error={createForm.formState.errors.quantity_on_hand?.message}
            >
              <Input
                id="sp-qty"
                type="number"
                min="0"
                step="0.5"
                error={Boolean(createForm.formState.errors.quantity_on_hand)}
                {...createForm.register('quantity_on_hand')}
              />
            </FormField>

            <FormField
              label="Reorder Level"
              htmlFor="sp-reorder"
              required
              error={createForm.formState.errors.reorder_level?.message}
            >
              <Input
                id="sp-reorder"
                type="number"
                min="0"
                step="0.5"
                error={Boolean(createForm.formState.errors.reorder_level)}
                {...createForm.register('reorder_level')}
              />
            </FormField>
          </FormGrid>

          <FormField
            label="Unit Cost (INR)"
            htmlFor="sp-cost"
            required
            error={createForm.formState.errors.unit_cost?.message}
          >
            <Input
              id="sp-cost"
              type="number"
              min="0"
              step="0.01"
              prefix="₹"
              error={Boolean(createForm.formState.errors.unit_cost)}
              {...createForm.register('unit_cost')}
            />
          </FormField>
        </form>
      </Modal>
    </PageTransition>
  )
}
