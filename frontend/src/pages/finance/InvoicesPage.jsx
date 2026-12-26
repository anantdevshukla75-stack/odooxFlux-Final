import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { invoiceApi } from '../../services/invoiceApi'
import { jobApi } from '../../services/jobApi'
import { useAsync } from '../../hooks/useAsync'
import { useToast } from '../../context/ToastContext'
import { INVOICE_STATUS_OPTIONS, PAYMENT_METHOD_LABELS } from '../../constants/domain'
import { generateInvoiceSchema } from '../../utils/schemas'
import { formatDate, formatDateTime, formatINR } from '../../utils/format'
import { PageTransition } from '../../animations'
import { PageHeader } from '../../components/common/PageHeader'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { StatusBadge } from '../../components/ui/Badge'
import { FormField, Input, SearchInput, Select } from '../../components/ui/Input'
import { Modal } from '../../components/ui/Modal'
import { Tabs } from '../../components/ui/Tabs'
import { TableContainer, TableHead, Td, Th, Tr } from '../../components/ui/Table'
import { EmptyState, ErrorState, LoadingRows } from '../../components/common/StateViews'
import { IconAlertTriangle, IconPlus, IconReceipt } from '../../components/ui/Icons'

export function InvoicesPage() {
  const navigate = useNavigate()
  const toast = useToast()

  const [tab, setTab] = useState('invoices') // 'invoices' | 'dues' | 'payments'
  const [statusFilter, setStatusFilter] = useState('')
  const [search, setSearch] = useState('')
  const [showGenerate, setShowGenerate] = useState(false)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(generateInvoiceSchema),
    defaultValues: { job_id: '', discount_amount: 0 },
  })

  const invoices = useAsync(
    () =>
      invoiceApi.listInvoices({
        status: tab === 'invoices' && statusFilter ? statusFilter : undefined,
      }),
    [tab, statusFilter],
  )
  const payments = useAsync(() => invoiceApi.listPayments(), [])
  const completedJobs = useAsync(() => jobApi.listJobs({ status: 'completed' }), [])

  const billableJobs = (completedJobs.data || []).filter((j) => !j.invoice_id)

  const duesList = useMemo(() => {
    return (invoices.data || []).filter(
      (inv) =>
        !['draft', 'void', 'paid'].includes(inv.status) &&
        Number(inv.balance_due) > 0,
    )
  }, [invoices.data])

  const filteredInvoices = useMemo(() => {
    const source = tab === 'dues' ? duesList : invoices.data || []
    const q = search.trim().toLowerCase()
    if (!q) return source
    return source.filter(
      (inv) =>
        inv.invoice_number?.toLowerCase().includes(q) ||
        inv.farmer_name?.toLowerCase().includes(q) ||
        inv.village_name?.toLowerCase().includes(q) ||
        inv.booking_code?.toLowerCase().includes(q),
    )
  }, [tab, duesList, invoices.data, search])

  const onGenerate = async (values) => {
    try {
      const created = await invoiceApi.createInvoice({
        job_id: values.job_id,
        discount_amount: values.discount_amount || 0,
      })
      toast.success(`Invoice ${created.invoice_number} created as draft.`)
      setShowGenerate(false)
      invoices.refetch()
      completedJobs.refetch()
      navigate(`/invoices/${created.id}`)
    } catch (err) {
      toast.error(err.message)
    }
  }

  return (
    <PageTransition>
      <PageHeader
        title="Invoices & Payments"
        description="Itemized rental bills (No GST in MVP), outstanding dues tracking, and manual cash/UPI payment recording."
        actions={
          <Button
            size="sm"
            onClick={() => {
              reset({ job_id: billableJobs[0]?.id || '', discount_amount: 0 })
              setShowGenerate(true)
            }}
          >
            <IconPlus className="h-4 w-4" />
            Generate Invoice
          </Button>
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-border-subtle px-4 pt-2 md:flex-row md:items-center md:justify-between">
          <Tabs
            variant="underline"
            active={tab}
            onChange={(next) => {
              setTab(next)
              setStatusFilter('')
            }}
            items={[
              { value: 'invoices', label: 'All Invoices', count: invoices.data?.length },
              { value: 'dues', label: 'Outstanding Dues', count: duesList.length },
              { value: 'payments', label: 'Payment History', count: payments.data?.length },
            ]}
          />
        </div>

        {(tab === 'invoices' || tab === 'dues') && (
          <div className="flex flex-col gap-3 border-b border-border-subtle p-4 sm:flex-row sm:items-center">
            <SearchInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onClear={() => setSearch('')}
              placeholder="Search invoice number, farmer, village, or booking…"
              className="flex-1"
            />
            {tab === 'invoices' && (
              <Select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="sm:w-48"
                aria-label="Filter invoices by status"
              >
                <option value="">All statuses</option>
                {INVOICE_STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            )}
          </div>
        )}

        {tab === 'invoices' || tab === 'dues' ? (
          invoices.loading ? (
            <LoadingRows rows={4} />
          ) : invoices.error ? (
            <div className="p-5">
              <ErrorState error={invoices.error} onRetry={invoices.refetch} />
            </div>
          ) : !filteredInvoices.length ? (
            <EmptyState
              icon={tab === 'dues' ? IconAlertTriangle : IconReceipt}
              title={
                tab === 'dues'
                  ? 'No outstanding dues'
                  : 'No invoices found'
              }
              description={
                tab === 'dues'
                  ? 'All issued invoices have zero balance due.'
                  : 'Complete a job with farmer confirmation, then generate an itemized invoice.'
              }
            />
          ) : (
            <TableContainer>
              <TableHead>
                <tr>
                  <Th>Invoice</Th>
                  <Th>Farmer &amp; Village</Th>
                  <Th>Issued / Due</Th>
                  <Th align="right">Total</Th>
                  <Th align="right">Paid</Th>
                  <Th align="right">Balance Due</Th>
                  <Th>Status</Th>
                </tr>
              </TableHead>
              <tbody>
                {filteredInvoices.map((inv) => (
                  <Tr
                    key={inv.id}
                    onClick={() => navigate(`/invoices/${inv.id}`)}
                    className={inv.status === 'overdue' ? 'bg-status-danger-bg/30' : undefined}
                  >
                    <Td>
                      <p className="font-mono text-xs font-semibold text-forest-900">
                        {inv.invoice_number}
                      </p>
                      {inv.booking_code && (
                        <p className="text-[11px] text-charcoal-subtle">
                          {inv.booking_code}
                        </p>
                      )}
                    </Td>
                    <Td>
                      <p className="font-semibold text-charcoal">{inv.farmer_name}</p>
                      <p className="text-xs text-charcoal-subtle">{inv.village_name}</p>
                    </Td>
                    <Td className="text-xs text-charcoal-muted">
                      <p>{formatDate(inv.issued_at)}</p>
                      <p className="text-[11px] text-charcoal-subtle">
                        Due {formatDate(inv.due_at)}
                      </p>
                    </Td>
                    <Td align="right" className="font-medium tabular-nums">
                      {formatINR(inv.total_amount)}
                    </Td>
                    <Td align="right" className="text-forest-800 tabular-nums">
                      {formatINR(inv.amount_paid)}
                    </Td>
                    <Td align="right">
                      <span
                        className={
                          Number(inv.balance_due) > 0
                            ? 'font-semibold text-status-danger tabular-nums'
                            : 'text-charcoal-subtle tabular-nums'
                        }
                      >
                        {formatINR(inv.balance_due)}
                      </span>
                    </Td>
                    <Td>
                      <StatusBadge status={inv.status} />
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </TableContainer>
          )
        ) : payments.loading ? (
          <LoadingRows rows={4} />
        ) : payments.error ? (
          <div className="p-5">
            <ErrorState error={payments.error} onRetry={payments.refetch} />
          </div>
        ) : !payments.data?.length ? (
          <EmptyState icon={IconReceipt} title="No payments recorded yet" />
        ) : (
          <TableContainer>
            <TableHead>
              <tr>
                <Th>Paid At (IST)</Th>
                <Th>Invoice</Th>
                <Th>Farmer</Th>
                <Th>Method &amp; Ref</Th>
                <Th align="right">Amount</Th>
              </tr>
            </TableHead>
            <tbody>
              {payments.data.map((p) => (
                <Tr
                  key={p.id}
                  onClick={() => navigate(`/invoices/${p.invoice_id}`)}
                >
                  <Td className="text-xs text-charcoal-muted">
                    {formatDateTime(p.paid_at)}
                  </Td>
                  <Td className="font-mono text-xs font-semibold text-forest-900">
                    {p.invoice_number}
                  </Td>
                  <Td className="font-medium text-charcoal">{p.farmer_name}</Td>
                  <Td className="text-xs">
                    <span className="font-semibold text-charcoal">
                      {PAYMENT_METHOD_LABELS[p.method] || p.method}
                    </span>
                    {p.reference_number && (
                      <span className="ml-1.5 font-mono text-[11px] text-charcoal-subtle">
                        {p.reference_number}
                      </span>
                    )}
                  </Td>
                  <Td align="right" className="font-semibold text-forest-800 tabular-nums">
                    {formatINR(p.amount)}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </TableContainer>
        )}
      </Card>

      <Modal
        open={showGenerate}
        onClose={() => setShowGenerate(false)}
        title="Generate Invoice from Completed Job"
        description="Line totals and balances are computed authoritatively by the backend. No GST is added."
        size="sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setShowGenerate(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              type="submit"
              form="gen-inv-form"
              loading={isSubmitting}
              disabled={!billableJobs.length}
            >
              Create Draft Invoice
            </Button>
          </>
        }
      >
        {!billableJobs.length ? (
          <p className="text-sm text-charcoal-muted">
            All completed jobs with farmer confirmation have already been invoiced. Complete a
            job first from the Jobs screen.
          </p>
        ) : (
          <form
            id="gen-inv-form"
            onSubmit={handleSubmit(onGenerate)}
            noValidate
            className="space-y-4"
          >
            <FormField
              label="Completed job"
              htmlFor="inv-job"
              required
              error={errors.job_id?.message}
            >
              <Select id="inv-job" error={Boolean(errors.job_id)} {...register('job_id')}>
                {billableJobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.booking_code} — {j.farmer_name} ({j.service_name}, {j.billable_quantity}{' '}
                    {j.billing_unit})
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField
              label="Optional discount (INR)"
              htmlFor="inv-discount"
              hint="Applied server-side before total calculation."
              error={errors.discount_amount?.message}
            >
              <Input
                id="inv-discount"
                type="number"
                min="0"
                step="1"
                prefix="₹"
                error={Boolean(errors.discount_amount)}
                {...register('discount_amount')}
              />
            </FormField>
          </form>
        )}
      </Modal>
    </PageTransition>
  )
}
