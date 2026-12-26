import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { invoiceApi } from '../../services/invoiceApi'
import { useAsync } from '../../hooks/useAsync'
import { useToast } from '../../context/ToastContext'
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHOD_OPTIONS,
} from '../../constants/domain'
import { paymentSchema } from '../../utils/schemas'
import {
  formatDate,
  formatDateTime,
  formatINR,
  fromISTDateTimeLocal,
  toISTDateTimeLocal,
} from '../../utils/format'
import { PageTransition } from '../../animations'
import { PageHeader } from '../../components/common/PageHeader'
import { Card, CardBody, CardHeader } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Badge, StatusBadge } from '../../components/ui/Badge'
import { DateTimeInput, FormField, Input, Select, Textarea } from '../../components/ui/Input'
import { Modal } from '../../components/ui/Modal'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { TableContainer, TableHead, Td, Th, Tr } from '../../components/ui/Table'
import { ErrorState, PageLoader } from '../../components/common/StateViews'
import {
  IconCheckCircle,
  IconCopy,
  IconInfo,
  IconPrinter,
  IconRupee,
} from '../../components/ui/Icons'

function buildHindiReminderText(invoice) {
  return `नमस्ते ${invoice.farmer_name} जी,\nधरती एग्री रेंटल्स की ओर से आपका बिल ${invoice.invoice_number} (${formatINR(invoice.total_amount)}) जारी किया गया है।\nबकाया राशि: ${formatINR(invoice.balance_due)}\nदेय तिथि: ${formatDate(invoice.due_at)}\nकृपया नकद या UPI से भुगतान करें। धन्यवाद!`
}

export function InvoiceDetailPage() {
  const { invoiceId } = useParams()
  const toast = useToast()

  const detail = useAsync(() => invoiceApi.getInvoice(invoiceId), [invoiceId])

  const [showIssueConfirm, setShowIssueConfirm] = useState(false)
  const [showPaymentModal, setShowPaymentModal] = useState(false)
  const [payServerError, setPayServerError] = useState('')
  const [actionLoading, setActionLoading] = useState(false)
  const [copiedMsg, setCopiedMsg] = useState(false)

  const payForm = useForm({
    resolver: zodResolver(paymentSchema),
    defaultValues: {
      amount: '',
      method: 'upi',
      reference_number: '',
      paid_at_local: '',
      notes: '',
    },
  })
  const selectedMethod = payForm.watch('method')

  if (detail.loading) return <PageLoader label="Loading invoice…" />
  if (detail.error) {
    return (
      <PageTransition>
        <PageHeader
          title="Invoice Detail"
          breadcrumbs={[
            { label: 'Invoices & Payments', to: '/invoices' },
            { label: 'Details' },
          ]}
        />
        <ErrorState error={detail.error} onRetry={detail.refetch} />
      </PageTransition>
    )
  }

  const inv = detail.data
  const canPay =
    !['draft', 'void', 'paid'].includes(inv.status) && Number(inv.balance_due) > 0
  const hindiMessage = buildHindiReminderText(inv)

  const handleIssue = async () => {
    setActionLoading(true)
    try {
      const updated = await invoiceApi.issueInvoice(inv.id)
      detail.setData(updated)
      setShowIssueConfirm(false)
      toast.success(`Invoice ${updated.invoice_number} issued.`)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setActionLoading(false)
    }
  }

  const openPaymentModal = () => {
    payForm.reset({
      amount: String(inv.balance_due),
      method: 'upi',
      reference_number: '',
      paid_at_local: toISTDateTimeLocal(new Date().toISOString()),
      notes: '',
    })
    setPayServerError('')
    setShowPaymentModal(true)
  }

  const onRecordPayment = async (values) => {
    setPayServerError('')
    try {
      await invoiceApi.recordPayment(inv.id, {
        amount: values.amount,
        method: values.method,
        reference_number: values.reference_number || null,
        paid_at: fromISTDateTimeLocal(values.paid_at_local) || new Date().toISOString(),
        notes: values.notes || null,
      })
      // Refresh authoritative invoice state from backend after payment
      await detail.refetch()
      setShowPaymentModal(false)
      toast.success(`Payment of ${formatINR(values.amount)} recorded.`)
    } catch (err) {
      setPayServerError(err.message)
    }
  }

  const handleCopyHindi = async () => {
    try {
      await navigator.clipboard.writeText(hindiMessage)
    } catch {
      // Clipboard may be blocked in non-HTTPS contexts; still log copy intent
    }
    try {
      const updated = await invoiceApi.logReminder(inv.id, {
        channel: 'manual_copy',
        message_preview: hindiMessage,
      })
      detail.setData(updated)
      setCopiedMsg(true)
      window.setTimeout(() => setCopiedMsg(false), 2200)
      toast.info(
        'Hindi message copied to clipboard. Delivery is NOT automated—send manually.',
        'Copied (not sent)',
      )
    } catch (err) {
      toast.error(err.message)
    }
  }

  return (
    <PageTransition>
      <div className="no-print">
        <PageHeader
          title={inv.invoice_number}
          description={`${inv.farmer_name} · ${inv.village_name || 'Indore'} · Issued ${formatDate(inv.issued_at)}`}
          breadcrumbs={[
            { label: 'Invoices & Payments', to: '/invoices' },
            { label: inv.invoice_number },
          ]}
          badge={<StatusBadge status={inv.status} />}
          actions={
            <>
              <Button variant="outline" size="sm" onClick={() => window.print()}>
                <IconPrinter className="h-4 w-4" />
                Print
              </Button>
              {inv.status === 'draft' && (
                <Button size="sm" onClick={() => setShowIssueConfirm(true)}>
                  <IconCheckCircle className="h-4 w-4" />
                  Issue Invoice
                </Button>
              )}
              {canPay && (
                <Button size="sm" onClick={openPaymentModal}>
                  <IconRupee className="h-4 w-4" />
                  Record Payment
                </Button>
              )}
            </>
          }
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Printable Itemized Invoice */}
        <div className="space-y-6 lg:col-span-8">
          <Card className="print-surface">
            {/* Printable Header */}
            <div className="hidden border-b border-border-subtle px-6 py-5 print:flex print:items-start print:justify-between">
              <div>
                <h1 className="font-display text-xl font-bold text-charcoal">
                  Dharti Agri Rentals
                </h1>
                <p className="text-xs text-charcoal-subtle">
                  Agricultural Equipment Hire · Indore, Madhya Pradesh
                </p>
              </div>
              <div className="text-right text-xs">
                <p className="font-mono font-bold text-charcoal">{inv.invoice_number}</p>
                <p className="text-charcoal-subtle">Issued: {formatDate(inv.issued_at)}</p>
                <p className="text-charcoal-subtle">Due: {formatDate(inv.due_at)}</p>
              </div>
            </div>

            <CardHeader
              title="Itemized Rental Bill"
              description="No GST — agricultural machinery hire (MVP business rule)"
              action={
                inv.booking_code && (
                  <Link
                    to={`/bookings/${inv.booking_id}`}
                    className="no-print font-mono text-xs font-medium text-forest-800 hover:underline"
                  >
                    {inv.booking_code}
                  </Link>
                )
              }
            />
            <TableContainer>
              <TableHead>
                <tr>
                  <Th>Description</Th>
                  <Th align="right">Quantity</Th>
                  <Th align="right">Rate</Th>
                  <Th align="right">Line Total</Th>
                </tr>
              </TableHead>
              <tbody>
                {(inv.items || []).map((item) => (
                  <Tr key={item.id}>
                    <Td className="font-medium text-charcoal">
                      <p>{item.description}</p>
                      {item.job_id && (
                        <Link
                          to={`/jobs/${item.job_id}`}
                          className="no-print mt-0.5 inline-block text-[11px] text-forest-700 hover:underline"
                        >
                          View job record
                        </Link>
                      )}
                    </Td>
                    <Td align="right" className="tabular-nums text-charcoal-muted">
                      {item.quantity} {item.unit}(s)
                    </Td>
                    <Td align="right" className="tabular-nums text-charcoal-muted">
                      {formatINR(item.rate)}
                    </Td>
                    <Td align="right" className="font-semibold tabular-nums">
                      {formatINR(item.line_total, { exact: true })}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </TableContainer>

            <div className="border-t border-border-subtle bg-canvas/50 px-5 py-4">
              <dl className="ml-auto max-w-xs space-y-2 text-sm">
                <div className="flex justify-between text-charcoal-muted">
                  <dt>Subtotal</dt>
                  <dd className="tabular-nums">
                    {formatINR(inv.subtotal, { exact: true })}
                  </dd>
                </div>
                {Number(inv.discount_amount) > 0 && (
                  <div className="flex justify-between text-forest-700">
                    <dt>Discount</dt>
                    <dd className="tabular-nums">
                      − {formatINR(inv.discount_amount, { exact: true })}
                    </dd>
                  </div>
                )}
                {Number(inv.adjustment_amount) !== 0 && (
                  <div className="flex justify-between text-charcoal-muted">
                    <dt>Adjustment</dt>
                    <dd className="tabular-nums">
                      {formatINR(inv.adjustment_amount, { exact: true })}
                    </dd>
                  </div>
                )}
                <div className="flex justify-between text-xs text-charcoal-subtle">
                  <dt>GST</dt>
                  <dd>₹0.00 (Not applicable)</dd>
                </div>
                <div className="flex justify-between border-t border-border-subtle pt-2 font-semibold text-charcoal">
                  <dt>Total Amount</dt>
                  <dd className="font-display text-base font-bold tabular-nums">
                    {formatINR(inv.total_amount, { exact: true })}
                  </dd>
                </div>
                <div className="flex justify-between text-forest-800">
                  <dt>Amount Paid</dt>
                  <dd className="tabular-nums">
                    {formatINR(inv.amount_paid, { exact: true })}
                  </dd>
                </div>
                <div className="flex justify-between border-t border-border-subtle pt-2 font-bold">
                  <dt className="text-charcoal">Balance Due</dt>
                  <dd
                    className={
                      Number(inv.balance_due) > 0
                        ? 'font-display text-base text-status-danger tabular-nums'
                        : 'font-display text-base text-forest-800 tabular-nums'
                    }
                  >
                    {formatINR(inv.balance_due, { exact: true })}
                  </dd>
                </div>
              </dl>
              {inv.notes && (
                <p className="mt-4 border-t border-border-subtle/70 pt-3 text-xs text-charcoal-subtle">
                  Note: {inv.notes}
                </p>
              )}
            </div>
          </Card>

          {/* Payment History */}
          <Card className="print-surface">
            <CardHeader
              title="Payment History"
              description="Append-only manual records. Balances are recomputed on the backend."
            />
            {!inv.payments?.length ? (
              <CardBody>
                <p className="text-sm text-charcoal-subtle">
                  No payments recorded yet against this invoice.
                </p>
              </CardBody>
            ) : (
              <TableContainer>
                <TableHead>
                  <tr>
                    <Th>Date &amp; Time (IST)</Th>
                    <Th>Method</Th>
                    <Th>Reference</Th>
                    <Th>Notes</Th>
                    <Th align="right">Amount</Th>
                  </tr>
                </TableHead>
                <tbody>
                  {inv.payments.map((p) => (
                    <Tr key={p.id}>
                      <Td className="text-xs text-charcoal-muted">
                        {formatDateTime(p.paid_at)}
                      </Td>
                      <Td className="font-medium text-charcoal">
                        {PAYMENT_METHOD_LABELS[p.method] || p.method}
                      </Td>
                      <Td className="font-mono text-xs text-charcoal-subtle">
                        {p.reference_number || '—'}
                      </Td>
                      <Td className="text-xs text-charcoal-muted">{p.notes || '—'}</Td>
                      <Td align="right" className="font-semibold text-forest-800 tabular-nums">
                        {formatINR(p.amount, { exact: true })}
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </TableContainer>
            )}
          </Card>
        </div>

        {/* Right: Farmer Info & Copy-only Hindi Reminder */}
        <div className="space-y-6 lg:col-span-4">
          <Card className="print-surface p-5">
            <h3 className="text-sm font-semibold text-charcoal">Farmer Details</h3>
            <dl className="mt-3 space-y-2 text-xs">
              <div className="flex justify-between">
                <dt className="text-charcoal-subtle">Name</dt>
                <dd className="font-semibold text-charcoal">
                  <Link
                    to={`/farmers/${inv.farmer_id}`}
                    className="text-forest-800 hover:underline"
                  >
                    {inv.farmer_name}
                  </Link>
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-charcoal-subtle">Phone</dt>
                <dd className="font-mono text-charcoal">{inv.farmer_phone || '—'}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-charcoal-subtle">Village</dt>
                <dd className="text-charcoal">{inv.village_name || '—'}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-charcoal-subtle">Issued Date</dt>
                <dd className="font-medium text-charcoal">{formatDate(inv.issued_at)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-charcoal-subtle">Due Date</dt>
                <dd className="font-medium text-charcoal">{formatDate(inv.due_at)}</dd>
              </div>
            </dl>
          </Card>

          <Card className="no-print">
            <CardHeader
              title="Hindi Payment Reminder"
              description="Copy message to share manually"
              action={<Badge tone="neutral">Copy Only</Badge>}
            />
            <CardBody className="space-y-3">
              <div className="font-hindi rounded-lg border border-border-subtle bg-canvas p-3 text-xs leading-relaxed whitespace-pre-line text-charcoal">
                {hindiMessage}
              </div>
              <div className="flex items-start gap-2 rounded-lg border border-amber-100 bg-amber-50/70 p-2.5 text-[11px] text-amber-700">
                <IconInfo className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  WhatsApp/SMS delivery is <strong>not integrated</strong>. Copying this
                  message does not mark it as delivered.
                </span>
              </div>
              <Button
                variant="outline"
                size="sm"
                fullWidth
                success={copiedMsg}
                successText="Copied (Not Sent)"
                icon={<IconCopy className="h-3.5 w-3.5" />}
                onClick={handleCopyHindi}
              >
                Copy Hindi Message &amp; Log
              </Button>
              {inv.reminders?.length > 0 && (
                <div className="border-t border-border-subtle pt-3">
                  <p className="text-[11px] font-semibold text-charcoal-subtle">
                    Copy log ({inv.reminders.length})
                  </p>
                  <p className="mt-1 text-[11px] text-charcoal-subtle">
                    Last copied: {formatDateTime(inv.reminders[0].created_at)} · Status: copied
                    (not sent)
                  </p>
                </div>
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      {/* Issue Confirmation */}
      <ConfirmDialog
        open={showIssueConfirm}
        onClose={() => setShowIssueConfirm(false)}
        onConfirm={handleIssue}
        loading={actionLoading}
        variant="primary"
        title="Issue Invoice?"
        description={`Issuing ${inv.invoice_number} for ${formatINR(inv.total_amount)} locks it for payment collection and counts toward revenue and village dues.`}
        confirmLabel="Issue Invoice"
      />

      {/* Record Payment Modal */}
      <Modal
        open={showPaymentModal}
        onClose={() => setShowPaymentModal(false)}
        title="Record Manual Payment"
        description={`Outstanding balance: ${formatINR(inv.balance_due, { exact: true })}. No automated UPI gateway reconciliation is connected.`}
        size="sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setShowPaymentModal(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              type="submit"
              form="record-payment-form"
              loading={payForm.formState.isSubmitting}
            >
              Save Payment
            </Button>
          </>
        }
      >
        <form
          id="record-payment-form"
          onSubmit={payForm.handleSubmit(onRecordPayment)}
          noValidate
          className="space-y-4"
        >
          {payServerError && (
            <p
              role="alert"
              className="rounded-lg border border-status-danger-border bg-status-danger-bg px-3 py-2 text-xs text-status-danger"
            >
              {payServerError}
            </p>
          )}
          <FormField
            label="Amount received (INR)"
            htmlFor="pay-amount"
            required
            error={payForm.formState.errors.amount?.message}
          >
            <Input
              id="pay-amount"
              type="number"
              min="1"
              step="0.01"
              prefix="₹"
              error={Boolean(payForm.formState.errors.amount)}
              {...payForm.register('amount')}
            />
          </FormField>

          <FormField label="Payment method" htmlFor="pay-method">
            <Select id="pay-method" {...payForm.register('method')}>
              {PAYMENT_METHOD_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </FormField>

          {selectedMethod === 'upi' && (
            <FormField label="UPI reference / UTR number" htmlFor="pay-ref">
              <Input
                id="pay-ref"
                placeholder="e.g. UPI-63512900412"
                {...payForm.register('reference_number')}
              />
            </FormField>
          )}

          <FormField label="Payment date & time" htmlFor="pay-at">
            <DateTimeInput id="pay-at" {...payForm.register('paid_at_local')} />
          </FormField>

          <FormField label="Notes" htmlFor="pay-notes">
            <Textarea
              id="pay-notes"
              rows={2}
              placeholder="e.g. Part payment received at Sanwer depot"
              {...payForm.register('notes')}
            />
          </FormField>
        </form>
      </Modal>
    </PageTransition>
  )
}
