import { useMemo, useState } from 'react'
import { dashboardApi } from '../../services/dashboardApi'
import { useAsync } from '../../hooks/useAsync'
import { formatDate, formatINR } from '../../utils/format'
import { PageTransition } from '../../animations'
import { PageHeader } from '../../components/common/PageHeader'
import { Card, CardBody, CardHeader } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { TableContainer, TableHead, Td, Th, Tr } from '../../components/ui/Table'
import { EmptyState, ErrorState, LoadingRows } from '../../components/common/StateViews'
import {
  IconAlertCircle,
  IconBarChart,
  IconRefresh,
  IconUserCheck,
} from '../../components/ui/Icons'

function toISTDateKey(date) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

function getDefaultRange() {
  const today = new Date()
  const from = new Date(today.getTime() - 29 * 24 * 60 * 60 * 1000)
  return { from: toISTDateKey(from), to: toISTDateKey(today) }
}

/**
 * Pure SVG responsive dual-line chart (zero extra charting library).
 * Uses semantic theme CSS variables so light and dark modes adapt seamlessly.
 */
function RevenueLineChart({ points = [] }) {
  const [hoverIdx, setHoverIdx] = useState(null)

  const W = 760
  const H = 260
  const PAD = { top: 20, right: 20, bottom: 38, left: 68 }
  const innerW = W - PAD.left - PAD.right
  const innerH = H - PAD.top - PAD.bottom

  const maxVal = useMemo(() => {
    const m = Math.max(
      ...points.map((p) => Math.max(Number(p.revenue) || 0, Number(p.collections) || 0)),
      0,
    )
    return m > 0 ? m * 1.15 : 1000
  }, [points])

  if (!points.length) {
    return (
      <EmptyState
        icon={IconBarChart}
        title="No revenue points in this range"
        description="Select a different date range or wait for issued invoices and payments."
      />
    )
  }

  const xAt = (i) =>
    points.length === 1 ? PAD.left + innerW / 2 : PAD.left + (i / (points.length - 1)) * innerW
  const yAt = (v) => PAD.top + innerH - ((Number(v) || 0) / maxVal) * innerH

  const revPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(p.revenue).toFixed(1)}`)
    .join(' ')
  const colPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(p.collections).toFixed(1)}`)
    .join(' ')

  const yTicks = [0, 0.25, 0.5, 0.75, 1]
  const labelStep = Math.max(1, Math.ceil(points.length / 6))
  const hovered = hoverIdx != null ? points[hoverIdx] : null

  return (
    <div className="relative">
      <div className="mb-3 flex flex-wrap items-center justify-end gap-4 text-xs text-charcoal-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-forest-800" />
          Revenue (issued invoices)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-status-info" />
          Collections (payments)
        </span>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-64 w-full min-w-[480px]"
          role="img"
          aria-label="Revenue versus collections line chart"
          onMouseLeave={() => setHoverIdx(null)}
        >
          {/* Gridlines & Y labels */}
          {yTicks.map((t) => {
            const val = maxVal * t
            const y = PAD.top + innerH - t * innerH
            return (
              <g key={t}>
                <line
                  x1={PAD.left}
                  x2={W - PAD.right}
                  y1={y}
                  y2={y}
                  stroke="var(--color-border-subtle)"
                  strokeDasharray={t === 0 ? undefined : '4 4'}
                />
                <text
                  x={PAD.left - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="10"
                  fill="var(--color-charcoal-subtle)"
                >
                  {formatINR(Math.round(val))}
                </text>
              </g>
            )
          })}

          {/* X date ticks */}
          {points.map((p, i) => {
            if (i % labelStep !== 0 && i !== points.length - 1) return null
            return (
              <text
                key={p.date}
                x={xAt(i)}
                y={H - 12}
                textAnchor="middle"
                fontSize="10"
                fill="var(--color-charcoal-subtle)"
              >
                {p.date.slice(5)}
              </text>
            )
          })}

          {/* Lines */}
          <path
            d={revPath}
            fill="none"
            stroke="var(--color-forest-800)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d={colPath}
            fill="none"
            stroke="var(--color-status-info)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Hover vertical guideline + dots */}
          {hovered && (
            <g>
              <line
                x1={xAt(hoverIdx)}
                x2={xAt(hoverIdx)}
                y1={PAD.top}
                y2={PAD.top + innerH}
                stroke="var(--color-border-strong)"
                strokeDasharray="3 3"
              />
              <circle
                cx={xAt(hoverIdx)}
                cy={yAt(hovered.revenue)}
                r="4.5"
                fill="var(--color-forest-800)"
                stroke="var(--color-surface)"
                strokeWidth="2"
              />
              <circle
                cx={xAt(hoverIdx)}
                cy={yAt(hovered.collections)}
                r="4.5"
                fill="var(--color-status-info)"
                stroke="var(--color-surface)"
                strokeWidth="2"
              />
            </g>
          )}

          {/* Invisible hit columns */}
          {points.map((p, i) => {
            const x = xAt(i)
            const step = points.length > 1 ? innerW / (points.length - 1) : innerW
            return (
              <rect
                key={`hit-${p.date}`}
                x={x - step / 2}
                y={PAD.top}
                width={step}
                height={innerH}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(i)}
              />
            )
          })}
        </svg>
      </div>

      {hovered && (
        <div className="pointer-events-none absolute top-1 left-1 rounded-lg border border-border-subtle bg-surface px-3 py-2 text-xs shadow-[var(--shadow-dropdown)]">
          <p className="font-semibold text-charcoal">{formatDate(hovered.date)}</p>
          <p className="mt-0.5 text-forest-800 tabular-nums">
            Revenue: {formatINR(hovered.revenue, { exact: true })}
          </p>
          <p className="text-status-info tabular-nums">
            Collections: {formatINR(hovered.collections, { exact: true })}
          </p>
        </div>
      )}
    </div>
  )
}

export function ReportsPage() {
  const defaults = useMemo(() => getDefaultRange(), [])
  const [fromDate, setFromDate] = useState(defaults.from)
  const [toDate, setToDate] = useState(defaults.to)

  const invalidRange = Boolean(fromDate && toDate && fromDate > toDate)

  const revenue = useAsync(
    () =>
      dashboardApi.getRevenueReport({
        from_date: fromDate || undefined,
        to_date: toDate || undefined,
      }),
    [fromDate, toDate],
    { immediate: !invalidRange },
  )

  const bookingOps = useAsync(
    () =>
      dashboardApi.getBookingOperationsReport({
        from_date: fromDate || undefined,
        to_date: toDate || undefined,
      }),
    [fromDate, toDate],
    { immediate: !invalidRange },
  )

  const operatorHours = useAsync(
    () =>
      dashboardApi.getOperatorHoursReport({
        from_date: fromDate || undefined,
        to_date: toDate || undefined,
      }),
    [fromDate, toDate],
    { immediate: !invalidRange },
  )

  const refreshAll = () => {
    if (invalidRange) return
    revenue.refetch()
    bookingOps.refetch()
    operatorHours.refetch()
  }

  return (
    <PageTransition>
      <PageHeader
        title="Reports & Analytics"
        description="Authoritative revenue vs collections, booking operations summary, and operator hours/pay across a date window."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Input
              type="date"
              aria-label="From date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="h-9 w-36 text-xs"
            />
            <span className="text-xs text-charcoal-subtle">to</span>
            <Input
              type="date"
              aria-label="To date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="h-9 w-36 text-xs"
            />
            <Button
              variant="outline"
              size="sm"
              disabled={invalidRange}
              icon={<IconRefresh className="h-3.5 w-3.5" />}
              iconEffect="refresh"
              onClick={refreshAll}
            >
              Refresh
            </Button>
          </div>
        }
      />

      {invalidRange && (
        <div
          role="alert"
          className="mb-5 flex items-center gap-2 rounded-xl border border-status-danger-border bg-status-danger-bg px-4 py-3 text-xs font-medium text-status-danger"
        >
          <IconAlertCircle className="h-4 w-4 shrink-0" />
          <span>INVALID_DATE_RANGE — Start date cannot be after end date.</span>
        </div>
      )}

      {/* A. Revenue & Collections */}
      <Card className="mb-6">
        <CardHeader
          title="Revenue & Collections"
          description="Daily issued invoice totals vs recorded payments (server-computed totals)"
        />
        <CardBody>
          {revenue.loading ? (
            <LoadingRows rows={4} className="p-0" />
          ) : revenue.error ? (
            <ErrorState
              title="Could not load revenue report"
              error={revenue.error}
              onRetry={revenue.refetch}
            />
          ) : revenue.data ? (
            <>
              <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-forest-100 bg-forest-50 p-4">
                  <p className="text-xs font-medium text-forest-800">Total Revenue (API)</p>
                  <p className="mt-1 font-display text-2xl font-bold text-forest-900 tabular-nums">
                    {formatINR(revenue.data.totals_revenue, { exact: true })}
                  </p>
                  <p className="mt-0.5 text-[11px] text-charcoal-muted">
                    {formatDate(revenue.data.from_date)} – {formatDate(revenue.data.to_date)}
                  </p>
                </div>
                <div className="rounded-xl border border-status-info-border bg-status-info-bg p-4">
                  <p className="text-xs font-medium text-status-info">Total Collections (API)</p>
                  <p className="mt-1 font-display text-2xl font-bold text-status-info tabular-nums">
                    {formatINR(revenue.data.totals_collections, { exact: true })}
                  </p>
                  <p className="mt-0.5 text-[11px] text-charcoal-muted">
                    Cash &amp; manual UPI entries
                  </p>
                </div>
              </div>

              <RevenueLineChart points={revenue.data.points || []} />
            </>
          ) : null}
        </CardBody>
      </Card>

      {/* B. Booking Operations */}
      <Card className="mb-6">
        <CardHeader
          title="Booking Operations"
          description="Independent operational counts for the selected window (not mutually exclusive)"
        />
        <CardBody>
          {bookingOps.loading ? (
            <LoadingRows rows={2} className="p-0" />
          ) : bookingOps.error ? (
            <ErrorState
              title="Could not load booking operations report"
              error={bookingOps.error}
              onRetry={bookingOps.refetch}
            />
          ) : bookingOps.data ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-xl border border-border-subtle bg-canvas p-3.5">
                <p className="text-[11px] text-charcoal-subtle">Created</p>
                <p className="mt-1 font-display text-xl font-bold text-charcoal tabular-nums">
                  {bookingOps.data.bookings_created}
                </p>
              </div>
              <div className="rounded-xl border border-forest-100 bg-forest-50 p-3.5">
                <p className="text-[11px] text-forest-800">Completed</p>
                <p className="mt-1 font-display text-xl font-bold text-forest-900 tabular-nums">
                  {bookingOps.data.bookings_completed}
                </p>
              </div>
              <div className="rounded-xl border border-border-subtle bg-canvas p-3.5">
                <p className="text-[11px] text-charcoal-subtle">Cancelled</p>
                <p className="mt-1 font-display text-xl font-bold text-charcoal tabular-nums">
                  {bookingOps.data.bookings_cancelled}
                </p>
              </div>
              <div className="rounded-xl border border-status-danger-border bg-status-danger-bg/60 p-3.5">
                <p className="text-[11px] text-status-danger">Rejected</p>
                <p className="mt-1 font-display text-xl font-bold text-status-danger tabular-nums">
                  {bookingOps.data.bookings_rejected}
                </p>
              </div>
              <div className="rounded-xl border border-amber-100 bg-amber-50/70 p-3.5">
                <p className="text-[11px] text-amber-700">Active Queue</p>
                <p className="mt-1 font-display text-xl font-bold text-amber-700 tabular-nums">
                  {bookingOps.data.active_queue_count}
                </p>
              </div>
              <div className="rounded-xl border border-status-info-border bg-status-info-bg p-3.5">
                <p className="text-[11px] text-status-info">Completion Rate</p>
                <p className="mt-1 font-display text-xl font-bold text-status-info tabular-nums">
                  {bookingOps.data.completion_rate_pct}%
                </p>
              </div>
            </div>
          ) : null}
        </CardBody>
      </Card>

      {/* C. Operator Hours & Pay */}
      <Card>
        <CardHeader
          title="Operator Hours & Pay Summary"
          description="Hours from completed job windows plus pay records overlapping the selected period"
        />
        {operatorHours.loading ? (
          <LoadingRows rows={4} />
        ) : operatorHours.error ? (
          <div className="p-5">
            <ErrorState
              title="Could not load operator hours report"
              error={operatorHours.error}
              onRetry={operatorHours.refetch}
            />
          </div>
        ) : !operatorHours.data?.operators?.length ? (
          <EmptyState
            icon={IconUserCheck}
            title="No operator activity in this range"
            description="Completed jobs and pay records for this window will appear here."
          />
        ) : (
          <TableContainer>
            <TableHead>
              <tr>
                <Th>Operator</Th>
                <Th align="right">Hours Worked</Th>
                <Th align="right">Jobs Completed</Th>
                <Th align="right">Pay Records</Th>
                <Th align="right">Total Pay</Th>
                <Th align="right">Paid Amount</Th>
              </tr>
            </TableHead>
            <tbody>
              {operatorHours.data.operators.map((op) => (
                <Tr key={op.operator_id}>
                  <Td className="font-semibold text-charcoal">{op.full_name}</Td>
                  <Td align="right" className="tabular-nums text-charcoal-muted">
                    {Number(op.hours_worked).toFixed(2)} hrs
                  </Td>
                  <Td align="right" className="tabular-nums">
                    {op.jobs_completed}
                  </Td>
                  <Td align="right" className="tabular-nums text-charcoal-muted">
                    {op.pay_records}
                  </Td>
                  <Td align="right" className="font-semibold tabular-nums">
                    {formatINR(op.pay_amount_total, { exact: true })}
                  </Td>
                  <Td align="right" className="font-semibold text-forest-800 tabular-nums">
                    {formatINR(op.pay_amount_paid, { exact: true })}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </TableContainer>
        )}
      </Card>
    </PageTransition>
  )
}
